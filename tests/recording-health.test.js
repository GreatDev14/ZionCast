const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  audioTrackChanged,
  audioCountersProgressed,
  classifyStageMicHealth,
  createAudioContextMonitor,
  createRecordingFinalizationCoordinator,
  createSerializedChunkWriter,
  evaluateDiskSpace,
  parseFfmpegProgressLine,
  resolveRecordingAudioHealth,
  runMonitoredFfmpeg,
  safeReplaceFile,
  shouldReplaceStageMicPeer,
  syncAudioTrackBinding,
  syncRemoteAudioTrack,
  writeChunkToStream
} = require('../recording-health');
const { EventEmitter } = require('node:events');

class CallbackStream extends EventEmitter {
  constructor({ delay = 0, failAt = -1, retainChunks = true } = {}) {
    super();
    this.delay = delay;
    this.failAt = failAt;
    this.retainChunks = retainChunks;
    this.destroyed = false;
    this.writableEnded = false;
    this.writableFinished = false;
    this.activeWrites = 0;
    this.maxActiveWrites = 0;
    this.writeCount = 0;
    this.bytes = 0;
    this.chunks = [];
  }

  write(chunk, callback) {
    this.activeWrites += 1;
    this.maxActiveWrites = Math.max(this.maxActiveWrites, this.activeWrites);
    this.writeCount += 1;
    const writeNumber = this.writeCount;
    const finishWrite = () => {
      this.activeWrites -= 1;
      if (writeNumber === this.failAt) {
        callback(new Error('simulated disk full'));
      } else {
        this.bytes += chunk.byteLength;
        if (this.retainChunks) this.chunks.push(Buffer.from(chunk));
        callback();
      }
      this.finishIfReady();
    };
    if (this.delay) setTimeout(finishWrite, this.delay);
    else queueMicrotask(finishWrite);
    return true;
  }

  end() {
    this.writableEnded = true;
    this.finishIfReady();
  }

  finishIfReady() {
    if (this.writableEnded && this.activeWrites === 0 && !this.writableFinished) {
      this.writableFinished = true;
      this.emit('finish');
    }
  }
}

test('detects replacement tracks even when a reconnect reuses the same track id', () => {
  const oldTrack = { id: 'phone-audio', readyState: 'live' };
  const replacementTrack = { id: 'phone-audio', readyState: 'live' };

  assert.equal(audioTrackChanged(oldTrack, replacementTrack), true);
  assert.equal(audioTrackChanged(replacementTrack, replacementTrack), false);
});

test('does not call a registered phone healthy without a live track and sample progress', () => {
  const common = { phoneConnected: true, peerState: 'connected', now: 100000 };

  assert.equal(classifyStageMicHealth({ ...common, track: null }), 'track-unavailable');
  assert.equal(classifyStageMicHealth({
    ...common,
    track: { readyState: 'live', muted: false },
    trackStartedAt: 99000
  }), 'checking');
});

test('distinguishes a phone page with denied microphone permission', () => {
  assert.equal(classifyStageMicHealth({
    phoneConnected: true,
    phoneStatus: 'permission-unavailable',
    peerState: 'new',
    track: null
  }), 'permission-unavailable');
  assert.equal(classifyStageMicHealth({
    phoneConnected: true,
    phoneStatus: 'muted',
    peerState: 'connected',
    track: { readyState: 'live', muted: true }
  }), 'muted');
  assert.equal(classifyStageMicHealth({
    phoneConnected: true,
    phoneStatus: 'audio-context-suspended',
    peerState: 'connected',
    track: { readyState: 'live', muted: false }
  }), 'audio-context-suspended');
});

test('audio packet/sample progress stays healthy during quiet input', () => {
  assert.equal(classifyStageMicHealth({
    phoneConnected: true,
    peerState: 'connected',
    track: { readyState: 'live', muted: false },
    trackStartedAt: 50000,
    lastSampleAt: 99900,
    now: 100000
  }), 'receiving');
});

test('detects a muted track, stalled samples, and peer disconnection', () => {
  const common = {
    phoneConnected: true,
    track: { readyState: 'live', muted: false },
    trackStartedAt: 50000,
    now: 100000
  };

  assert.equal(classifyStageMicHealth({
    ...common,
    track: { readyState: 'live', muted: true },
    lastSampleAt: 99900
  }), 'interrupted');
  assert.equal(classifyStageMicHealth({ ...common, lastSampleAt: 60000 }), 'interrupted');
  assert.equal(classifyStageMicHealth({
    ...common,
    peerState: 'disconnected',
    lastSampleAt: 99900
  }), 'reconnecting');
  assert.equal(classifyStageMicHealth({
    ...common,
    phoneConnected: false,
    lastSampleAt: 99900
  }), 'phone-disconnected');
});

