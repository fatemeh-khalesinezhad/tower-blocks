/**
 * TOWER BLOCKS — LocalStorage Persistence Layer
 * Safely saves personal records per mode, lifetime totals, and preferences.
 */
(function (root) {
  'use strict';

  const STORAGE_KEY = 'tower_blocks_v1';
  const MODE_IDS = (root.TowerBlocks && root.TowerBlocks.MODE_ORDER) || [
    'classic',
    'time',
    'precision',
    'endless',
  ];

  function detectSystemReducedMotion() {
    try {
      return (
        typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch {
      return false;
    }
  }

  function createEmptyModeRecord() {
    return {
      bestScore: 0,
      bestHeight: 0,
      bestFloors: 0,
      bestAccuracy: 0,
      bestCombo: 0,
      gamesPlayed: 0,
      totalFloors: 0,
    };
  }

  function createDefaultData(options = {}) {
    const records = {};
    for (const id of MODE_IDS) {
      records[id] = createEmptyModeRecord();
    }
    const reducedMotion =
      typeof options.reducedMotion === 'boolean'
        ? options.reducedMotion
        : detectSystemReducedMotion();

    return {
      selectedMode: 'classic',
      records,
      lifetime: {
        totalGames: 0,
        totalFloors: 0,
        totalPerfects: 0,
        bestScoreOverall: 0,
        bestHeightOverall: 0,
      },
      preferences: {
        muted: false,
        volume: 0.72,
        showGuide: true,
        reducedMotion,
      },
    };
  }

  function clampNumber(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  function normalizePreferences(raw, fallback) {
    const base = fallback || createDefaultData({ reducedMotion: false }).preferences;
    if (!raw || typeof raw !== 'object') return { ...base };
    return {
      muted: raw.muted !== undefined ? Boolean(raw.muted) : base.muted,
      volume: raw.volume !== undefined ? clampNumber(raw.volume, 0, 1, base.volume) : base.volume,
      showGuide: raw.showGuide !== undefined ? Boolean(raw.showGuide) : base.showGuide,
      reducedMotion:
        raw.reducedMotion !== undefined ? Boolean(raw.reducedMotion) : base.reducedMotion,
    };
  }

  function normalizeData(raw) {
    const base = createDefaultData({ reducedMotion: false });
    if (!raw || typeof raw !== 'object') return base;

    if (MODE_IDS.includes(raw.selectedMode)) {
      base.selectedMode = raw.selectedMode;
    }

    if (raw.records && typeof raw.records === 'object') {
      for (const id of MODE_IDS) {
        const r = raw.records[id];
        if (!r || typeof r !== 'object') continue;
        base.records[id] = {
          bestScore: Math.round(clampNumber(r.bestScore, 0, 1e9, 0)),
          bestHeight: Number(clampNumber(r.bestHeight, 0, 1e6, 0).toFixed(1)),
          bestFloors: Math.round(clampNumber(r.bestFloors, 0, 1e6, 0)),
          bestAccuracy: Math.round(clampNumber(r.bestAccuracy, 0, 100, 0)),
          bestCombo: Math.round(clampNumber(r.bestCombo, 0, 1e5, 0)),
          gamesPlayed: Math.round(clampNumber(r.gamesPlayed, 0, 1e6, 0)),
          totalFloors: Math.round(clampNumber(r.totalFloors, 0, 1e7, 0)),
        };
      }
    }

    if (raw.lifetime && typeof raw.lifetime === 'object') {
      const l = raw.lifetime;
      base.lifetime = {
        totalGames: Math.round(clampNumber(l.totalGames, 0, 1e7, 0)),
        totalFloors: Math.round(clampNumber(l.totalFloors, 0, 1e8, 0)),
        totalPerfects: Math.round(clampNumber(l.totalPerfects, 0, 1e8, 0)),
        bestScoreOverall: Math.round(clampNumber(l.bestScoreOverall, 0, 1e9, 0)),
        bestHeightOverall: Number(clampNumber(l.bestHeightOverall, 0, 1e6, 0).toFixed(1)),
      };
    }

    base.preferences = normalizePreferences(raw.preferences, base.preferences);
    return base;
  }

  class StorageManager {
    constructor(storage) {
      this.storage = storage !== undefined ? storage : this._resolveBrowserStorage();
      this.data = this.load();
    }

    _resolveBrowserStorage() {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          return window.localStorage;
        }
      } catch {
        return null;
      }
      return null;
    }

    load() {
      if (!this.storage) return createDefaultData();
      try {
        const raw = this.storage.getItem(STORAGE_KEY);
        if (!raw) return createDefaultData();
        return normalizeData(JSON.parse(raw));
      } catch {
        return createDefaultData();
      }
    }

    save() {
      if (!this.storage) return;
      try {
        this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
      } catch {
        // Storage quota or privacy mode fallback: keep in-memory state cleanly
      }
    }

    getData() {
      return this.data;
    }

    getRecord(modeId) {
      return this.data.records[modeId] || createEmptyModeRecord();
    }

    getPreferences() {
      return this.data.preferences;
    }

    setSelectedMode(modeId) {
      if (!MODE_IDS.includes(modeId)) return;
      this.data.selectedMode = modeId;
      this.save();
    }

    updatePreferences(partial) {
      this.data.preferences = normalizePreferences(partial, this.data.preferences);
      this.save();
      return this.data.preferences;
    }

    recordRun(stats) {
      const modeId = MODE_IDS.includes(stats.modeId) ? stats.modeId : 'classic';
      const score = Math.round(clampNumber(stats.score, 0, 1e9, 0));
      const heightMeters = Number(clampNumber(stats.heightMeters, 0, 1e6, 0).toFixed(1));
      const floors = Math.round(clampNumber(stats.floors, 0, 1e6, 0));
      const placements = Math.round(clampNumber(stats.placements, 0, 1e6, 0));
      const accuracy = placements > 0 ? Math.round(clampNumber(stats.accuracy, 0, 100, 0)) : 0;
      const maxCombo = Math.round(clampNumber(stats.maxCombo, 0, 1e5, 0));
      const perfects = Math.round(clampNumber(stats.perfects, 0, 1e6, 0));

      const prev = this.data.records[modeId];
      const isNewBestScore = score > prev.bestScore;
      const isNewBestHeight = heightMeters > prev.bestHeight;

      this.data.records[modeId] = {
        bestScore: Math.max(prev.bestScore, score),
        bestHeight: Math.max(prev.bestHeight, heightMeters),
        bestFloors: Math.max(prev.bestFloors, floors),
        bestAccuracy: Math.max(prev.bestAccuracy, accuracy),
        bestCombo: Math.max(prev.bestCombo, maxCombo),
        gamesPlayed: prev.gamesPlayed + 1,
        totalFloors: prev.totalFloors + floors,
      };

      this.data.lifetime.totalGames += 1;
      this.data.lifetime.totalFloors += floors;
      this.data.lifetime.totalPerfects += perfects;
      this.data.lifetime.bestScoreOverall = Math.max(
        this.data.lifetime.bestScoreOverall,
        score
      );
      this.data.lifetime.bestHeightOverall = Math.max(
        this.data.lifetime.bestHeightOverall,
        heightMeters
      );

      this.save();

      return {
        isNewBestScore,
        isNewBestHeight,
        previousBestScore: prev.bestScore,
        previousBestHeight: prev.bestHeight,
        record: this.data.records[modeId],
      };
    }

    resetRecords() {
      const prefs = { ...this.data.preferences };
      const mode = this.data.selectedMode;
      this.data = createDefaultData({ reducedMotion: prefs.reducedMotion });
      this.data.preferences = prefs;
      this.data.selectedMode = mode;
      this.save();
    }
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  Object.assign(ns, {
    STORAGE_KEY,
    createDefaultData,
    normalizeData,
    StorageManager,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
