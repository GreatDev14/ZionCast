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

  function resolveRecordingAudioHealth(stageMicHealth, audioRequired, sourceAttached) {
    if (stageMicHealth === 'receiving' && audioRequired && !sourceAttached) return 'mixer-unavailable';
    return stageMicHealth;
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
    createSerializedChunkWriter,
    resolveRecordingAudioHealth,
    syncRemoteAudioTrack,
    syncAudioTrackBinding,
    writeChunkToStream
  };
});