test('writes chunks through the writable callback and surfaces storage errors', async () => {
  const written = [];
  const stream = {
    destroyed: false,
    write(chunk, callback) {
      setTimeout(() => {
        written.push(chunk.toString());
        callback();
      }, 1);
      return true;
    }
  };
  await writeChunkToStream(stream, Buffer.from('one'));
  await writeChunkToStream(stream, Buffer.from('two'));
  assert.deepEqual(written, ['one', 'two']);

  await assert.rejects(
    writeChunkToStream({
      destroyed: false,
      write(_chunk, callback) {
        callback(new Error('disk full'));
        return false;
      }
    }, Buffer.from('failure')),
    /disk full/
  );
  await assert.rejects(writeChunkToStream({ destroyed: true }, Buffer.from('closed')), /not writable/);
});

test('serializes concurrent chunks and drains pending writes before closing', async () => {
  const stream = new CallbackStream({ delay: 2 });
  const writer = createSerializedChunkWriter(stream);
  const chunks = [Buffer.from('first'), Buffer.from('second'), Buffer.from('third')];

  await Promise.all(chunks.map(chunk => writer.write(chunk)));
  const result = await writer.close();

  assert.equal(stream.maxActiveWrites, 1);
  assert.deepEqual(Buffer.concat(stream.chunks), Buffer.concat(chunks));
  assert.equal(result.bytes, 16);
  assert.equal(result.error, null);
  assert.equal(stream.writableFinished, true);
  await assert.rejects(writer.write(Buffer.from('late')), /already closed/);
});

test('shutdown waits for in-flight chunks and keeps the recording timeline ordered', async () => {
  const stream = new CallbackStream({ delay: 10 });
  const writer = createSerializedChunkWriter(stream);
  const firstWrite = writer.write(Buffer.from('video-audio-1'));
  const secondWrite = writer.write(Buffer.from('video-audio-2'));
  const closing = writer.close();

  assert.equal(writer.closed, true);
  await Promise.all([firstWrite, secondWrite]);
  const result = await closing;
  assert.deepEqual(Buffer.concat(stream.chunks), Buffer.from('video-audio-1video-audio-2'));
  assert.equal(result.bytes, 26);
  assert.equal(stream.writableFinished, true);
});

test('simulates ten hours of chunk cadence without retaining chunk data', async () => {
  const stream = new CallbackStream({ retainChunks: false });
  const writer = createSerializedChunkWriter(stream);
  const chunk = Buffer.alloc(4096, 0x35);

  for (let index = 0; index < 36000; index += 1) {
    await writer.write(chunk);
  }
  const result = await writer.close();

  assert.equal(stream.writeCount, 36000);
  assert.equal(result.bytes, 36000 * chunk.byteLength);
  assert.equal(result.pendingBytes, 0);
  assert.equal(result.error, null);
});

test('records disk-full and queue-limit errors and bounds pending chunk memory', async () => {
  const diskStream = new CallbackStream({ failAt: 2 });
  const diskWriter = createSerializedChunkWriter(diskStream);
  await diskWriter.write(Buffer.from('ok'));
  await assert.rejects(diskWriter.write(Buffer.from('no')), /simulated disk full/);
  const diskResult = await diskWriter.close();
  assert.equal(diskResult.bytes, 2);
  assert.match(diskResult.error.message, /disk full/);

  const delayedStream = new CallbackStream({ delay: 10 });
  const boundedWriter = createSerializedChunkWriter(delayedStream, 6);
  const firstWrite = boundedWriter.write(Buffer.from('1234'));
  await assert.rejects(boundedWriter.write(Buffer.from('5678')), /safe memory limit/);
  await assert.rejects(firstWrite, /safe memory limit/);
  const boundedResult = await boundedWriter.close();
  assert.equal(boundedResult.pendingBytes, 0);
  assert.match(boundedResult.error.message, /safe memory limit/);
});

