const test = require('node:test');
const assert = require('node:assert/strict');
const {
  audioTrackChanged,
  audioCountersProgressed,
  classifyStageMicHealth,
  createSerializedChunkWriter,
  resolveRecordingAudioHealth,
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
});
