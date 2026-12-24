/**
 * TOWER BLOCKS — Game Engine & State Machine
 * Owns the requestAnimationFrame loop (clamped dt), state transitions,
 * physics orchestration, hitstop, camera damping, stability, and callbacks to UI.
 */
(function (root) {
  'use strict';

  const {
    WORLD,
    ParticlePool,
    clampDt,
    computeOverlap,
    computeStabilityStep,
    createFragment,
    getBlockPalette,
    getBlockSpeed,
    getModeConfig,
    stepFragment,
    stepSwayOscillator,
    updateMovingBlock,
    createRunStats,
    evaluatePlacement,
    getMasteryLabel,
    TowerRenderer,
  } = root.TowerBlocks;

  const MAX_FRAGMENTS = 24;
  const MAX_EFFECTS = 16;
  const MAX_FLOATING_TEXTS = 16;

  class TowerGame {
    constructor(canvas, storage, audio, callbacks = {}) {
      this.canvas = canvas;
      this.storage = storage;
      this.audio = audio;
      this.callbacks = callbacks;

      this.renderer = new TowerRenderer(canvas);
      this.particles = new ParticlePool(160);

      // Core state machine: 'title' | 'playing' | 'paused' | 'gameover'
      this.state = 'title';
      this.modeId = this.storage.getData().selectedMode || 'classic';

      this.rafId = null;
      this.lastTimestamp = 0;
      this.elapsedTime = 0;
      this.hitstopTimer = 0;

      // World entities
      this.blocks = [];
      this.activeBlock = null;
      this.fragments = [];
      this.effects = [];
      this.floatingTexts = [];

      // Camera & feel
      this.cameraY = 0;
      this.targetCameraY = 0;
      this.focusShiftPx = 0;
      this.trauma = 0;
      this.perfectFlashAlpha = 0;
      this.crackFlashAlpha = 0;

      // Stability physics
      this.stability = {
        instability: 0,
        leanBias: 0,
        swayAngle: 0,
        swayVelocity: 0,
        status: 'stable',
      };

      // Collapse / end beat
      this.pendingGameOver = false;
      this.gameOverTimer = 0;
      this.gameOverReason = '';
      this.collapseDir = 1;
      this.collapseProgress = 0;
      this.lastSummary = null;

      // Scoring run stats
      this.stats = createRunStats(this.modeId);
      this.lastHudTimerSent = -1;

      this._setupTitleShowcase();
      this._syncBodyState();
      this.handleResize();
    }

    isTransitioning() {
      return this.pendingGameOver;
    }

    _syncBodyState() {
      if (typeof document !== 'undefined') {
        document.body.dataset.state = this.state;
        document.body.dataset.mode = this.modeId;
        document.body.dataset.reducedMotion = String(
          Boolean(this.storage.getPreferences().reducedMotion)
        );
      }
    }

    startLoop() {
      if (this.rafId !== null) return;
      this.lastTimestamp = performance.now();
      const tick = (now) => {
        const rawDt = (now - this.lastTimestamp) / 1000;
        this.lastTimestamp = now;
        const dt = clampDt(rawDt);
        this._update(dt);
        this._render();
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
    }

    destroy() {
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      this.particles.clear();
      this.blocks.length = 0;
      this.fragments.length = 0;
      this.effects.length = 0;
      this.floatingTexts.length = 0;
      this.renderer.destroy();
    }

    handleResize() {
      const rect = this.canvas.parentElement
        ? this.canvas.parentElement.getBoundingClientRect()
        : { width: window.innerWidth, height: window.innerHeight };
      this.renderer.resize(rect.width, rect.height);
    }

    setMode(modeId) {
      const cfg = getModeConfig(modeId);
      this.modeId = cfg.id;
      this.storage.setSelectedMode(cfg.id);
      this._syncBodyState();
      if (this.callbacks.onModeChange) {
        this.callbacks.onModeChange(cfg.id, this.storage.getRecord(cfg.id));
      }
    }

    _resetVisualState() {
      this.blocks = [];
      this.fragments = [];
      this.effects = [];
      this.floatingTexts = [];
      this.particles.clear();
      this.pendingGameOver = false;
      this.collapseProgress = 0;
      this.hitstopTimer = 0;
      this.trauma = 0;
      this.perfectFlashAlpha = 0;
      this.crackFlashAlpha = 0;
      this.cameraY = 0;
      this.targetCameraY = 0;
    }

    _setupTitleShowcase() {
      this._resetVisualState();

      const demoOffsets = [0, 0, -4, 3, 2, -2, 0];
      let width = 220;
      for (let i = 0; i < demoOffsets.length; i++) {
        const y = -(i + 1) * WORLD.BLOCK_HEIGHT;
        if (i >= 2 && i % 2 === 0) width -= 12;
        this.blocks.push({
          x: -width * 0.5 + demoOffsets[i],
          y,
          width,
          height: WORLD.BLOCK_HEIGHT,
          floorIndex: i,
          palette: getBlockPalette(i - 1),
          squash: 0,
          glow: 0,
          wasPerfect: i === 6,
          cracked: false,
        });
      }

      const top = this.blocks[this.blocks.length - 1];
      this.activeBlock = {
        x: -top.width * 0.5 - 80,
        y: top.y - WORLD.BLOCK_HEIGHT,
        width: top.width,
        height: WORLD.BLOCK_HEIGHT,
        dir: 1,
        speed: 112,
        floorIndex: this.blocks.length,
        palette: getBlockPalette(this.blocks.length - 1),
      };

      this.stability = {
        instability: 0.08,
        leanBias: 0,
        swayAngle: 0,
        swayVelocity: 0,
        status: 'stable',
      };
    }

    startGame(modeId = null, unlockAudio = true) {
      if (modeId) this.setMode(modeId);
      const cfg = getModeConfig(this.modeId);

      if (unlockAudio) {
        this.audio.unlock();
        this.audio.playUiClick();
      }

      this.state = 'playing';
      this._syncBodyState();
      this._resetVisualState();

      this.stats = createRunStats(cfg.id);
      this.gameOverTimer = 0;
      this.gameOverReason = '';
      this.lastSummary = null;
      this.lastHudTimerSent = -1;

      this.stability = {
        instability: 0,
        leanBias: 0,
        swayAngle: 0,
        swayVelocity: 0,
        status: 'stable',
      };

      const baseW = cfg.baseWidth;
      this.blocks.push({
        x: -baseW * 0.5,
        y: -WORLD.BLOCK_HEIGHT,
        width: baseW,
        height: WORLD.BLOCK_HEIGHT,
        floorIndex: 0,
        palette: getBlockPalette(-1),
        squash: 0,
        glow: 0,
        wasPerfect: false,
        cracked: false,
      });

      this._spawnNextBlock(baseW, 1);
      this._emitHud();

      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('playing', null);
      }
    }

    _spawnNextBlock(width, floorNumber) {
      const dir = floorNumber % 2 === 1 ? 1 : -1;
      const travelHalf = WORLD.WIDTH * 0.5 - WORLD.SPAWN_MARGIN;
      const startX = dir === 1 ? -travelHalf : travelHalf - width;
      const speed = getBlockSpeed(floorNumber - 1, this.modeId);
      const y = -(floorNumber + 1) * WORLD.BLOCK_HEIGHT;

      this.activeBlock = {
        x: startX,
        y,
        width,
        height: WORLD.BLOCK_HEIGHT,
        dir,
        speed,
        floorIndex: floorNumber,
        palette: getBlockPalette(floorNumber - 1),
      };
    }

    pause() {
      if (this.state !== 'playing' || this.pendingGameOver) return;
      this.state = 'paused';
      this._syncBodyState();
      this.audio.playUiClick();
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('paused', {
          stats: { ...this.stats },
          stability: this.stability.status,
          instability: this.stability.instability,
        });
      }
    }

    resume() {
      if (this.state !== 'paused') return;
      this.state = 'playing';
      this._syncBodyState();
      this.audio.playUiClick();
      this.lastTimestamp = performance.now();
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('playing', null);
      }
    }

    returnToTitle() {
      this.state = 'title';
      this._syncBodyState();
      this.audio.playUiClick();
      this._setupTitleShowcase();
      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('title', null);
      }
    }

    dropBlock() {
      if (this.state !== 'playing' || this.pendingGameOver || !this.activeBlock) return;
      this.audio.unlock();

      const cfg = getModeConfig(this.modeId);
      const prevBlock = this.blocks[this.blocks.length - 1];
      const moving = this.activeBlock;
      const overlap = computeOverlap(moving, prevBlock, cfg.perfectTolerance);
      const { stats: nextStats, events } = evaluatePlacement(this.stats, overlap);
      this.stats = nextStats;

      const reducedMotion = this.storage.getPreferences().reducedMotion;

      if (events.isMiss) {
        this._pushFragment(createFragment(overlap.fragment, moving.y, moving.height, moving.palette));
        this.audio.playFall(true);
        this._addTrauma(reducedMotion ? 0.12 : 0.45);
        this._spawnFloatingText(
          moving.x + moving.width * 0.5,
          moving.y - 8,
          events.timeDelta < 0 ? '-5s!' : 'MISS',
          '#F08A65',
          20
        );

        if (events.gameOverReason) {
          this.activeBlock = null;
          this._beginGameOver(events.gameOverReason, overlap.offset >= 0 ? 1 : -1);
        } else {
          this.crackFlashAlpha = 0.7;
          this._spawnNextBlock(prevBlock.width, this.blocks.length);
        }
        this._emitHud();
        return;
      }

      let placedX = overlap.placed.x;
      let placedWidth = overlap.placed.width;
      let actualWidthGain = 0;

      if (events.widthBonus > 0 && placedWidth < cfg.baseWidth) {
        const targetW = Math.min(cfg.baseWidth, placedWidth + events.widthBonus);
        const grow = targetW - placedWidth;
        const travelHalf = WORLD.WIDTH * 0.5 - WORLD.SPAWN_MARGIN;
        placedWidth = targetW;
        actualWidthGain = Math.round(grow);
        placedX = Math.max(-travelHalf, Math.min(travelHalf - placedWidth, placedX - grow * 0.5));
      }

      this.blocks.push({
        x: placedX,
        y: moving.y,
        width: placedWidth,
        height: moving.height,
        floorIndex: this.stats.floors,
        palette: moving.palette,
        squash: 1.0,
        glow: events.isPerfect ? 1.0 : 0,
        wasPerfect: events.isPerfect,
        cracked: events.crackAdded,
      });

      if (overlap.fragment) {
        this._pushFragment(createFragment(overlap.fragment, moving.y, moving.height, moving.palette));
        this.audio.playFall(false);
      }

      const stab = computeStabilityStep(this.stability, overlap, this.modeId, this.stats.floors);
      this.stability = {
        ...this.stability,
        instability: stab.instability,
        leanBias: stab.leanBias,
        swayVelocity: stab.swayVelocity,
        status: stab.status,
      };

      const centerX = placedX + placedWidth * 0.5;

      if (events.isPerfect) {
        this.audio.playPerfect(this.stats.combo);
        if (events.isComboMilestone) {
          this.audio.playCombo();
        }
        if (!reducedMotion) {
          this.hitstopTimer = events.isComboMilestone ? 0.048 : 0.028;
          this.perfectFlashAlpha = events.isComboMilestone ? 0.9 : 0.55;
          this._addTrauma(events.isComboMilestone ? 0.34 : 0.18);
        }

        this._pushEffect({
          x: placedX,
          y: moving.y,
          width: placedWidth,
          height: moving.height,
          progress: 0,
          duration: events.isComboMilestone ? 0.56 : 0.42,
          alpha: 1,
          color: events.isComboMilestone ? '#F4BE72' : '#F5EEE2',
          isPerfect: true,
          isCombo: events.isComboMilestone,
        });

        this.particles.spawnBurst(centerX, moving.y + moving.height * 0.5, reducedMotion ? 6 : 20, {
          spreadX: Math.max(95, placedWidth * 0.72),
          minVy: -220,
          maxVy: -50,
          colors: ['#F4BE72', '#F5EEE2', '#F08A65'],
          gravity: 240,
          shape: 'diamond',
        });

        const label =
          cfg.id === 'time'
            ? 'PERFECT +2s'
            : this.stats.combo >= 2
              ? `PERFECT ×${this.stats.combo}`
              : 'PERFECT';
        const sub =
          actualWidthGain > 0
            ? `+${this.stats.lastPoints} · WIDTH +${actualWidthGain}`
            : `+${this.stats.lastPoints}`;
        this._spawnFloatingText(
          centerX,
          moving.y - 18,
          label,
          '#F4BE72',
          events.isComboMilestone ? 24 : 20,
          sub
        );
      } else {
        this.audio.playPlace(overlap.overlapRatio, this.stats.floors);
        if (events.crackAdded) {
          this.audio.playCrack();
          this.crackFlashAlpha = 0.85;
          this._addTrauma(reducedMotion ? 0.14 : 0.5);
          this._spawnFloatingText(
            centerX,
            moving.y - 18,
            'CRACK!',
            '#F08A65',
            22,
            `${this.stats.cracks}/${this.stats.maxCracks}`
          );
        } else {
          this._addTrauma(reducedMotion ? 0.04 : 0.14);
          this._spawnFloatingText(centerX, moving.y - 14, `+${this.stats.lastPoints}`, '#F5EEE2', 15);
        }

        this.particles.spawnBurst(centerX, moving.y + moving.height, reducedMotion ? 4 : 9, {
          spreadX: Math.max(55, placedWidth * 0.45),
          minVy: -95,
          maxVy: -18,
          colors: ['#F5EEE2', '#A9C6D9'],
          gravity: 340,
          sizeMin: 2,
          sizeMax: 4.5,
        });
      }

      const towerTopAbs = this.blocks.length * WORLD.BLOCK_HEIGHT;
      this.targetCameraY = Math.max(0, towerTopAbs - WORLD.BLOCK_HEIGHT * 6.2);

      if (events.gameOverReason) {
        this.activeBlock = null;
        this._beginGameOver(events.gameOverReason, this.stability.leanBias >= 0 ? 1 : -1);
      } else if (stab.collapsed) {
        this.activeBlock = null;
        this._beginGameOver('Tower collapsed', this.stability.leanBias >= 0 ? 1 : -1);
      } else {
        this._spawnNextBlock(placedWidth, this.blocks.length);
      }

      this._emitHud();
    }

    _pushFragment(frag) {
      if (this.fragments.length >= MAX_FRAGMENTS) {
        this.fragments.shift();
      }
      this.fragments.push(frag);
    }

    _pushEffect(eff) {
      if (this.effects.length >= MAX_EFFECTS) {
        this.effects.shift();
      }
      this.effects.push(eff);
    }

    _beginGameOver(reason, collapseDir = 1) {
      this.pendingGameOver = true;
      this.gameOverTimer = 0.62;
      this.gameOverReason = reason;
      this.collapseDir = collapseDir || 1;
      this.collapseProgress = 0;
      this.stats.cause = reason;
      this._addTrauma(0.55);
    }

    _finalizeGameOver() {
      this.pendingGameOver = false;
      this.state = 'gameover';
      this._syncBodyState();

      const saveResult = this.storage.recordRun(this.stats);
      this.audio.playGameOver(saveResult.isNewBestScore);

      this.lastSummary = {
        ...this.stats,
        cause: this.gameOverReason,
        mastery: getMasteryLabel(this.stats.floors, this.stats.accuracy),
        isNewBestScore: saveResult.isNewBestScore,
        isNewBestHeight: saveResult.isNewBestHeight,
        previousBestScore: saveResult.previousBestScore,
        bestScore: saveResult.record.bestScore,
        bestHeight: saveResult.record.bestHeight,
        bestAccuracy: saveResult.record.bestAccuracy,
        bestCombo: saveResult.record.bestCombo,
      };

      if (this.callbacks.onStateChange) {
        this.callbacks.onStateChange('gameover', this.lastSummary);
      }
    }

    _addTrauma(amount) {
      this.trauma = Math.min(1, this.trauma + amount);
    }

    _spawnFloatingText(x, y, text, color, size = 18, subText = '') {
      if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
        this.floatingTexts.shift();
      }
      this.floatingTexts.push({
        x,
        y,
        text,
        subText,
        color,
        size,
        scale: 0.72,
        life: 0,
        maxLife: 0.92,
        alpha: 1,
      });
    }

    _update(dt) {
      // Avoid unfair background timer drain if tab is hidden
      if (typeof document !== 'undefined' && document.hidden) return;

      this.elapsedTime += dt;

      // Keep title showcase tower strictly clear of the left-anchored menu panel on desktop
      const desiredShift =
        this.state === 'title' && this.renderer.width >= 1024 ? this.renderer.width * 0.18 : 0;
      this.focusShiftPx += (desiredShift - this.focusShiftPx) * Math.min(1, dt * 6);

      this.trauma = Math.max(0, this.trauma - dt * 2.2);
      this.perfectFlashAlpha = Math.max(0, this.perfectFlashAlpha - dt * 2.4);
      this.crackFlashAlpha = Math.max(0, this.crackFlashAlpha - dt * 2.2);

      if (this.state === 'paused') return;

      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        return;
      }

      for (let i = 0; i < this.blocks.length; i++) {
        const b = this.blocks[i];
        if (b.squash > 0.001) b.squash = Math.max(0, b.squash - dt * 6.5);
        if (b.glow > 0.001) b.glow = Math.max(0, b.glow - dt * 2.8);
      }

      this.cameraY += (this.targetCameraY - this.cameraY) * Math.min(1, dt * WORLD.CAMERA_DAMP);

      if (this.state === 'title') {
        this.stability.swayAngle = Math.sin(this.elapsedTime * 1.15) * 0.011;
      } else {
        const sway = stepSwayOscillator(this.stability, dt);
        this.stability.swayAngle = sway.swayAngle;
        this.stability.swayVelocity = sway.swayVelocity;
      }

      const travelHalf = WORLD.WIDTH * 0.5 - WORLD.SPAWN_MARGIN;
      if (this.activeBlock && !this.pendingGameOver) {
        if (this.state === 'title') {
          this.activeBlock = updateMovingBlock(this.activeBlock, dt, -190, 190);
        } else if (this.state === 'playing') {
          this.activeBlock = updateMovingBlock(this.activeBlock, dt, -travelHalf, travelHalf);
        }
      }

      if (this.state === 'playing' && !this.pendingGameOver && this.stats.timeRemaining !== null) {
        this.stats.timeRemaining = Math.max(0, this.stats.timeRemaining - dt);
        const rounded = Math.ceil(this.stats.timeRemaining * 10);
        if (rounded !== this.lastHudTimerSent) {
          this.lastHudTimerSent = rounded;
          if (this.callbacks.onTimerTick) {
            this.callbacks.onTimerTick(this.stats.timeRemaining);
          }
        }
        if (this.stats.timeRemaining <= 0) {
          this.activeBlock = null;
          this._beginGameOver('Time expired', 1);
          this._emitHud();
        }
      }

      if (this.pendingGameOver) {
        this.gameOverTimer -= dt;
        if (
          this.gameOverReason === 'Tower collapsed' ||
          this.gameOverReason === 'Structural failure'
        ) {
          this.collapseProgress = Math.min(1, this.collapseProgress + dt * 1.85);
        }
        if (this.gameOverTimer <= 0) {
          this._finalizeGameOver();
        }
      }

      for (let i = this.fragments.length - 1; i >= 0; i--) {
        if (!stepFragment(this.fragments[i], dt)) {
          this.fragments.splice(i, 1);
        }
      }

      for (let i = this.effects.length - 1; i >= 0; i--) {
        const e = this.effects[i];
        e.progress += dt / e.duration;
        e.alpha = Math.max(0, 1 - e.progress);
        if (e.progress >= 1) {
          this.effects.splice(i, 1);
        }
      }

      this.particles.update(dt);

      for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
        const ft = this.floatingTexts[i];
        ft.life += dt;
        const p = ft.life / ft.maxLife;
        ft.y -= dt * 38;
        ft.scale += (1.0 - ft.scale) * Math.min(1, dt * 14);
        ft.alpha = Math.max(0, 1 - Math.max(0, p - 0.45) / 0.55);
        if (ft.life >= ft.maxLife) {
          this.floatingTexts.splice(i, 1);
        }
      }
    }

    _emitHud() {
      if (!this.callbacks.onHudUpdate) return;
      const rec = this.storage.getRecord(this.modeId);
      this.callbacks.onHudUpdate({
        ...this.stats,
        stabilityStatus: this.stability.status,
        instability: this.stability.instability,
        leanBias: this.stability.leanBias,
        bestScore: rec.bestScore,
        bestHeight: rec.bestHeight,
      });
    }

    _render() {
      const prefs = this.storage.getPreferences();
      const cfg = getModeConfig(this.modeId);
      const shakeAmt = prefs.reducedMotion ? 0 : this.trauma * this.trauma * 9.5;
      const shakeX = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
      const shakeY = shakeAmt > 0.1 ? (Math.random() - 0.5) * shakeAmt * 2 : 0;
      const record = this.storage.getRecord(this.modeId);

      this.renderer.render({
        time: this.elapsedTime,
        cameraY: this.cameraY,
        blocks: this.blocks,
        activeBlock: this.activeBlock,
        fragments: this.fragments,
        particles: this.particles,
        effects: this.effects,
        floatingTexts: this.floatingTexts,
        swayAngle: this.stability.swayAngle,
        shakeX,
        shakeY,
        showGuide: prefs.showGuide,
        perfectTolerance: cfg.perfectTolerance,
        bestHeightMeters: this.state === 'title' ? 0 : record.bestHeight,
        modeId: this.modeId,
        state: this.state,
        collapseProgress: this.collapseProgress,
        collapseDir: this.collapseDir,
        focusShiftPx: this.focusShiftPx,
        perfectFlashAlpha: this.perfectFlashAlpha,
        crackFlashAlpha: this.crackFlashAlpha,
      });
    }
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  ns.TowerGame = TowerGame;
})(typeof globalThis !== 'undefined' ? globalThis : window);