test('detaches old audio mixer sources, ignores duplicate tracks, and recovers after attach failure', () => {
  const state = { track: null, source: null };
  const connected = [];
  const createSource = track => ({
    connect(destination) {
      if (track.failConnect) throw new Error('simulated source failure');
      connected.push({ track, destination });
    },
    disconnect() {
      this.disconnected = true;
    }
  });
  const destination = {};
  const firstTrack = { readyState: 'live' };
  const first = syncAudioTrackBinding(state, firstTrack, createSource, destination);
  assert.equal(first.action, 'attached');
  assert.equal(syncAudioTrackBinding(state, firstTrack, createSource, destination).changed, false);
  assert.equal(connected.length, 1);

  const replacementTrack = { readyState: 'live' };
  const replaced = syncAudioTrackBinding(state, replacementTrack, createSource, destination);
  assert.equal(replaced.action, 'replaced');
  assert.equal(first.source.disconnected, true);
  assert.equal(state.track, replacementTrack);
  assert.equal(connected.length, 2);

  const failingTrack = { readyState: 'live', failConnect: true };
  assert.throws(() => syncAudioTrackBinding(state, failingTrack, createSource, destination), /source failure/);
  assert.equal(replaced.source.disconnected, true);
  assert.deepEqual(state, { track: null, source: null });
  delete failingTrack.failConnect;
  assert.equal(syncAudioTrackBinding(state, failingTrack, createSource, destination).action, 'attached');
  assert.equal(syncAudioTrackBinding(state, null, createSource, destination).action, 'detached');
  assert.equal(state.track, null);
});

test('deduplicates remote tracks and removes old sinks and handlers on replacement', () => {
  const slot = { track: null, stream: null, sink: null };
  let createdSinks = 0;
  const createStream = track => ({ track });
  const createSink = stream => {
    createdSinks += 1;
    return {
      stream,
      paused: false,
      removed: false,
      pause() { this.paused = true; },
      remove() { this.removed = true; }
    };
  };
  const oldTrack = { onmute() {}, onunmute() {}, onended() {} };
  const first = syncRemoteAudioTrack(slot, oldTrack, createStream, createSink);
  const oldSink = first.sink;

  assert.equal(first.action, 'received');
  assert.equal(syncRemoteAudioTrack(slot, oldTrack, createStream, createSink).action, 'duplicate');
  assert.equal(createdSinks, 1);
  assert.equal(slot.sink, oldSink);

  const nextTrack = { onmute() {}, onunmute() {}, onended() {} };
  assert.equal(syncRemoteAudioTrack(slot, nextTrack, createStream, createSink).action, 'replaced');
  assert.equal(oldTrack.onmute, null);
  assert.equal(oldTrack.onunmute, null);
  assert.equal(oldTrack.onended, null);
  assert.equal(oldSink.paused, true);
  assert.equal(oldSink.stream, first.stream);
  assert.equal(oldSink.removed, true);
  assert.equal(createdSinks, 2);

  syncRemoteAudioTrack(slot, null);
  assert.equal(nextTrack.onmute, null);
  assert.equal(slot.track, null);
  assert.equal(slot.stream, null);
  assert.equal(slot.sink, null);
});

test('simulates repeated mic disconnects and reconnects while preserving the video track', () => {
  const binding = { track: null, source: null };
  const destination = { connectedTracks: new Set() };
  const videoTrack = { readyState: 'live' };
  const createSource = track => ({
    connect(output) { output.connectedTracks.add(track); },
    disconnect() { destination.connectedTracks.delete(track); }
  });
  let track = { readyState: 'live', muted: false };
  syncAudioTrackBinding(binding, track, createSource, destination);
  let now = 100000;

  for (let cycle = 0; cycle < 100; cycle += 1) {
    assert.equal(classifyStageMicHealth({
      phoneConnected: false,
      track,
      peerState: 'disconnected',
      now
    }), 'phone-disconnected');
    track.readyState = 'ended';
    syncAudioTrackBinding(binding, null, createSource, destination);
    assert.equal(destination.connectedTracks.size, 0);
    assert.equal(videoTrack.readyState, 'live');

    track = { readyState: 'live', muted: false };
    syncAudioTrackBinding(binding, track, createSource, destination);
    assert.equal(destination.connectedTracks.has(track), true);
    assert.equal(classifyStageMicHealth({
      phoneConnected: true,
      track,
      peerState: 'connected',
      trackStartedAt: now,
      lastSampleAt: 0,
      now
    }), 'checking');
    now += 1000;
    assert.equal(classifyStageMicHealth({
      phoneConnected: true,
      track,
      peerState: 'connected',
      trackStartedAt: now - 1000,
      lastSampleAt: now,
      now
    }), 'receiving');
    assert.equal(videoTrack.readyState, 'live');
    now += 1000;
  }
});

