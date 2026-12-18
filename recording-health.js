(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.ZionCastRecordingHealth = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function audioTrackChanged(currentTrack, nextTrack) {
    return currentTrack !== nextTrack;
  }

  function writeChunkToStream(stream, chunk) {
    return new Promise((resolve, reject) => {
      if (!stream || stream.destroyed) {
        reject(new Error('Recording output stream is not writable.'));
        return;
      }
      stream.write(chunk, (error) => error ? reject(error) : resolve());
    });
  }

  function createSerializedChunkWriter(stream, maxPendingBytes = 32 * 1024 * 1024) {
    const queueLimit = Number.isSafeInteger(maxPendingBytes) && maxPendingBytes >= 0
      ? maxPendingBytes
      : 32 * 1024 * 1024;
    let pending = Promise.resolve();
    let pendingBytes = 0;
    let bytesWritten = 0;
    let writeError = null;
    let closed = false;
    let closePromise = null;

    function fail(error) {
      if (!writeError) writeError = error instanceof Error ? error : new Error(String(error));
      return writeError;
    }

    function write(chunk) {
      if (closed) return Promise.reject(new Error('Recording output is already closed.'));
      const length = chunk && chunk.byteLength;
      if (!Number.isSafeInteger(length) || length < 0) {
        return Promise.reject(new TypeError('Recording chunk must be a byte array.'));
      }
      if (pendingBytes + length > queueLimit) {
        return Promise.reject(fail(new Error('Recording write queue exceeded its safe memory limit.')));
      }

      pendingBytes += length;
      const operation = pending.then(async () => {
        if (writeError) throw writeError;
        await writeChunkToStream(stream, chunk);
        bytesWritten += length;
        return bytesWritten;
      });
      pending = operation.catch(fail).finally(() => {
        pendingBytes -= length;
      });
      return operation;
    }

    async function drain() {
      await pending;
      return { bytes: bytesWritten, error: writeError, pendingBytes };
    }

    function endStream() {
      if (!stream || stream.destroyed || stream.writableEnded || stream.writableFinished) {
        return Promise.resolve();
      }
      return new Promise((resolve, reject) => {
        const cleanup = () => {
          stream.removeListener('finish', onFinish);
          stream.removeListener('error', onError);
        };
        const onFinish = () => {
          cleanup();
          resolve();
        };
        const onError = (error) => {
          cleanup();
          reject(error);
        };
        stream.once('finish', onFinish);
        stream.once('error', onError);
        try {
          stream.end();
        } catch (error) {
          cleanup();
          reject(error);
        }
      });
    }

    function close() {
      if (closePromise) return closePromise;
      closed = true;
      closePromise = (async () => {
        await drain();
        try {
          await endStream();
        } catch (error) {
          fail(error);
        }
        return { bytes: bytesWritten, error: writeError, pendingBytes };
      })();
      return closePromise;
    }

    return {
      write,
      drain,
      close,
      fail,
      get bytesWritten() { return bytesWritten; },
      get pendingBytes() { return pendingBytes; },
      get error() { return writeError; },
      get closed() { return closed; }
    };
  }

  function syncAudioTrackBinding(binding, nextTrack, createSource, destination) {
    if (!binding || typeof createSource !== 'function') {
      throw new TypeError('Audio track binding requires state and a source factory.');
    }
    const previousTrack = binding.track || null;
    if (previousTrack === nextTrack) {
      return { changed: false, action: 'unchanged', previousTrack, track: nextTrack };
    }

    if (binding.source) binding.source.disconnect();
    binding.source = null;
    binding.track = null;
    if (!nextTrack) {
      return {
        changed: true,
        action: previousTrack ? 'detached' : 'unchanged',
        previousTrack,
        track: null
      };
    }

    let source = null;
    try {
      source = createSource(nextTrack);
      if (!source || typeof source.connect !== 'function') {
        throw new Error('Audio source could not be created.');
      }
      source.connect(destination);
    } catch (error) {
      if (source && typeof source.disconnect === 'function') {
        try { source.disconnect(); } catch (_) {}
      }
      throw error;
    }

    binding.source = source;
    binding.track = nextTrack;
    return {
      changed: true,
      action: previousTrack ? 'replaced' : 'attached',
      previousTrack,
      track: nextTrack,
      source
    };
  }

  function syncRemoteAudioTrack(slot, nextTrack, createStream, createSink) {
    if (!slot) throw new TypeError('Remote audio track slot is required.');
    if (slot.track === nextTrack) {
      return { changed: false, action: 'duplicate', previousTrack: slot.track, track: nextTrack };
    }

    const previousTrack = slot.track || null;
    if (previousTrack) {
      previousTrack.onmute = null;
      previousTrack.onunmute = null;
      previousTrack.onended = null;
    }
    if (slot.sink) {
      try { slot.sink.pause(); } catch (_) {}
      try { slot.sink.srcObject = null; } catch (_) {}
      try { slot.sink.remove(); } catch (_) {}
    }
    slot.track = null;
    slot.stream = null;
    slot.sink = null;
    if (!nextTrack) {
      return {
        changed: true,
        action: previousTrack ? 'detached' : 'unchanged',
        previousTrack,
        track: null
      };
    }
    if (typeof createStream !== 'function') {
      throw new TypeError('Remote audio stream factory is required.');
    }

    const stream = createStream(nextTrack);
    const sink = typeof createSink === 'function' ? createSink(stream) : null;
    slot.track = nextTrack;
    slot.stream = stream;
    slot.sink = sink;
    return {
      changed: true,
      action: previousTrack ? 'replaced' : 'received',
      previousTrack,
      track: nextTrack,
      stream,
      sink
    };
  }

  function audioCountersProgressed(previous, current) {
    if (!current) return false;
    if (current.samplesAvailable) {
      return !!previous && previous.samplesAvailable && current.samples > previous.samples;
    }
    return !!previous && !previous.samplesAvailable &&
      (current.bytes > previous.bytes || current.packets > previous.packets);
  }

  function resolveRecordingAudioHealth(stageMicHealth, audioRequired, sourceAttached, audioContextHealthy = true) {
    if (audioRequired && audioContextHealthy === false) return 'audio-context-suspended';
    if (stageMicHealth === 'receiving' && audioRequired && !sourceAttached) return 'mixer-unavailable';
    return stageMicHealth;
  }

  function shouldReplaceStageMicPeer(options) {
    const cfg = options || {};
    if (!cfg.hasExistingPeer) return true;
    if (cfg.forceRecovery) return true;
    if (cfg.nextPubId && cfg.currentPubId && cfg.nextPubId !== cfg.currentPubId) {
      return true;
    }
    const peerState = cfg.peerState || 'new';
    const now = Number.isFinite(cfg.now) ? cfg.now : Date.now();
    const sampleTimeoutMs = Number.isFinite(cfg.sampleTimeoutMs) ? cfg.sampleTimeoutMs : 30000;
    const peerAgeMs = Number.isFinite(cfg.peerAgeMs) ? cfg.peerAgeMs : 0;
    const lastSampleAt = Number.isFinite(cfg.lastSampleAt) ? cfg.lastSampleAt : 0;
    if (cfg.hasLiveUnmutedTrack &&
        (peerState === 'connected' || peerState === 'completed') &&
        lastSampleAt &&
        now - lastSampleAt < sampleTimeoutMs) {
      return false;
    }
    const peerActive = peerState !== 'closed' && peerState !== 'failed' && peerState !== 'disconnected';
    if (peerActive &&
        (cfg.offerPending ||
          ((peerState === 'new' || peerState === 'checking' || peerState === 'connecting') && peerAgeMs < 15000) ||
          (!cfg.hasLiveUnmutedTrack && peerAgeMs < 10000))) {
      return false;
    }
    return true;
  }

  function createAudioContextMonitor(options) {
    const cfg = options || {};
    const audioCtx = cfg.audioCtx || null;
    const destination = cfg.destination || null;
    const onStateChange = typeof cfg.onStateChange === 'function' ? cfg.onStateChange : () => {};
    const minRetryIntervalMs = Number.isFinite(cfg.minRetryIntervalMs) ? cfg.minRetryIntervalMs : 3000;
    const maxRetryIntervalMs = Number.isFinite(cfg.maxRetryIntervalMs) ? cfg.maxRetryIntervalMs : 15000;
    const nowFn = typeof cfg.now === 'function' ? cfg.now : () => Date.now();

    let active = true;
    let resumeInFlight = false;
    let lastResumeAttemptAt = 0;
    let retryDelayMs = minRetryIntervalMs;
    let resumeAttempts = 0;
    let lastStatus = 'running';

    function destinationTrackLive() {
      if (!destination || !destination.stream || typeof destination.stream.getAudioTracks !== 'function') {
        return true;
      }
      const tracks = destination.stream.getAudioTracks();
      return tracks.length > 0 && tracks.some(t => t && t.readyState === 'live');
    }

    function computeState() {
      if (!audioCtx) return { healthy: false, status: 'unavailable', ctxState: 'unavailable' };
      const ctxState = audioCtx.state || 'closed';
      if (ctxState === 'closed') return { healthy: false, status: 'closed', ctxState };
      if (ctxState === 'running') {
        const destLive = destinationTrackLive();
        return {
          healthy: destLive,
          status: destLive ? 'running' : 'destination-ended',
          ctxState
        };
      }
      return {
        healthy: false,
        status: resumeInFlight ? 'recovering' : 'suspended',
        ctxState
      };
    }

    function emitIfChanged(force = false) {
      const info = computeState();
      if (force || info.status !== lastStatus) {
        lastStatus = info.status;
        onStateChange(info);
      }
      return info;
    }

    async function attemptResume() {
      if (!active || !audioCtx || resumeInFlight) return computeState();
      if (audioCtx.state === 'running' || audioCtx.state === 'closed') {
        retryDelayMs = minRetryIntervalMs;
        return emitIfChanged();
      }
      const now = nowFn();
      if (lastResumeAttemptAt && (now - lastResumeAttemptAt) < retryDelayMs) {
        return emitIfChanged();
      }
      resumeInFlight = true;
      lastResumeAttemptAt = now;
      resumeAttempts += 1;
      emitIfChanged();
      try {
        if (typeof audioCtx.resume === 'function') {
          await audioCtx.resume();
        }
      } catch (_) {}
      resumeInFlight = false;
      if (!active) return computeState();
      const info = computeState();
      if (info.healthy) {
        retryDelayMs = minRetryIntervalMs;
      } else {
        retryDelayMs = Math.min(maxRetryIntervalMs, retryDelayMs * 2);
      }
      lastStatus = info.status;
      onStateChange(info);
      return info;
    }

    function check() {
      if (!active) return computeState();
      const info = computeState();
      if (!info.healthy && (info.ctxState === 'suspended' || info.ctxState === 'interrupted')) {
        return attemptResume();
      }
      if (info.healthy) retryDelayMs = minRetryIntervalMs;
      return Promise.resolve(emitIfChanged());
    }

    const handleCtxStateChange = () => {
      if (!active) return;
      check();
    };

    if (audioCtx) {
      if (typeof audioCtx.addEventListener === 'function') {
        audioCtx.addEventListener('statechange', handleCtxStateChange);
      } else {
        audioCtx.onstatechange = handleCtxStateChange;
      }
    }

    function stop() {
      if (!active) return;
      active = false;
      if (audioCtx) {
        if (typeof audioCtx.removeEventListener === 'function') {
          audioCtx.removeEventListener('statechange', handleCtxStateChange);
        } else if (audioCtx.onstatechange === handleCtxStateChange) {
          audioCtx.onstatechange = null;
        }
      }
    }

    return {
      check,
      stop,
      getState: computeState,
      get resumeAttempts() { return resumeAttempts; }
    };
  }

  function evaluateDiskSpace(options) {
    const cfg = options || {};
    const availableBytes = cfg.availableBytes;
    if (!Number.isFinite(availableBytes) || availableBytes < 0) {
      return { level: 'unavailable', low: false, critical: false, canFinalizeSafely: true };
    }
    const expectedBytesForTenHours = Number.isFinite(cfg.expectedBytesForTenHours) && cfg.expectedBytesForTenHours > 0
      ? cfg.expectedBytesForTenHours
      : 0;
    const currentRecordedBytes = Number.isFinite(cfg.currentRecordedBytes) && cfg.currentRecordedBytes > 0
      ? cfg.currentRecordedBytes
      : 0;
    const isFinalizing = !!cfg.isFinalizing;
    const minSafeBuffer = 512 * 1024 * 1024; // 512 MB
    const lowFloor = 1024 * 1024 * 1024; // 1 GB

    const requiredForFinalization = currentRecordedBytes > 0
      ? Math.ceil(currentRecordedBytes * 1.15) + (64 * 1024 * 1024)
      : 0;
    const canFinalizeSafely = requiredForFinalization === 0 || availableBytes >= requiredForFinalization;

    if (isFinalizing) {
      if (!canFinalizeSafely) {
        return {
          level: 'critical',
          low: true,
          critical: true,
          canFinalizeSafely: false,
          requiredBytes: requiredForFinalization
        };
      }
      return {
        level: availableBytes < Math.max(lowFloor, requiredForFinalization * 1.25) ? 'low' : 'ok',
        low: availableBytes < Math.max(lowFloor, requiredForFinalization * 1.25),
        critical: false,
        canFinalizeSafely: true,
        requiredBytes: requiredForFinalization
      };
    }

    const criticalThreshold = Math.max(minSafeBuffer, requiredForFinalization);
    const lowThreshold = Math.max(lowFloor, expectedBytesForTenHours, requiredForFinalization);
    if (availableBytes < criticalThreshold) {
      return {
        level: 'critical',
        low: true,
        critical: true,
        canFinalizeSafely,
        requiredBytes: criticalThreshold
      };
    }
    if (availableBytes < lowThreshold) {
      return {
        level: 'low',
        low: true,
        critical: false,
        canFinalizeSafely,
        requiredBytes: lowThreshold
      };
    }
    return {
      level: 'ok',
      low: false,
      critical: false,
      canFinalizeSafely: true,
      requiredBytes: lowThreshold
    };
  }

  function parseFfmpegProgressLine(line, current) {
    const state = current || { processedSec: 0, totalSize: 0, frame: 0, speed: '', ended: false };
    const trimmed = String(line || '').trim();
    if (!trimmed) return { progressed: false, state };
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim();
      if (key === 'out_time_us' || key === 'out_time_ms') {
        const num = Number(val);
        if (Number.isFinite(num) && num >= 0) {
          const sec = num / 1000000;
          if (sec > state.processedSec) {
            state.processedSec = sec;
            return { progressed: true, state };
          }
        }
      } else if (key === 'out_time') {
        const m = /^(\d+):(\d+):(\d+(?:\.\d+)?)$/.exec(val);
        if (m) {
          const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
          if (sec > state.processedSec) {
            state.processedSec = sec;
            return { progressed: true, state };
          }
        }
      } else if (key === 'total_size') {
        const bytes = Number(val);
        if (Number.isFinite(bytes) && bytes > state.totalSize) {
          state.totalSize = bytes;
          return { progressed: true, state };
        }
      } else if (key === 'frame') {
        const frame = Number(val);
        if (Number.isFinite(frame) && frame > state.frame) {
          state.frame = frame;
          return { progressed: true, state };
        }
      } else if (key === 'speed') {
        state.speed = val;
      } else if (key === 'progress' && val === 'end') {
        state.ended = true;
        return { progressed: true, state };
      }
    }
    const timeMatch = /time=(\d+):(\d+):(\d+(?:\.\d+)?)/.exec(trimmed);
    if (timeMatch) {
      const sec = Number(timeMatch[1]) * 3600 + Number(timeMatch[2]) * 60 + Number(timeMatch[3]);
      if (sec > state.processedSec) {
        state.processedSec = sec;
        return { progressed: true, state };
      }
    }
    return { progressed: false, state };
  }

  function runMonitoredFfmpeg(options) {
    const cfg = options || {};
    const spawnFn = cfg.spawn;
    if (typeof spawnFn !== 'function') {
      return {
        promise: Promise.resolve({
          ok: false,
          code: -1,
          stderr: 'spawn function unavailable',
          stalled: false,
          cancelled: false,
          exited: true,
          unresolved: false
        }),
        cancel() {}
      };
    }
    const ffmpegBin = cfg.ffmpegBin || 'ffmpeg';
    const rawArgs = Array.isArray(cfg.args) ? cfg.args.slice() : [];
    const args = ['-progress', 'pipe:1', '-nostats', ...rawArgs];
    const stallTimeoutMs = Number.isFinite(cfg.stallTimeoutMs) && cfg.stallTimeoutMs > 0 ? cfg.stallTimeoutMs : 120000;
    const pollIntervalMs = Number.isFinite(cfg.pollIntervalMs) && cfg.pollIntervalMs > 0
      ? cfg.pollIntervalMs
      : Math.max(25, Math.min(2000, Math.floor(stallTimeoutMs / 4)));
    const killGraceMs = Number.isFinite(cfg.killGraceMs) && cfg.killGraceMs >= 0 ? cfg.killGraceMs : 5000;
    const postKillWaitMs = Number.isFinite(cfg.postKillWaitMs) && cfg.postKillWaitMs >= 0 ? cfg.postKillWaitMs : 2000;
    const getOutputSize = typeof cfg.getOutputSize === 'function' ? cfg.getOutputSize : null;
    const onProgress = typeof cfg.onProgress === 'function' ? cfg.onProgress : null;
    const nowFn = typeof cfg.now === 'function' ? cfg.now : () => Date.now();

    let child = null;
    let settled = false;
    let exited = false;
    let terminating = false;
    let cancelled = false;
    let cancelReason = '';
    let stalled = false;
    let stderr = '';
    let stdoutBuf = '';
    let lastProgressAt = nowFn();
    let lastFileSize = 0;
    let pollTimer = null;
    let forceKillTimer = null;
    let exitDeadlineTimer = null;
    const progressState = { processedSec: 0, totalSize: 0, frame: 0, speed: '', ended: false };

    function stopPolling() {
      if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
    }

    function clearAllTimers() {
      stopPolling();
      if (forceKillTimer) { clearTimeout(forceKillTimer); forceKillTimer = null; }
      if (exitDeadlineTimer) { clearTimeout(exitDeadlineTimer); exitDeadlineTimer = null; }
    }

    let resolvePromise;
    const promise = new Promise((resolve) => {
      resolvePromise = resolve;
    });

    function cleanupListeners() {
      if (!child) return;
      try { if (child.stdout && child.stdout.removeAllListeners) child.stdout.removeAllListeners('data'); } catch (_) {}
      try { if (child.stderr && child.stderr.removeAllListeners) child.stderr.removeAllListeners('data'); } catch (_) {}
      try { if (child.removeListener) child.removeListener('error', onChildError); } catch (_) {}
      try { if (child.removeListener) child.removeListener('close', onChildClose); } catch (_) {}
    }

    function finish(result) {
      if (settled) return;
      settled = true;
      clearAllTimers();
      cleanupListeners();
      resolvePromise(result);
    }

    function beginTermination() {
      if (terminating || exited || settled) return;
      terminating = true;
      stopPolling();
      if (!child) {
        exited = true;
        finish({
          ok: false,
          code: -1,
          stderr,
          stalled,
          cancelled,
          cancelReason,
          exited: true,
          unresolved: false
        });
        return;
      }
      try { child.kill('SIGTERM'); } catch (_) {}
      forceKillTimer = setTimeout(() => {
        forceKillTimer = null;
        if (exited || settled || !child) return;
        try { child.kill('SIGKILL'); } catch (_) {}
        exitDeadlineTimer = setTimeout(() => {
          exitDeadlineTimer = null;
          if (exited || settled) return;
          finish({
            ok: false,
            code: -1,
            stderr: stderr || 'FFmpeg process did not exit after SIGKILL.',
            stalled,
            cancelled,
            cancelReason,
            exited: false,
            unresolved: true
          });
        }, postKillWaitMs);
      }, killGraceMs);
    }

    function emitProgress() {
      if (!onProgress || settled || terminating) return;
      try {
        onProgress({
          processedSec: progressState.processedSec,
          totalSize: Math.max(progressState.totalSize, lastFileSize),
          frame: progressState.frame,
          speed: progressState.speed
        });
      } catch (_) {}
    }

    function onChildError(err) {
      exited = true;
      finish({
        ok: false,
        code: -1,
        stderr: err && err.message ? err.message : String(err),
        stalled,
        cancelled,
        cancelReason,
        exited: true,
        unresolved: false
      });
    }

    function onChildClose(code) {
      exited = true;
      finish({
        ok: !cancelled && !stalled && code === 0,
        code: typeof code === 'number' ? code : -1,
        stderr,
        stalled,
        cancelled,
        cancelReason,
        exited: true,
        unresolved: false
      });
    }

    try {
      child = spawnFn(ffmpegBin, args, { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      exited = true;
      finish({
        ok: false,
        code: -1,
        stderr: err && err.message ? err.message : String(err),
        stalled: false,
        cancelled: false,
        exited: true,
        unresolved: false
      });
      return { promise, cancel() {} };
    }

    if (child.stdout) {
      child.stdout.on('data', (chunk) => {
        if (settled || terminating) return;
        stdoutBuf += chunk.toString();
        let idx = stdoutBuf.indexOf('\n');
        while (idx !== -1) {
          const line = stdoutBuf.slice(0, idx);
          stdoutBuf = stdoutBuf.slice(idx + 1);
          const parsed = parseFfmpegProgressLine(line, progressState);
          if (parsed.progressed) {
            lastProgressAt = nowFn();
            emitProgress();
          }
          idx = stdoutBuf.indexOf('\n');
        }
      });
    }

    if (child.stderr) {
      child.stderr.on('data', (chunk) => {
        if (settled) return;
        const text = chunk.toString();
        stderr += text;
        if (stderr.length > 6000) stderr = stderr.slice(-4000);
        if (!terminating) {
          const parsed = parseFfmpegProgressLine(text, progressState);
          if (parsed.progressed) {
            lastProgressAt = nowFn();
            emitProgress();
          }
        }
      });
    }

    pollTimer = setInterval(() => {
      if (settled || terminating || exited) return;
      if (getOutputSize) {
        try {
          const size = Number(getOutputSize()) || 0;
          if (size > lastFileSize) {
            lastFileSize = size;
            lastProgressAt = nowFn();
            emitProgress();
            return;
          }
        } catch (_) {}
      }
      if (nowFn() - lastProgressAt >= stallTimeoutMs) {
        stalled = true;
        beginTermination();
      }
    }, pollIntervalMs);

    child.on('error', onChildError);
    child.on('close', onChildClose);

    function cancel(reason = 'user-cancelled') {
      if (settled || exited || cancelled) return;
      cancelled = true;
      cancelReason = reason;
      beginTermination();
    }

    return { promise, cancel };
  }

  function createRecordingFinalizationCoordinator(deps) {
    const d = deps || {};
    const fsApi = d.fs;
    const pathApi = d.path;
    const spawnFn = d.spawn;
    const resolveFfmpegBin = typeof d.resolveFfmpegBinary === 'function' ? d.resolveFfmpegBinary : () => 'ffmpeg';
    const getFreeBytes = typeof d.getFreeBytes === 'function' ? d.getFreeBytes : () => null;
    const onProgress = typeof d.onProgress === 'function' ? d.onProgress : () => {};
    const stallTimeoutMs = Number.isFinite(d.stallTimeoutMs) && d.stallTimeoutMs > 0 ? d.stallTimeoutMs : 120000;
    const pollIntervalMs = Number.isFinite(d.pollIntervalMs) && d.pollIntervalMs > 0 ? d.pollIntervalMs : undefined;
    const killGraceMs = Number.isFinite(d.killGraceMs) && d.killGraceMs >= 0 ? d.killGraceMs : 5000;
    const postKillWaitMs = Number.isFinite(d.postKillWaitMs) && d.postKillWaitMs >= 0 ? d.postKillWaitMs : 2000;

    let finalizing = false;
    let cancelled = false;
    let cancelReason = '';
    let activeController = null;

    function cancel(reason = 'user-cancelled') {
      cancelled = true;
      cancelReason = reason;
      if (activeController && typeof activeController.cancel === 'function') {
        try { activeController.cancel(reason); } catch (_) {}
        return true;
      }
      return false;
    }

    async function runStage(ffmpegBin, args, stageMeta, tempOutPath, durationSec, freeBytes, diskLow) {
      if (cancelled) {
        return { ok: false, code: -1, stderr: '', stalled: false, cancelled: true, cancelReason, exited: true, unresolved: false };
      }
      const getTempSize = () => {
        try { return fsApi.existsSync(tempOutPath) ? fsApi.statSync(tempOutPath).size : 0; } catch (_) { return 0; }
      };
      const report = (p = {}) => {
        const processedSec = Number(p.processedSec) || 0;
        const percent = durationSec > 0 ? Math.min(99, Math.round((processedSec / durationSec) * 100)) : null;
        onProgress({
          active: true,
          phase: stageMeta.phase,
          label: stageMeta.label,
          processedSec,
          durationSec,
          percent,
          speed: p.speed || '',
          bytesWritten: Number(p.totalSize) || getTempSize(),
          availableBytes: freeBytes,
          diskLow: !!diskLow
        });
      };
      report();
      const controller = runMonitoredFfmpeg({
        spawn: spawnFn,
        ffmpegBin,
        args,
        stallTimeoutMs,
        pollIntervalMs,
        killGraceMs,
        postKillWaitMs,
        getOutputSize: getTempSize,
        onProgress: report
      });
      activeController = controller;
      if (cancelled) {
        controller.cancel(cancelReason || 'user-cancelled');
      }
      try {
        return await controller.promise;
      } finally {
        if (activeController === controller) activeController = null;
      }
    }

    async function finalizeFile(inputPath, recordedMime = '', hasAudio = true, opts = {}) {
      if (!inputPath || !fsApi.existsSync(inputPath)) {
        return { ok: false, filePath: inputPath, fileName: pathApi.basename(inputPath || ''), bytes: 0 };
      }
      const origBytes = (() => { try { return fsApi.statSync(inputPath).size; } catch (_) { return 0; } })();
      if (origBytes <= 0) {
        return { ok: true, filePath: inputPath, fileName: pathApi.basename(inputPath), bytes: 0 };
      }

      const origExt = pathApi.extname(inputPath).replace(/^\./, '').toLowerCase() || 'webm';
      const origResult = (extra) => ({
        ok: true,
        filePath: inputPath,
        fileName: pathApi.basename(inputPath),
        bytes: origBytes,
        remuxed: false,
        transcoded: false,
        format: origExt,
        ...extra
      });

      const isShutdown = typeof opts.isShutdown === 'function' ? !!opts.isShutdown() : !!opts.skipSlowTranscode;
      if (cancelled) {
        return origResult({
          skipped: true,
          warning: 'MP4 conversion cancelled before start; original recording preserved safely.'
        });
      }

      const dir = pathApi.dirname(inputPath);
      const baseNoExt = pathApi.basename(inputPath).replace(/\.[^.]+$/, '');
      const finalMp4Name = `${baseNoExt}.mp4`;
      const finalMp4Path = pathApi.join(dir, finalMp4Name);
      const tempOutPath = pathApi.join(dir, `${baseNoExt}.ios-tmp.mp4`);
      const durationSec = Number.isFinite(opts.durationSec) && opts.durationSec > 0 ? opts.durationSec : 0;

      const freeBytes = getFreeBytes(dir);
      const diskCheck = evaluateDiskSpace({
        availableBytes: freeBytes,
        currentRecordedBytes: origBytes,
        isFinalizing: true
      });
      if (!diskCheck.canFinalizeSafely) {
        onProgress({
          active: false,
          phase: 'skipped',
          warning: 'Insufficient free disk space for MP4 conversion; original recording preserved safely.',
          availableBytes: freeBytes
        });
        return origResult({
          skipped: true,
          warning: 'Insufficient free disk space for MP4 conversion; original recording preserved safely.',
          availableBytes: freeBytes
        });
      }

      const cleanupTemp = () => {
        try { if (fsApi.existsSync(tempOutPath)) fsApi.unlinkSync(tempOutPath); } catch (_) {}
      };

      const ffmpegBin = resolveFfmpegBin();
      const mimeLower = String(recordedMime || '').toLowerCase();
      const isNativeAvcVideo = (mimeLower.includes('avc1') || mimeLower.includes('h264'));
      const isNativeAacAudio = (!hasAudio || mimeLower.includes('mp4a') || mimeLower.includes('aac'));
      const isNativeAvcAacMp4 = inputPath.toLowerCase().endsWith('.mp4') && isNativeAvcVideo && isNativeAacAudio;

      const stages = [];
      if (isNativeAvcAacMp4) {
        stages.push({
          phase: 'remux',
          label: 'Optimizing MP4 for playback…',
          remuxed: true,
          transcoded: false,
          args: ['-y', '-i', inputPath, '-map', '0:v:0', '-map', '0:a?', '-c', 'copy', '-tag:v', 'avc1', '-movflags', '+faststart', tempOutPath]
        });
      }
      if (isNativeAvcVideo && hasAudio && !isNativeAacAudio) {
        stages.push({
          phase: 'audio-transcode',
          label: 'Converting audio track to AAC MP4…',
          remuxed: true,
          transcoded: false,
          args: ['-y', '-i', inputPath, '-map', '0:v:0', '-map', '0:a?', '-c:v', 'copy', '-tag:v', 'avc1', '-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000', '-movflags', '+faststart', tempOutPath]
        });
      }
      stages.push({
        phase: 'transcode',
        label: 'Converting recording to iOS-ready MP4…',
        remuxed: false,
        transcoded: true,
        slow: true,
        args: [
          '-y', '-i', inputPath,
          '-map', '0:v:0', '-map', '0:a?',
          '-c:v', 'libx264', '-profile:v', 'high', '-level', '4.1', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-tag:v', 'avc1',
          ...(hasAudio ? ['-c:a', 'aac', '-b:a', '128k', '-ac', '2', '-ar', '48000'] : ['-an']),
          '-movflags', '+faststart',
          tempOutPath
        ]
      });

      let lastStderr = '';
      try {
        for (const stage of stages) {
          const shutdownNow = (typeof opts.isShutdown === 'function' ? !!opts.isShutdown() : false) || isShutdown;
          if (cancelled) {
            return origResult({
              skipped: true,
              warning: 'MP4 conversion skipped; original recording preserved safely.'
            });
          }
          if (stage.slow && shutdownNow) {
            return origResult({
              skipped: true,
              warning: 'Saved original recording immediately for app shutdown (skipped slow MP4 transcode).'
            });
          }

          cleanupTemp();
          const res = await runStage(ffmpegBin, stage.args, stage, tempOutPath, durationSec, freeBytes, diskCheck.low);
          lastStderr = res.stderr || lastStderr;

          if (res.unresolved || res.exited === false) {
            // Do NOT delete tempOutPath while the FFmpeg process may still hold/write it
            return origResult({
              unresolved: true,
              stalled: !!res.stalled,
              warning: 'FFmpeg process did not exit after stop request; original recording preserved and temporary file left untouched.'
            });
          }

          if (res.cancelled || cancelled) {
            cleanupTemp();
            return origResult({
              skipped: true,
              warning: 'MP4 conversion skipped; original recording preserved safely.'
            });
          }

          if (res.stalled) {
            cleanupTemp();
            return origResult({
              stalled: true,
              warning: 'MP4 conversion stalled and was stopped safely; original recording preserved.'
            });
          }

          if (res.ok && !cancelled && fsApi.existsSync(tempOutPath)) {
            const outSize = fsApi.statSync(tempOutPath).size;
            if (outSize > 0) {
              try {
                safeReplaceFile(fsApi, inputPath, tempOutPath, finalMp4Path);
                return {
                  ok: true,
                  filePath: finalMp4Path,
                  fileName: finalMp4Name,
                  bytes: outSize,
                  remuxed: stage.remuxed,
                  transcoded: stage.transcoded,
                  format: 'mp4'
                };
              } catch (_) {}
            }
          }
          cleanupTemp();
        }

        return origResult({
          warning: lastStderr ? 'Saved in original format (MP4 conversion failed)' : 'Saved in original format'
        });
      } finally {
        onProgress({ active: false });
      }
    }

    async function stopAndFinalize(params) {
      if (finalizing) {
        return { ok: false, error: 'Recording finalization is already in progress.' };
      }
      finalizing = true;
      cancelled = false;
      cancelReason = '';
      try {
        const p = params || {};
        const writer = p.writer || null;
        const filePath = p.filePath || '';
        const fileName = p.fileName || (filePath ? pathApi.basename(filePath) : '');
        const durationSec = Number.isFinite(p.durationSec) ? p.durationSec : 0;
        const writeResult = writer
          ? await writer.close()
          : { bytes: Number(p.fallbackBytes) || 0, error: new Error('Recording output writer is unavailable.') };
        if (typeof p.onWriterClosed === 'function') {
          p.onWriterClosed(writeResult);
        }
        if (writeResult.error) {
          return {
            ok: false,
            error: `Recording write failed; the partial file was preserved. ${writeResult.error.message || writeResult.error}`,
            filePath,
            fileName,
            bytes: writeResult.bytes,
            durationSec,
            format: pathApi.extname(filePath).replace(/^\./, '').toLowerCase() || 'webm'
          };
        }

        const finalized = await finalizeFile(filePath, p.mimeType || '', p.hasAudio !== false, {
          durationSec,
          isShutdown: p.isShutdown
        });
        return {
          ok: finalized.ok !== false,
          filePath: finalized.filePath || filePath,
          fileName: finalized.fileName || fileName,
          bytes: typeof finalized.bytes === 'number' ? finalized.bytes : writeResult.bytes,
          durationSec,
          format: finalized.format || 'mp4',
          remuxed: !!finalized.remuxed,
          transcoded: !!finalized.transcoded,
          skipped: !!finalized.skipped,
          stalled: !!finalized.stalled,
          unresolved: !!finalized.unresolved,
          warning: finalized.warning || ''
        };
      } catch (err) {
        return { ok: false, error: err && err.message ? err.message : String(err) };
      } finally {
        finalizing = false;
        activeController = null;
      }
    }

    return {
      stopAndFinalize,
      finalizeFile,
      cancel,
      isFinalizing: () => finalizing,
      isCancelled: () => cancelled,
      hasActiveProcess: () => !!activeController
    };
  }

  function safeReplaceFile(fsApi, inputPath, tempOutPath, finalMp4Path) {
    const backupPath = `${inputPath}.orig-bak`;
    const samePath = finalMp4Path === inputPath;
    if (samePath) {
      try { if (fsApi.existsSync(backupPath)) fsApi.unlinkSync(backupPath); } catch (_) {}
      fsApi.renameSync(inputPath, backupPath);
      try {
        fsApi.renameSync(tempOutPath, finalMp4Path);
      } catch (err) {
        try {
          if (!fsApi.existsSync(inputPath) && fsApi.existsSync(backupPath)) {
            fsApi.renameSync(backupPath, inputPath);
          }
        } catch (_) {}
        throw err;
      }
      try { if (fsApi.existsSync(backupPath)) fsApi.unlinkSync(backupPath); } catch (_) {}
      return true;
    }

    if (fsApi.existsSync(finalMp4Path)) {
      try { fsApi.unlinkSync(finalMp4Path); } catch (_) {}
    }
    fsApi.renameSync(tempOutPath, finalMp4Path);
    try { fsApi.unlinkSync(inputPath); } catch (_) {}
    return true;
  }

  function classifyStageMicHealth(options) {
    const config = options || {};
    const now = Number.isFinite(config.now) ? config.now : Date.now();
    const track = config.track || null;

    if (!config.phoneConnected) return 'phone-disconnected';
    if (config.phoneStatus === 'permission-unavailable') return 'permission-unavailable';
    if (config.phoneStatus === 'track-unavailable') return 'track-unavailable';
    if (config.phoneStatus === 'muted') return 'muted';
    if (config.phoneStatus === 'audio-context-suspended') return 'audio-context-suspended';
    if (config.phoneStatus === 'track-muted') return 'interrupted';
    if (!track) return 'track-unavailable';
    if (track.readyState === 'ended') return 'track-unavailable';
    if (config.peerState === 'failed' || config.peerState === 'closed' || config.peerState === 'disconnected') {
      return 'reconnecting';
    }
    if (track.muted) return 'interrupted';

    const startedAt = Number.isFinite(config.trackStartedAt) ? config.trackStartedAt : now;
    const lastSampleAt = Number.isFinite(config.lastSampleAt) ? config.lastSampleAt : 0;
    const referenceTime = lastSampleAt || startedAt;
    const timeoutMs = Number.isFinite(config.timeoutMs) ? config.timeoutMs : 30000;
    if (now - referenceTime > timeoutMs) return 'interrupted';
    if (!lastSampleAt) return 'checking';
    return 'receiving';
  }

  return {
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
    syncRemoteAudioTrack,
    syncAudioTrackBinding,
    writeChunkToStream
  };
});
