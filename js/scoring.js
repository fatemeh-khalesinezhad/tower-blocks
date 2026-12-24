/**
 * TOWER BLOCKS — Pure Scoring & Progression Rules
 * Transparent, mode-aware scoring, combo multipliers, accuracy stats, and height metrics.
 */
(function (root) {
  'use strict';

  const { getModeConfig, WORLD } = root.TowerBlocks;

  function createRunStats(modeId) {
    const cfg = getModeConfig(modeId);
    return {
      modeId: cfg.id,
      score: 0,
      floors: 0,
      heightMeters: 0,
      combo: 0,
      maxCombo: 0,
      perfects: 0,
      placements: 0,
      misses: 0,
      overlapSum: 0,
      accuracy: 100,
      timeRemaining: cfg.timeLimit,
      cracks: 0,
      maxCracks: cfg.maxCracks,
      widthRecoveries: 0,
      lastPoints: 0,
      lastLabel: '',
      cause: '',
    };
  }

  /**
   * Evaluates a single placement against current run stats and mode rules.
   * Pure function: returns a new stats snapshot + event descriptor without mutating input.
   */
  function evaluatePlacement(stats, overlapResult) {
    const cfg = getModeConfig(stats.modeId);
    const next = { ...stats };
    const events = {
      isPerfect: false,
      isMiss: false,
      isComboMilestone: false,
      timeDelta: 0,
      widthBonus: 0,
      crackAdded: false,
      gameOverReason: null,
    };

    if (overlapResult.result === 'miss') {
      events.isMiss = true;
      next.misses = (next.misses || 0) + 1;
      next.combo = 0;
      next.lastPoints = 0;

      if (cfg.id === 'time') {
        const penalty = 5;
        events.timeDelta = -penalty;
        next.timeRemaining = Math.max(0, (next.timeRemaining ?? 0) - penalty);
        next.lastLabel = '-5s';
        if (next.timeRemaining <= 0) {
          events.gameOverReason = 'Time expired';
        }
        return { stats: next, events };
      }

      next.lastLabel = 'Missed';
      events.gameOverReason = 'Missed tower';
      return { stats: next, events };
    }

    // Successful placement (perfect or partial)
    next.floors += 1;
    next.placements += 1;
    next.heightMeters = Number(
      ((next.floors * WORLD.BLOCK_HEIGHT) / WORLD.UNITS_PER_METER).toFixed(1)
    );
    next.overlapSum += overlapResult.overlapRatio;
    next.accuracy = Math.round((next.overlapSum / next.placements) * 100);

    let points = 0;

    if (overlapResult.result === 'perfect') {
      events.isPerfect = true;
      next.perfects += 1;
      next.combo += 1;
      if (next.combo > next.maxCombo) next.maxCombo = next.combo;

      const comboMult = Math.min(8, 1 + (next.combo - 1) * 0.5);
      const modePerfectBoost = cfg.id === 'precision' ? 1.5 : 1.0;
      points = Math.round((25 + 25 * comboMult) * modePerfectBoost);

      if (next.combo === 3 || (next.combo >= 5 && next.combo % 5 === 0)) {
        events.isComboMilestone = true;
      }

      if (cfg.id === 'time') {
        events.timeDelta = 2;
        next.timeRemaining = Math.min(99, (next.timeRemaining ?? 0) + 2);
        next.lastLabel = 'Perfect · +2s';
      } else if (next.combo >= 2) {
        next.lastLabel = `Perfect ×${next.combo}`;
      } else {
        next.lastLabel = 'Perfect';
      }

      if (cfg.recoveryCombo && next.combo % cfg.recoveryCombo === 0) {
        events.widthBonus = cfg.recoveryAmount;
        next.widthRecoveries += 1;
      }
    } else {
      next.combo = 0;
      const overlapPct = overlapResult.overlapRatio;
      const base = 10;
      const qualityBonus = Math.round(overlapPct * (cfg.id === 'precision' ? 30 : 15));
      const heightBonus = Math.min(20, Math.floor(next.floors / 5) * 2);
      points = base + qualityBonus + heightBonus;

      if (overlapPct >= 0.85) {
        next.lastLabel = 'Clean';
      } else if (overlapPct >= 0.6) {
        next.lastLabel = 'Good';
      } else {
        next.lastLabel = 'Edge';
      }

      if (cfg.id === 'precision' && overlapPct < 0.5 && cfg.maxCracks !== null) {
        next.cracks += 1;
        events.crackAdded = true;
        next.lastLabel = 'Crack!';
        if (next.cracks >= cfg.maxCracks) {
          events.gameOverReason = 'Structural failure';
        }
      }
    }

    next.score += points;
    next.lastPoints = points;

    return { stats: next, events };
  }

  /**
   * Computes mastery tier label for a completed run.
   */
  function getMasteryLabel(floors, accuracy) {
    if (floors >= 40 && accuracy >= 88) return 'Landmark';
    if (floors >= 25 && accuracy >= 82) return 'Skyscraper';
    if (floors >= 14) return 'High-Rise';
    if (floors >= 7) return 'Pavilion';
    return 'Foundation';
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  Object.assign(ns, {
    createRunStats,
    evaluatePlacement,
    getMasteryLabel,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