test('keeps quiet silence healthy but detects stopped samples and later recovery', () => {
  const common = {
    phoneConnected: true,
    peerState: 'connected',
    track: { readyState: 'live', muted: false },
    trackStartedAt: 1000,
    timeoutMs: 30000
  };
  assert.equal(classifyStageMicHealth({ ...common, lastSampleAt: 30000, now: 30001 }), 'receiving');
  assert.equal(classifyStageMicHealth({ ...common, lastSampleAt: 1000, now: 32001 }), 'interrupted');
  assert.equal(classifyStageMicHealth({ ...common, lastSampleAt: 33000, now: 33001 }), 'receiving');
  assert.equal(classifyStageMicHealth({
    ...common,
    phoneStatus: 'permission-unavailable',
    lastSampleAt: 33000,
    now: 33001
  }), 'permission-unavailable');
});

test('requires decoded sample progress when the browser exposes that counter', () => {
  const initialSamples = {
    bytes: 100,
    packets: 4,
    samples: 480,
    samplesAvailable: true
  };
  assert.equal(audioCountersProgressed(null, initialSamples), false);
  assert.equal(audioCountersProgressed(initialSamples, initialSamples), false);
  assert.equal(audioCountersProgressed({
    bytes: 100,
    packets: 4,
    samples: 960,
    samplesAvailable: true
  }, {
    bytes: 200,
    packets: 8,
    samples: 960,
    samplesAvailable: true
  }), false);
  assert.equal(audioCountersProgressed({
    bytes: 100,
    packets: 4,
    samples: 960,
    samplesAvailable: true
  }, {
    bytes: 200,
    packets: 8,
    samples: 1440,
    samplesAvailable: true
  }), true);
  assert.equal(audioCountersProgressed({
    bytes: 0,
    packets: 0,
    samples: 0,
    samplesAvailable: false
  }, {
    bytes: 100,
    packets: 4,
    samples: 0,
    samplesAvailable: false
  }), true);
  assert.equal(audioCountersProgressed(null, {
    bytes: 100,
    packets: 4,
    samples: 0,
    samplesAvailable: false
  }), false);
});

test('requires both decoded samples and mixer attachment before declaring recording audio restored', () => {
  assert.equal(resolveRecordingAudioHealth('receiving', true, false), 'mixer-unavailable');
  assert.equal(resolveRecordingAudioHealth('checking', true, true), 'checking');
  assert.equal(resolveRecordingAudioHealth('interrupted', true, true), 'interrupted');
  assert.equal(resolveRecordingAudioHealth('receiving', true, true), 'receiving');
  assert.equal(resolveRecordingAudioHealth('receiving', false, false), 'receiving');
  assert.equal(resolveRecordingAudioHealth('receiving', true, true, false), 'audio-context-suspended');
});

// =========================================================================
// FFMPEG FINALIZATION RELIABILITY TESTS
// =========================================================================

class MockChildProcess extends EventEmitter {
  constructor({ exitOnTerm = true, exitOnKill = true, exitDelayMs = 10 } = {}) {
    super();
    this.stdout = new EventEmitter();
    this.stderr = new EventEmitter();
    this.killedWith = [];
    this.exited = false;
    this.exitOnTerm = exitOnTerm;
    this.exitOnKill = exitOnKill;
    this.exitDelayMs = exitDelayMs;
  }

  kill(signal) {
    this.killedWith.push(signal);
    if (!this.exited && ((signal === 'SIGTERM' && this.exitOnTerm) || (signal === 'SIGKILL' && this.exitOnKill))) {
      setTimeout(() => {
        if (!this.exited) {
          this.exited = true;
          this.emit('close', null);
        }
      }, this.exitDelayMs);
    }
    return true;
  }
}

