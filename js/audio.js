/**
 * TOWER BLOCKS — Procedural Web Audio Synthesizer
 * Warm architectural chimes, weighted placement thuds, falling slice shimmers,
 * combo chords, structural crack alerts, and game-over cadence.
 */
(function (root) {
  'use strict';

  const PENTATONIC_HZ = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];

  class AudioEngine {
    constructor(initialPrefs = {}) {
      this.ctx = null;
      this.master = null;
      this.muted = Boolean(initialPrefs.muted);
      this.volume =
        typeof initialPrefs.volume === 'number' && Number.isFinite(initialPrefs.volume)
          ? Math.max(0, Math.min(1, initialPrefs.volume))
          : 0.72;
      this._resumePromise = null;
    }

    unlock() {
      if (typeof window === 'undefined') return;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        try {
          this.ctx = new AudioCtx();
          this.master = this.ctx.createGain();
          this.master.gain.value = this.muted ? 0 : this.volume;
          this.master.connect(this.ctx.destination);
        } catch {
          this.ctx = null;
          return;
        }
      }
      if (this.ctx && this.ctx.state === 'suspended' && !this._resumePromise) {
        this._resumePromise = this.ctx
          .resume()
          .catch(() => {})
          .finally(() => {
            this._resumePromise = null;
          });
      }
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      this._syncGain();
    }

    setVolume(volume) {
      const n = Number(volume);
      this.volume = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 0;
      this._syncGain();
    }

    _syncGain() {
      if (!this.master || !this.ctx) return;
      const target = this.muted ? 0 : this.volume;
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    }

    _isAudible() {
      return Boolean(this.ctx && this.master && !this.muted && this.volume > 0.01);
    }

    /** Executes audio scheduling immediately when running, or right after unlock resume resolves */
    _withRunningContext(fn) {
      if (!this._isAudible()) return;
      if (this.ctx.state === 'running') {
        fn();
        return;
      }
      if (this._resumePromise) {
        const startedAt = Date.now();
        this._resumePromise.then(() => {
          if (this._isAudible() && this.ctx.state === 'running' && Date.now() - startedAt < 250) {
            fn();
          }
        });
      }
    }

    /** Schedules an oscillator and cleanly disconnects its nodes when finished */
    _playTone({ type, freq, endFreq, start, duration, amp, filterEnd }) {
      const safeFreq = Math.max(20, freq);
      const safeDur = Math.max(0.02, duration);
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(safeFreq, start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + safeDur);
      }

      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.linearRampToValueAtTime(amp, start + Math.min(0.015, safeDur * 0.2));
      gain.gain.exponentialRampToValueAtTime(0.0008, start + safeDur);

      let lastNode = osc;
      let filter = null;
      if (filterEnd !== undefined) {
        filter = this.ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(780, start);
        filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterEnd), start + safeDur);
        lastNode.connect(filter);
        lastNode = filter;
      }

      lastNode.connect(gain);
      gain.connect(this.master);

      osc.onended = () => {
        try {
          osc.disconnect();
          if (filter) filter.disconnect();
          gain.disconnect();
        } catch {
          // Safe cleanup on already-disconnected nodes
        }
      };

      osc.start(start);
      osc.stop(start + safeDur + 0.025);
    }

    /** Crisp subtle UI click */
    playUiClick() {
      this._withRunningContext(() => {
        this._playTone({
          type: 'triangle',
          freq: 540,
          endFreq: 320,
          start: this.ctx.currentTime,
          duration: 0.05,
          amp: 0.08,
        });
      });
    }

    /** Weighted architectural placement thud scaled by overlap quality & height */
    playPlace(overlapRatio = 0.8, floor = 1) {
      this._withRunningContext(() => {
        const now = this.ctx.currentTime;
        const pitchLift = Math.min(12, floor * 0.25);
        const baseFreq = 128 + overlapRatio * 48 + pitchLift * 4;

        this._playTone({
          type: 'triangle',
          freq: baseFreq * 1.45,
          endFreq: baseFreq * 0.62,
          start: now,
          duration: 0.13,
          amp: 0.28,
        });
        this._playTone({
          type: 'sine',
          freq: 420 + (1 - overlapRatio) * 90,
          endFreq: 190,
          start: now,
          duration: 0.045,
          amp: 0.09,
        });
      });
    }

    /** Ascending warm amber chime for perfect placements */
    playPerfect(combo = 1) {
      this._withRunningContext(() => {
        const now = this.ctx.currentTime;
        const idx = Math.min(PENTATONIC_HZ.length - 1, Math.max(0, combo - 1));
        const rootHz = PENTATONIC_HZ[idx];

        this._playTone({
          type: 'sine',
          freq: rootHz,
          start: now,
          duration: 0.34,
          amp: 0.22,
        });
        this._playTone({
          type: 'sine',
          freq: rootHz * 1.498,
          start: now + 0.035,
          duration: 0.42,
          amp: 0.14,
        });
      });
    }

    /** Descending filtered shimmer for trimmed falling pieces */
    playFall(isFullMiss = false) {
      this._withRunningContext(() => {
        this._playTone({
          type: 'sawtooth',
          freq: isFullMiss ? 340 : 280,
          endFreq: isFullMiss ? 78 : 115,
          start: this.ctx.currentTime,
          duration: isFullMiss ? 0.38 : 0.22,
          amp: isFullMiss ? 0.16 : 0.075,
          filterEnd: 180,
        });
      });
    }

    /** Uplifting chord arpeggio for combo milestones */
    playCombo() {
      this._withRunningContext(() => {
        const now = this.ctx.currentTime;
        const chord = [523.25, 659.25, 783.99, 1046.5];
        chord.forEach((freq, i) => {
          this._playTone({
            type: 'triangle',
            freq,
            start: now + i * 0.045,
            duration: 0.42,
            amp: 0.11,
          });
        });
      });
    }

    /** Structural crack warning (Precision mode) */
    playCrack() {
      this._withRunningContext(() => {
        this._playTone({
          type: 'square',
          freq: 195,
          endFreq: 72,
          start: this.ctx.currentTime,
          duration: 0.18,
          amp: 0.13,
        });
      });
    }

    /** Resonant low architectural cadence on game over */
    playGameOver(isNewBest = false) {
      this._withRunningContext(() => {
        const now = this.ctx.currentTime;
        const notes = isNewBest
          ? [392.0, 493.88, 587.33, 783.99]
          : [293.66, 261.63, 220.0, 174.61];

        notes.forEach((freq, i) => {
          this._playTone({
            type: isNewBest ? 'triangle' : 'sine',
            freq,
            start: now + i * 0.095,
            duration: 0.52,
            amp: isNewBest ? 0.15 : 0.17,
          });
        });
      });
    }

    destroy() {
      if (this.ctx) {
        this.ctx.close().catch(() => {});
        this.ctx = null;
        this.master = null;
      }
      this._resumePromise = null;
    }
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  ns.AudioEngine = AudioEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
