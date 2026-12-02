// ==========================================================================
// Cosmic Armada Gambit — Zero-Hitch Web Audio + Local MP3 Controller
// Pre-decodes local MP3 sound effects via Web Audio API for glitch-free
// 120 FPS rapid salvos, falling back seamlessly to HTMLAudioElement.
// ==========================================================================

(function(global) {
  'use strict';

  const SOUND_FILES = {
    background: './assets/audio/BACKGROUND.mp3',
    destroyed: './assets/audio/DESTROYED.mp3',
    intro: './assets/audio/INTRO.mp3',
    phaser: './assets/audio/PHASER.mp3',
    photon: './assets/audio/PHOTON TORP.mp3',
    quantum: './assets/audio/QUANTUM TORP.mp3',
    select: './assets/audio/SELECT.mp3',
  };

  // Relative levels multiplied by the master volume slider.
  const SOUND_LEVELS = {
    background: 0.25,
    destroyed: 1.0,
    intro: 0.85,
    phaser: 0.78,
    photon: 0.88,
    quantum: 0.88,
    select: 0.55,
  };

  const MIN_RETRIGGER_MS = {
    phaser: 45,
    photon: 35,
    quantum: 35,
    destroyed: 90,
    select: 20,
    intro: 500,
  };

  class ArmadaAudioPlayer {
    constructor() {
      this.volume = 0.65;
      this.muted = false;
      this.templates = {};
      this.buffers = {};
      this.activeSounds = new Set();
      this.activeNodes = new Set();
      this.reportedErrors = new Set();
      this.lastPlayedAt = {};
      this.maxVoices = 24;
      this.backgroundPending = false;
      this.introPlayed = false;

      this.audioCtx = null;
      this.masterGain = null;
      this.buffersRequested = false;

      try {
        const saved = localStorage.getItem('armada_volume');

        if (saved !== null) {
          const value = Number(saved);

          if (Number.isFinite(value)) {
            this.volume = Math.max(0, Math.min(1, value));
          }
        }
      } catch (error) {
        // Audio still works if browser storage is unavailable.
      }

      this.muted = this.volume === 0;

      Object.entries(SOUND_FILES).forEach(([name, path]) => {
        const audio = new Audio(path);
        audio.preload = 'auto';

        audio.addEventListener('error', () => {
          this.reportError(name);
        });

        this.templates[name] = audio;
      });

      this.background = this.templates.background;
      this.background.loop = true;

      this.applyVolume();
      this.initUnlockListeners();
    }

    ensureWebAudio() {
      if (this.audioCtx) return this.audioCtx;
      const Ctx = global.AudioContext || global.webkitAudioContext;
      if (!Ctx || typeof fetch !== 'function') return null;

      try {
        this.audioCtx = new Ctx();
        this.masterGain = this.audioCtx.createGain();
        this.masterGain.gain.value = this.muted ? 0 : this.volume;
        this.masterGain.connect(this.audioCtx.destination);
      } catch (error) {
        this.audioCtx = null;
        this.masterGain = null;
        return null;
      }

      if (!this.buffersRequested) {
        this.buffersRequested = true;
        this.preloadBuffers();
      }

      return this.audioCtx;
    }

    preloadBuffers() {
      if (!this.audioCtx) return;

      for (const [name, path] of Object.entries(SOUND_FILES)) {
        if (name === 'background') continue;
        fetch(path)
          .then((res) => (res.ok ? res.arrayBuffer() : null))
          .then((data) => {
            if (!data || !this.audioCtx) return null;
            return this.audioCtx.decodeAudioData(data);
          })
          .then((decoded) => {
            if (decoded) {
              this.buffers[name] = decoded;
            }
          })
          .catch(() => {
            // Fall back silently to HTMLAudioElement template playback.
          });
      }
    }

    reportError(name) {
      if (this.reportedErrors.has(name)) return;
      this.reportedErrors.add(name);
      console.warn('Unable to load or play audio file:', SOUND_FILES[name]);
    }

    initUnlockListeners() {
      const unlock = () => {
        this.resume();
      };

      window.addEventListener('pointerdown', unlock, {
        passive: true,
      });

      window.addEventListener('keydown', unlock);
    }

    effectiveVolume(name) {
      if (this.muted) return 0;

      return Math.max(
        0,
        Math.min(1, this.volume * (SOUND_LEVELS[name] || 1))
      );
    }

    applyVolume() {
      if (this.background) {
        this.background.volume = this.effectiveVolume('background');
      }

      if (this.masterGain && this.audioCtx) {
        this.masterGain.gain.setValueAtTime(
          this.muted ? 0 : this.volume,
          this.audioCtx.currentTime
        );
      }

      for (const voice of this.activeSounds) {
        voice.audio.volume = this.effectiveVolume(voice.name);
      }
    }

    resume() {
      const ctx = this.ensureWebAudio();
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      this.startBackground();
    }

    startBackground() {
      if (
        !this.background ||
        this.backgroundPending ||
        !this.background.paused ||
        this.muted ||
        this.volume === 0
      ) {
        return;
      }

      this.background.volume = this.effectiveVolume('background');
      this.backgroundPending = true;

      const attempt = this.background.play();

      if (attempt && typeof attempt.then === 'function') {
        attempt.then(() => {
          this.backgroundPending = false;
        }).catch((error) => {
          this.backgroundPending = false;

          if (
            error.name !== 'NotAllowedError' &&
            error.name !== 'AbortError'
          ) {
            this.reportError('background');
          }
        });
      } else {
        this.backgroundPending = false;
      }
    }

    stopBackground() {
      this.background.pause();
      this.background.currentTime = 0;
    }

    setVolume(value) {
      const number = Number(value);
      if (!Number.isFinite(number)) return;

      this.volume = Math.max(0, Math.min(1, number));
      this.muted = this.volume === 0;

      this.applyVolume();

      try {
        localStorage.setItem('armada_volume', String(this.volume));
      } catch (error) {
        // Optional preference storage.
      }

      if (!this.muted) {
        this.startBackground();
      }
    }

    getVolume() {
      return this.volume;
    }

    toggleMute() {
      this.muted = !this.muted;
      this.applyVolume();

      if (!this.muted) {
        this.startBackground();
      }

      return this.muted;
    }

    isMuted() {
      return this.muted;
    }

    releaseVoice(voice, stop = false) {
      if (stop) {
        voice.audio.pause();
      }

      voice.audio.onended = null;
      voice.audio.onerror = null;
      this.activeSounds.delete(voice);
    }

    playSound(name) {
      if (
        this.muted ||
        this.volume === 0 ||
        !this.templates[name]
      ) {
        return false;
      }

      const nowMs = performance.now();
      const cooldown = MIN_RETRIGGER_MS[name] || 20;
      if (this.lastPlayedAt[name] && nowMs - this.lastPlayedAt[name] < cooldown) {
        return true;
      }
      this.lastPlayedAt[name] = nowMs;

      // Prefer low-latency Web Audio API decoded buffer playback when unlocked.
      const ctx = this.ensureWebAudio();
      const buffer = this.buffers[name];
      if (ctx && this.masterGain && buffer && ctx.state === 'running') {
        try {
          if (this.activeNodes.size >= this.maxVoices) {
            const oldestNode = this.activeNodes.values().next().value;
            if (oldestNode) {
              try { oldestNode.stop(); } catch (e) {}
              this.activeNodes.delete(oldestNode);
            }
          }
          const src = ctx.createBufferSource();
          const gain = ctx.createGain();
          src.buffer = buffer;
          gain.gain.value = SOUND_LEVELS[name] || 1;
          src.connect(gain);
          gain.connect(this.masterGain);
          this.activeNodes.add(src);
          src.onended = () => {
            this.activeNodes.delete(src);
            try { src.disconnect(); gain.disconnect(); } catch (e) {}
          };
          src.start();
          return true;
        } catch (error) {
          // Fall through to HTMLAudio fallback below.
        }
      }

      if (this.activeSounds.size >= this.maxVoices) {
        const oldest = this.activeSounds.values().next().value;
        if (oldest) {
          this.releaseVoice(oldest, true);
        }
      }

      const audio = this.templates[name].cloneNode(true);
      audio.loop = false;
      audio.volume = this.effectiveVolume(name);

      const voice = { audio, name };
      this.activeSounds.add(voice);

      audio.onended = () => {
        this.releaseVoice(voice);
      };

      audio.onerror = () => {
        this.reportError(name);
        this.releaseVoice(voice);
      };

      const attempt = audio.play();

      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch((error) => {
          this.releaseVoice(voice);

          if (
            error.name !== 'NotAllowedError' &&
            error.name !== 'AbortError'
          ) {
            this.reportError(name);
          }
        });
      }

      return true;
    }

    stopAllEffects() {
      for (const voice of [...this.activeSounds]) {
        this.releaseVoice(voice, true);
      }
      for (const src of [...this.activeNodes]) {
        try { src.stop(); } catch (e) {}
        this.activeNodes.delete(src);
      }
    }

    // ---- Named MP3 effects ----

    playIntro() {
      if (this.introPlayed) return;
      this.introPlayed = this.playSound('intro');
      this.startBackground();
    }

    playPhaser() {
      this.playSound('phaser');
    }

    playPhotonTorpedo() {
      this.playSound('photon');
    }

    playQuantumTorpedo() {
      this.playSound('quantum');
    }

    playDestroyed() {
      this.playSound('destroyed');
    }

    playSelect() {
      this.playSound('select');
    }

    // ---- Compatibility with existing main.js ----

    playArcadeLaser() {
      this.playPhaser();
    }

    playChiptuneExplosion() {
      this.playDestroyed();
    }

    playCrispClick() {
      this.playSelect();
    }

    playConfirmSelect() {
      this.playSelect();
    }

    playShieldBlock() {}
    playGunshotBlast() {}
    playErrorBuzz() {}
    playVictoryFanfare() {}
    playDefeatMotif() {}
  }

  global.ArmadaAudio = new ArmadaAudioPlayer();
})(window);