test('ffmpeg: normal successful remux reports progress and atomically replaces original file', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-test-'));
  try {
    const inputPath = path.join(tmpDir, 'service.mp4');
    const tempOutPath = path.join(tmpDir, 'service.ios-tmp.mp4');
    fs.writeFileSync(inputPath, 'original-fmp4-bytes');
    const progressEvents = [];

    const run = runMonitoredFfmpeg({
      spawn(_bin, args) {
        assert.ok(args.includes('-progress'));
        assert.ok(args.includes('pipe:1'));
        const child = new MockChildProcess();
        setTimeout(() => {
          fs.writeFileSync(tempOutPath, 'remuxed-faststart-mp4-bytes');
          child.stdout.emit('data', Buffer.from('out_time_us=10000000\ntotal_size=1024\nspeed=25.0x\nprogress=continue\n'));
          child.stdout.emit('data', Buffer.from('out_time_us=20000000\ntotal_size=2048\nspeed=28.0x\nprogress=end\n'));
          child.emit('close', 0);
        }, 10);
        return child;
      },
      args: ['-y', '-i', inputPath, tempOutPath],
      stallTimeoutMs: 500,
      onProgress: (p) => progressEvents.push(p)
    });

    const res = await run.promise;
    assert.equal(res.ok, true);
    assert.equal(res.stalled, false);
    assert.equal(res.cancelled, false);
    assert.ok(progressEvents.length >= 2);
    assert.equal(progressEvents[progressEvents.length - 1].processedSec, 20);

    safeReplaceFile(fs, inputPath, tempOutPath, inputPath);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'remuxed-faststart-mp4-bytes');
    assert.equal(fs.existsSync(tempOutPath), false);
    assert.equal(fs.existsSync(`${inputPath}.orig-bak`), false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: slow but steadily progressing conversion exceeds stall timeout without being killed', async () => {
  let child;
  const run = runMonitoredFfmpeg({
    spawn() {
      child = new MockChildProcess();
      let step = 0;
      const tick = setInterval(() => {
        step += 1;
        child.stdout.emit('data', Buffer.from(`out_time_us=${step * 5000000}\nprogress=continue\n`));
        if (step >= 5) {
          clearInterval(tick);
          child.stdout.emit('data', Buffer.from('progress=end\n'));
          child.emit('close', 0);
        }
      }, 40);
      return child;
    },
    args: ['-i', 'in.webm', 'out.mp4'],
    stallTimeoutMs: 110,
    pollIntervalMs: 25
  });

  const res = await run.promise;
  assert.equal(res.ok, true);
  assert.equal(res.stalled, false);
  assert.equal(child.killedWith.length, 0);
});

test('ffmpeg: child ignoring SIGTERM escalates to SIGKILL and waits for exit before resolving/cleaning temp', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-sigkill-'));
  try {
    const inputPath = path.join(tmpDir, 'service.mp4');
    const tempOutPath = path.join(tmpDir, 'service.ios-tmp.mp4');
    fs.writeFileSync(inputPath, 'intact-original-recording');

    let child;
    let resolvedBeforeExit = false;
    const coordinator = createRecordingFinalizationCoordinator({
      fs,
      path,
      spawn() {
        child = new MockChildProcess({ exitOnTerm: false, exitOnKill: true, exitDelayMs: 25 });
        fs.writeFileSync(tempOutPath, 'partial-temp-output');
        return child;
      },
      stallTimeoutMs: 60,
      pollIntervalMs: 15,
      killGraceMs: 40,
      postKillWaitMs: 100
    });

    const finalizePromise = coordinator.finalizeFile(inputPath, 'video/mp4;codecs=avc1,mp4a.40.2', true, { durationSec: 60 });
    finalizePromise.then(() => {
      if (child && !child.exited) resolvedBeforeExit = true;
    });

    const res = await finalizePromise;
    assert.equal(resolvedBeforeExit, false, 'Must not resolve before child exits');
    assert.equal(child.exited, true);
    assert.deepEqual(child.killedWith, ['SIGTERM', 'SIGKILL']);
    assert.equal(res.ok, true);
    assert.equal(res.stalled, true);
    assert.equal(res.unresolved, undefined);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'intact-original-recording');
    assert.equal(fs.existsSync(tempOutPath), false, 'Temp file should be cleaned only after child exited');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: unresolved child after SIGKILL safety deadline preserves both original and active temp file', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-unresolved-'));
  try {
    const inputPath = path.join(tmpDir, 'service.mp4');
    const tempOutPath = path.join(tmpDir, 'service.ios-tmp.mp4');
    fs.writeFileSync(inputPath, 'intact-original-recording');

    let child;
    const coordinator = createRecordingFinalizationCoordinator({
      fs,
      path,
      spawn() {
        child = new MockChildProcess({ exitOnTerm: false, exitOnKill: false });
        fs.writeFileSync(tempOutPath, 'potentially-locked-temp-file');
        return child;
      },
      stallTimeoutMs: 50,
      pollIntervalMs: 15,
      killGraceMs: 30,
      postKillWaitMs: 40
    });

    const res = await coordinator.finalizeFile(inputPath, 'video/mp4;codecs=avc1,mp4a.40.2', true, { durationSec: 60 });
    assert.deepEqual(child.killedWith, ['SIGTERM', 'SIGKILL']);
    assert.equal(child.exited, false);
    assert.equal(res.unresolved, true);
    assert.equal(res.skipped, undefined);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'intact-original-recording');
    assert.equal(fs.existsSync(tempOutPath), true, 'Temp file must NOT be deleted while child may still hold it');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: process error and failed replacement never destroy original recording', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-err-'));
  try {
    const inputPath = path.join(tmpDir, 'service.mp4');
    fs.writeFileSync(inputPath, 'precious-service-video');

    const spawnErrRun = runMonitoredFfmpeg({
      spawn() { throw new Error('ENOENT ffmpeg'); },
      args: ['-i', inputPath, 'out.mp4']
    });
    const spawnErrRes = await spawnErrRun.promise;
    assert.equal(spawnErrRes.ok, false);
    assert.match(spawnErrRes.stderr, /ENOENT/);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'precious-service-video');

    const childErrRun = runMonitoredFfmpeg({
      spawn() {
        const c = new MockChildProcess();
        setTimeout(() => c.emit('error', new Error('decoder crash')), 5);
        return c;
      },
      args: ['-i', inputPath, 'out.mp4']
    });
    const childErrRes = await childErrRun.promise;
    assert.equal(childErrRes.ok, false);
    assert.match(childErrRes.stderr, /decoder crash/);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'precious-service-video');

    // Simulate rename failure after backup: original must be restored automatically
    const fakeFs = {
      files: new Map([[inputPath, 'precious-service-video']]),
      existsSync(p) { return this.files.has(p); },
      unlinkSync(p) { this.files.delete(p); },
      renameSync(from, to) {
        if (from.endsWith('.ios-tmp.mp4')) throw new Error('simulated EACCES');
        this.files.set(to, this.files.get(from));
        this.files.delete(from);
      }
    };
    assert.throws(() => safeReplaceFile(fakeFs, inputPath, `${inputPath}.ios-tmp.mp4`, inputPath), /EACCES/);
    assert.equal(fakeFs.files.get(inputPath), 'precious-service-video');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: cancellation during writer.close() prevents FFmpeg from spawning and preserves original', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-cancel-close-'));
  try {
    const inputPath = path.join(tmpDir, 'service.webm');
    fs.writeFileSync(inputPath, 'original-webm-recording');
    let spawnCount = 0;

    const coordinator = createRecordingFinalizationCoordinator({
      fs,
      path,
      spawn() {
        spawnCount += 1;
        return new MockChildProcess();
      }
    });

    const slowWriter = {
      close() {
        return new Promise((resolve) => {
          setTimeout(() => resolve({ bytes: 23, error: null, pendingBytes: 0 }), 40);
        });
      }
    };

    const stopPromise = coordinator.stopAndFinalize({
      writer: slowWriter,
      filePath: inputPath,
      fileName: 'service.webm',
      durationSec: 30,
      mimeType: 'video/webm;codecs=vp8,opus',
      hasAudio: true
    });

    // Cancel arrives while writer.close() is still in flight
    setTimeout(() => coordinator.cancel('user-cancelled'), 10);

    const res = await stopPromise;
    assert.equal(spawnCount, 0, 'FFmpeg must not spawn after cancellation during writer.close()');
    assert.equal(res.ok, true);
    assert.equal(res.skipped, true);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'original-webm-recording');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: cancellation between stages prevents next stage from starting and blocks duplicate finalization', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'zioncast-rec-cancel-stage-'));
  try {
    const inputPath = path.join(tmpDir, 'service.mp4');
    fs.writeFileSync(inputPath, 'original-mp4-recording');
    let spawnCount = 0;

    const coordinator = createRecordingFinalizationCoordinator({
      fs,
      path,
      spawn() {
        spawnCount += 1;
        const c = new MockChildProcess({ exitOnTerm: true, exitDelayMs: 10 });
        // Stage 1 fails cleanly with non-zero code after 30ms; cancel arrives before stage 2
        setTimeout(() => {
          if (!c.exited) {
            c.exited = true;
            c.emit('close', 1);
          }
        }, 30);
        return c;
      }
    });

    const fastWriter = {
      close: async () => ({ bytes: 22, error: null, pendingBytes: 0 })
    };

    const firstPromise = coordinator.stopAndFinalize({
      writer: fastWriter,
      filePath: inputPath,
      fileName: 'service.mp4',
      durationSec: 60,
      mimeType: 'video/mp4;codecs=avc1,mp4a.40.2',
      hasAudio: true
    });

    // Duplicate stopAndFinalize while already finalizing must be rejected by real coordinator
    const duplicateRes = await coordinator.stopAndFinalize({
      writer: fastWriter,
      filePath: inputPath,
      fileName: 'service.mp4',
      durationSec: 60
    });
    assert.equal(duplicateRes.ok, false);
    assert.match(duplicateRes.error, /already in progress/);

    // Cancel during stage 1 so stage 2 (full transcode) must never start
    setTimeout(() => coordinator.cancel('user-cancelled'), 10);

    const firstRes = await firstPromise;
    assert.equal(spawnCount, 1, 'Stage 2 must not spawn after cancellation');
    assert.equal(firstRes.ok, true);
    assert.equal(firstRes.skipped, true);
    assert.equal(fs.readFileSync(inputPath, 'utf8'), 'original-mp4-recording');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('ffmpeg: progress parser handles out_time_us, out_time, total_size, frame, and stderr time', () => {
  const state = { processedSec: 0, totalSize: 0, frame: 0, speed: '', ended: false };
  assert.equal(parseFfmpegProgressLine('out_time_us=15000000', state).progressed, true);
  assert.equal(state.processedSec, 15);
  assert.equal(parseFfmpegProgressLine('out_time_us=15000000', state).progressed, false);
  assert.equal(parseFfmpegProgressLine('out_time=00:01:05.50', state).progressed, true);
  assert.equal(state.processedSec, 65.5);
  assert.equal(parseFfmpegProgressLine('total_size=524288', state).progressed, true);
  assert.equal(parseFfmpegProgressLine('frame=120', state).progressed, true);
  assert.equal(parseFfmpegProgressLine('speed=12.4x', state).progressed, false);
  assert.equal(state.speed, '12.4x');
  assert.equal(parseFfmpegProgressLine('frame= 200 fps=60 time=00:02:00.00 bitrate=128k', state).progressed, true);
  assert.equal(state.processedSec, 120);
});

// =========================================================================
// MICROPHONE QUICK-RELOAD RECONNECTION TESTS
// =========================================================================

test('microphone: quick /mic reload with new pubId replaces old connected peer immediately', () => {
  const now = 100000;
  // Old peer still reports connected and received samples 2 seconds ago
  const samePubHealthy = shouldReplaceStageMicPeer({
    hasExistingPeer: true,
    forceRecovery: false,
    currentPubId: 'mic-old123',
    nextPubId: 'mic-old123',
    peerState: 'connected',
    hasLiveUnmutedTrack: true,
    lastSampleAt: now - 2000,
    now,
    sampleTimeoutMs: 30000,
    peerAgeMs: 60000,
    offerPending: false
  });
  assert.equal(samePubHealthy, false, 'Healthy same-publisher peer must not be disrupted');

  // Phone reloads quickly (<15s) and sends a new pubId
  const newPubReload = shouldReplaceStageMicPeer({
    hasExistingPeer: true,
    forceRecovery: false,
    currentPubId: 'mic-old123',
    nextPubId: 'mic-new456',
    peerState: 'connected',
    hasLiveUnmutedTrack: true,
    lastSampleAt: now - 2000,
    now,
    sampleTimeoutMs: 30000,
    peerAgeMs: 60000,
    offerPending: false
  });
  assert.equal(newPubReload, true, 'New publisher pubId must trigger immediate peer replacement');

  // Verify old track, listeners, sink, and mixer binding are cleaned up on replacement
  const slot = { track: null, stream: null, sink: null };
  const binding = { track: null, source: null };
  const oldTrack = { id: 'same-id', readyState: 'live', onmute() {}, onunmute() {}, onended() {} };
  const newTrack = { id: 'same-id', readyState: 'live', onmute() {}, onunmute() {}, onended() {} };
  const createSink = stream => ({ stream, paused: false, removed: false, pause() { this.paused = true; }, remove() { this.removed = true; } });
  const createSource = track => ({ track, disconnected: false, connect() {}, disconnect() { this.disconnected = true; } });

  const firstRemote = syncRemoteAudioTrack(slot, oldTrack, t => ({ t }), createSink);
  const firstBinding = syncAudioTrackBinding(binding, oldTrack, createSource, {});

  syncRemoteAudioTrack(slot, newTrack, t => ({ t }), createSink);
  const replacedBinding = syncAudioTrackBinding(binding, newTrack, createSource, {});

  assert.equal(oldTrack.onmute, null);
  assert.equal(oldTrack.onunmute, null);
  assert.equal(oldTrack.onended, null);
  assert.equal(firstRemote.sink.paused, true);
  assert.equal(firstRemote.sink.removed, true);
  assert.equal(firstBinding.source.disconnected, true);
  assert.equal(replacedBinding.action, 'replaced');
  assert.equal(binding.track, newTrack);
});

// =========================================================================
// RECORDING AUDIOCONTEXT HEALTH MONITOR TESTS
// =========================================================================

test('audiocontext: monitors running state, recovers from suspension, and surfaces failed resume', async () => {
  let now = 10000;
  let shouldResumeSucceed = true;
  const listeners = new Set();
  const events = [];
  const destTrack = { readyState: 'live' };
  const fakeCtx = {
    state: 'running',
    addEventListener(type, fn) { if (type === 'statechange') listeners.add(fn); },
    removeEventListener(type, fn) { if (type === 'statechange') listeners.delete(fn); },
    async resume() {
      if (shouldResumeSucceed) this.state = 'running';
    }
  };
  const fakeDest = { stream: { getAudioTracks: () => [destTrack] } };

  const monitor = createAudioContextMonitor({
    audioCtx: fakeCtx,
    destination: fakeDest,
    minRetryIntervalMs: 3000,
    now: () => now,
    onStateChange: (info) => events.push(info)
  });

  // 1. Normal running state
  assert.equal(monitor.getState().healthy, true);
  assert.equal(monitor.getState().status, 'running');

  // 2. Unexpected suspension + successful resume
  fakeCtx.state = 'suspended';
  const recovered = await monitor.check();
  assert.equal(recovered.healthy, true);
  assert.equal(recovered.status, 'running');
  assert.equal(monitor.resumeAttempts, 1);

  // 3. Failed resume is rate-limited and keeps audio health unhealthy even if WebRTC receives samples
  shouldResumeSucceed = false;
  fakeCtx.state = 'suspended';
  now += 5000;
  const failed1 = await monitor.check();
  assert.equal(failed1.healthy, false);
  assert.equal(failed1.status, 'suspended');
  assert.equal(monitor.resumeAttempts, 2);
  assert.equal(resolveRecordingAudioHealth('receiving', true, true, failed1.healthy), 'audio-context-suspended');

  // Immediate re-check within backoff window does not spam resume()
  now += 500;
  await monitor.check();
  assert.equal(monitor.resumeAttempts, 2);

  // Clean stop removes listener
  monitor.stop();
  assert.equal(listeners.size, 0);
});

// =========================================================================
// DISK-SPACE EVALUATION TESTS
// =========================================================================

test('disk space: evaluates low, critical, and finalization storage thresholds safely', () => {
  const GB = 1024 * 1024 * 1024;
  // Ample space for 10h recording (~35 GB expected)
  const ok = evaluateDiskSpace({
    availableBytes: 80 * GB,
    expectedBytesForTenHours: 35 * GB,
    currentRecordedBytes: 2 * GB,
    isFinalizing: false
  });
  assert.equal(ok.level, 'ok');
  assert.equal(ok.low, false);
  assert.equal(ok.critical, false);

  // Low space (below 10h estimate, above critical floor)
  const low = evaluateDiskSpace({
    availableBytes: 15 * GB,
    expectedBytesForTenHours: 35 * GB,
    currentRecordedBytes: 2 * GB,
    isFinalizing: false
  });
  assert.equal(low.level, 'low');
  assert.equal(low.low, true);
  assert.equal(low.critical, false);
  assert.equal(low.canFinalizeSafely, true);

  // Critical space during recording (cannot safely hold temp copy for finalization)
  const critical = evaluateDiskSpace({
    availableBytes: 1.5 * GB,
    expectedBytesForTenHours: 35 * GB,
    currentRecordedBytes: 2 * GB,
    isFinalizing: false
  });
  assert.equal(critical.level, 'critical');
  assert.equal(critical.critical, true);
  assert.equal(critical.canFinalizeSafely, false);

  // Finalization check with insufficient temp space
  const finUnsafe = evaluateDiskSpace({
    availableBytes: 4 * GB,
    currentRecordedBytes: 5 * GB,
    isFinalizing: true
  });
  assert.equal(finUnsafe.critical, true);
  assert.equal(finUnsafe.canFinalizeSafely, false);

  // Finalization check with sufficient temp space
  const finSafe = evaluateDiskSpace({
    availableBytes: 12 * GB,
    currentRecordedBytes: 5 * GB,
    isFinalizing: true
  });
  assert.equal(finSafe.canFinalizeSafely, true);
});

// =========================================================================
// REMOTE-SERVER CLEANUP & REGRESSION CHECKS
// =========================================================================

test('remote-server: stop() clears stageMicDisconnectTimer and error handlers do not reference undefined msg', () => {
  const remoteServerSource = fs.readFileSync(path.join(__dirname, '..', 'remote-server.js'), 'utf8');
  assert.doesNotMatch(remoteServerSource, /srv\.on\('error'[\s\S]{0,400}msg\.type/);
  assert.match(remoteServerSource, /sendStageMicStatus\(micCaptureFailureStatus \|\| \(isMuted \? 'muted' : 'ready'\)\)/);
  assert.match(remoteServerSource, /if \(this\.stageMicDisconnectTimer\)\s*\{\s*clearTimeout\(this\.stageMicDisconnectTimer\);\s*this\.stageMicDisconnectTimer = null;\s*\}/);
});
