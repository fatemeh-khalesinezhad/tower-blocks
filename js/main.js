/**
 * TOWER BLOCKS — Application Entry & Input/UI Controller
 * Connects Canvas, TowerGame, StorageManager, AudioEngine, and accessible DOM overlays.
 */
(function (root) {
  'use strict';

  const { StorageManager, AudioEngine, MODE_CONFIG, MODE_ORDER, getModeConfig, TowerGame } =
    root.TowerBlocks;

  function $(id) {
    return document.getElementById(id);
  }

  function getFocusable(container) {
    if (!container) return [];
    return Array.from(
      container.querySelectorAll(
        'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]):not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])'
      )
    ).filter((el) => el.offsetParent !== null);
  }

  function init() {
    const canvas = $('game-canvas');
    if (!canvas) return;

    const storage = new StorageManager();
    const audio = new AudioEngine(storage.getPreferences());

    const ui = {
      titleScreen: $('title-screen'),
      hud: $('hud'),
      modeCards: Array.from(document.querySelectorAll('.mode-card')),
      modeRules: $('mode-rules-text'),
      titleBestScore: $('title-best-score'),
      titleBestHeight: $('title-best-height'),
      titleBestAcc: $('title-best-acc'),
      btnPlay: $('btn-play'),
      btnRecords: $('btn-records'),
      btnSettingsTitle: $('btn-settings-title'),

      // HUD
      hudScore: $('hud-score'),
      hudHeight: $('hud-height'),
      hudFloors: $('hud-floors'),
      hudAccuracy: $('hud-accuracy'),
      hudCombo: $('hud-combo'),
      hudComboVal: $('hud-combo-val'),
      hudTimerBox: $('hud-timer-box'),
      hudTimer: $('hud-timer'),
      hudIntegrityBox: $('hud-integrity-box'),
      hudIntegrityPips: $('hud-integrity-pips'),
      hudStabilityWidget: $('stability-widget'),
      hudStabilityText: $('hud-stability-text'),
      hudStabilityFill: $('hud-stability-fill'),
      hudStabilityNeedle: $('hud-stability-needle'),
      hudDropHint: $('hud-drop-hint'),

      btnMute: $('btn-mute'),
      iconSoundOn: $('icon-sound-on'),
      iconSoundOff: $('icon-sound-off'),
      btnSettingsHud: $('btn-settings-hud'),
      btnRestartHud: $('btn-restart-hud'),
      btnPause: $('btn-pause'),

      // Modals
      pauseOverlay: $('pause-overlay'),
      pauseModeLabel: $('pause-mode-label'),
      pauseScore: $('pause-score'),
      pauseHeight: $('pause-height'),
      pauseAccuracy: $('pause-accuracy'),
      btnResume: $('btn-resume'),
      btnPauseRestart: $('btn-pause-restart'),
      btnPauseMenu: $('btn-pause-menu'),

      gameoverOverlay: $('gameover-overlay'),
      gameoverKicker: $('gameover-kicker'),
      gameoverTitle: $('gameover-title'),
      gameoverCause: $('gameover-cause'),
      gameoverScore: $('gameover-score'),
      gameoverBestNote: $('gameover-best-note'),
      gameoverHeight: $('gameover-height'),
      gameoverAccuracy: $('gameover-accuracy'),
      gameoverCombo: $('gameover-combo'),
      gameoverFloors: $('gameover-floors'),
      gameoverPerfects: $('gameover-perfects'),
      btnPlayAgain: $('btn-play-again'),
      btnGameoverMenu: $('btn-gameover-menu'),

      settingsOverlay: $('settings-overlay'),
      settingMute: $('setting-mute'),
      settingVolume: $('setting-volume'),
      settingVolumeVal: $('setting-volume-val'),
      settingGuide: $('setting-guide'),
      settingMotion: $('setting-motion'),
      btnResetRecords: $('btn-reset-records'),
      btnSettingsClose: $('btn-settings-close'),

      recordsOverlay: $('records-overlay'),
      recordsEmpty: $('records-empty'),
      recordsTbody: $('records-tbody'),
      lifeGames: $('life-games'),
      lifeFloors: $('life-floors'),
      lifePerfects: $('life-perfects'),
      btnRecordsClose: $('btn-records-close'),
    };

    let resetConfirmArm = false;
    let resetToastTimer = null;
    let lastComboShown = 0;
    let lastFocusedBeforeModal = null;
    let lastNonZeroVolume = Math.max(0.2, storage.getPreferences().volume || 0.72);

    function syncAriaVisibility(state) {
      if (ui.titleScreen) {
        ui.titleScreen.setAttribute('aria-hidden', String(state !== 'title'));
      }
      if (ui.hud) {
        const showHud = state === 'playing' || state === 'paused';
        ui.hud.setAttribute('aria-hidden', String(!showHud));
      }
    }

    function getTopOpenModal() {
      if (!ui.settingsOverlay.classList.contains('is-hidden')) return ui.settingsOverlay;
      if (!ui.recordsOverlay.classList.contains('is-hidden')) return ui.recordsOverlay;
      if (!ui.gameoverOverlay.classList.contains('is-hidden')) return ui.gameoverOverlay;
      if (!ui.pauseOverlay.classList.contains('is-hidden')) return ui.pauseOverlay;
      return null;
    }

    function focusLater(el) {
      if (!el || typeof el.focus !== 'function') return;
      requestAnimationFrame(() => {
        try {
          el.focus({ preventScroll: true });
        } catch {
          el.focus();
        }
      });
    }

    function restoreFocus() {
      if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
        try {
          lastFocusedBeforeModal.focus({ preventScroll: true });
        } catch {
          lastFocusedBeforeModal.focus();
        }
      }
      lastFocusedBeforeModal = null;
    }

    function syncModeSelection(modeId) {
      const cfg = getModeConfig(modeId);
      const rec = storage.getRecord(cfg.id);

      for (const card of ui.modeCards) {
        const active = card.dataset.mode === cfg.id;
        card.classList.toggle('is-active', active);
        card.setAttribute('aria-checked', String(active));
        card.setAttribute('tabindex', active ? '0' : '-1');
      }

      ui.modeRules.textContent = cfg.rulesSummary;
      ui.titleBestScore.textContent = rec.bestScore.toLocaleString();
      ui.titleBestHeight.textContent = `${rec.bestHeight.toFixed(1)}m`;
      ui.titleBestAcc.textContent = `${rec.bestAccuracy}%`;
      ui.btnPlay.textContent = `Play ${cfg.name}`;
    }

    function syncPreferencesUi() {
      const prefs = storage.getPreferences();
      document.body.dataset.reducedMotion = String(Boolean(prefs.reducedMotion));

      ui.iconSoundOn.classList.toggle('is-hidden', prefs.muted);
      ui.iconSoundOff.classList.toggle('is-hidden', !prefs.muted);
      ui.btnMute.setAttribute('aria-label', prefs.muted ? 'Unmute audio' : 'Mute audio');

      ui.settingMute.setAttribute('aria-checked', String(!prefs.muted));
      ui.settingMute.textContent = prefs.muted ? 'Off' : 'On';

      const pct = Math.round(prefs.volume * 100);
      ui.settingVolume.value = String(pct);
      ui.settingVolumeVal.textContent = `${pct}%`;

      ui.settingGuide.setAttribute('aria-checked', String(prefs.showGuide));
      ui.settingGuide.textContent = prefs.showGuide ? 'On' : 'Off';

      ui.settingMotion.setAttribute('aria-checked', String(prefs.reducedMotion));
      ui.settingMotion.textContent = prefs.reducedMotion ? 'On' : 'Off';
    }

    function renderIntegrityPips(cracks, maxCracks) {
      if (!maxCracks) {
        ui.hudIntegrityBox.classList.add('is-hidden');
        return;
      }
      ui.hudIntegrityBox.classList.remove('is-hidden');
      const frag = document.createDocumentFragment();
      for (let i = 0; i < maxCracks; i++) {
        const isIntact = i < maxCracks - cracks;
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '20');
        svg.setAttribute('height', '20');
        svg.setAttribute('aria-hidden', 'true');

        const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
        poly.setAttribute('points', '12,2 22,12 12,22 2,12');
        poly.setAttribute('fill', isIntact ? '#A9C6D9' : 'rgba(245,238,226,0.08)');
        poly.setAttribute('stroke', isIntact ? '#F5EEE2' : 'rgba(240,138,101,0.58)');
        poly.setAttribute('stroke-width', '2');
        svg.appendChild(poly);

        if (!isIntact) {
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', '7');
          line.setAttribute('y1', '7');
          line.setAttribute('x2', '17');
          line.setAttribute('y2', '17');
          line.setAttribute('stroke', '#F08A65');
          line.setAttribute('stroke-width', '2');
          svg.appendChild(line);
        }

        frag.appendChild(svg);
      }
      ui.hudIntegrityPips.replaceChildren(frag);
    }

    function pulseCombo() {
      if (typeof ui.hudCombo.animate === 'function' && !storage.getPreferences().reducedMotion) {
        ui.hudCombo.animate([{ transform: 'scale(1.2)' }, { transform: 'scale(1)' }], {
          duration: 220,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        });
      }
    }

    function updateHud(hud) {
      ui.hudScore.textContent = hud.score.toLocaleString();
      ui.hudHeight.textContent = `${hud.heightMeters.toFixed(1)}m`;
      ui.hudFloors.textContent = String(hud.floors);
      ui.hudAccuracy.textContent = `${hud.placements > 0 ? hud.accuracy : 100}%`;

      if (hud.combo >= 2) {
        ui.hudCombo.classList.remove('is-hidden');
        ui.hudComboVal.textContent = `×${hud.combo}`;
        if (hud.combo !== lastComboShown) {
          pulseCombo();
        }
      } else {
        ui.hudCombo.classList.add('is-hidden');
      }
      lastComboShown = hud.combo;

      if (hud.timeRemaining !== null) {
        ui.hudTimerBox.classList.remove('is-hidden');
        updateTimerDisplay(hud.timeRemaining);
      } else {
        ui.hudTimerBox.classList.add('is-hidden');
      }

      renderIntegrityPips(hud.cracks, hud.maxCracks);

      const status = hud.stabilityStatus || 'stable';
      const instability = Math.max(0, Math.min(1, Number(hud.instability) || 0));
      ui.hudStabilityWidget.dataset.status = status;
      ui.hudStabilityText.textContent =
        status === 'critical' ? 'Critical' : status === 'sway' ? 'Sway' : 'Stable';

      // Show overall instability tension magnitude (works even when opposite errors cancel lean)
      if (ui.hudStabilityFill) {
        ui.hudStabilityFill.style.transform = `scaleX(${instability.toFixed(3)})`;
      }

      const maxOffsetPx = 54;
      const offsetPx = Math.max(
        -maxOffsetPx,
        Math.min(maxOffsetPx, (hud.leanBias || 0) * maxOffsetPx * (0.4 + instability * 0.6))
      );
      ui.hudStabilityNeedle.style.transform = `translateX(${offsetPx.toFixed(1)}px)`;

      ui.hudDropHint.classList.toggle('is-faded', hud.floors >= 2);
    }

    function updateTimerDisplay(sec) {
      const val = Math.max(0, sec);
      ui.hudTimer.textContent = `${val.toFixed(1)}s`;
      ui.hudTimerBox.classList.toggle('is-urgent', val <= 10);
    }

    function populateRecordsModal() {
      const data = storage.getData();
      const hasRuns = data.lifetime.totalGames > 0;
      ui.recordsEmpty.classList.toggle('is-hidden', hasRuns);

      const frag = document.createDocumentFragment();
      for (const id of MODE_ORDER) {
        const cfg = MODE_CONFIG[id];
        const rec = data.records[id];
        const tr = document.createElement('tr');

        const cells = [
          { text: cfg.name, cls: 'mode-cell' },
          { text: rec.bestScore.toLocaleString(), cls: 'num' },
          { text: `${rec.bestHeight.toFixed(1)}m`, cls: 'num' },
          { text: `${rec.bestAccuracy}%`, cls: 'num' },
          { text: rec.bestCombo > 0 ? `×${rec.bestCombo}` : '—', cls: 'num' },
          { text: String(rec.gamesPlayed), cls: 'num' },
        ];

        for (const c of cells) {
          const td = document.createElement('td');
          td.textContent = c.text;
          td.className = c.cls;
          tr.appendChild(td);
        }
        frag.appendChild(tr);
      }

      ui.recordsTbody.replaceChildren(frag);
      ui.lifeGames.textContent = String(data.lifetime.totalGames);
      ui.lifeFloors.textContent = data.lifetime.totalFloors.toLocaleString();
      ui.lifePerfects.textContent = data.lifetime.totalPerfects.toLocaleString();
    }

    function isSecondaryModalOpen() {
      return (
        !ui.settingsOverlay.classList.contains('is-hidden') ||
        !ui.recordsOverlay.classList.contains('is-hidden')
      );
    }

    function showGameOverModal(summary) {
      const cfg = getModeConfig(summary.modeId);
      ui.gameoverKicker.textContent = `${cfg.name} · ${summary.mastery}`;
      ui.gameoverTitle.textContent =
        summary.isNewBestScore && summary.score > 0 ? 'New Personal Best' : 'Tower Complete';
      ui.gameoverCause.textContent = summary.cause || 'Run ended';
      ui.gameoverScore.textContent = summary.score.toLocaleString();

      if (summary.isNewBestScore && summary.previousBestScore > 0) {
        const diff = summary.score - summary.previousBestScore;
        ui.gameoverBestNote.textContent = `+${diff.toLocaleString()} over previous best`;
        ui.gameoverBestNote.classList.add('is-new');
      } else if (summary.isNewBestScore && summary.score > 0) {
        ui.gameoverBestNote.textContent = 'First record set';
        ui.gameoverBestNote.classList.add('is-new');
      } else {
        ui.gameoverBestNote.textContent = `Personal Best ${summary.bestScore.toLocaleString()}`;
        ui.gameoverBestNote.classList.remove('is-new');
      }

      ui.gameoverHeight.textContent = `${summary.heightMeters.toFixed(1)}m`;
      ui.gameoverAccuracy.textContent = `${summary.placements > 0 ? summary.accuracy : 0}%`;
      ui.gameoverCombo.textContent = summary.maxCombo > 0 ? `×${summary.maxCombo}` : '0';
      ui.gameoverFloors.textContent = String(summary.floors);
      ui.gameoverPerfects.textContent = String(summary.perfects);

      ui.gameoverOverlay.classList.remove('is-hidden');
      focusLater(ui.btnPlayAgain);
    }

    function resetConfirmButton() {
      resetConfirmArm = false;
      if (resetToastTimer !== null) {
        clearTimeout(resetToastTimer);
        resetToastTimer = null;
      }
      ui.btnResetRecords.classList.remove('is-confirm');
      ui.btnResetRecords.textContent = 'Reset Records';
    }

    function hideAllModals() {
      ui.pauseOverlay.classList.add('is-hidden');
      ui.gameoverOverlay.classList.add('is-hidden');
      ui.settingsOverlay.classList.add('is-hidden');
      ui.recordsOverlay.classList.add('is-hidden');
      resetConfirmButton();
    }

    const game = new TowerGame(canvas, storage, audio, {
      onModeChange: (modeId) => syncModeSelection(modeId),
      onHudUpdate: (hud) => updateHud(hud),
      onTimerTick: (sec) => updateTimerDisplay(sec),
      onStateChange: (newState, payload) => {
        syncAriaVisibility(newState);
        if (newState === 'playing') {
          hideAllModals();
        } else if (newState === 'paused' && payload) {
          ui.pauseModeLabel.textContent = getModeConfig(game.modeId).name;
          ui.pauseScore.textContent = payload.stats.score.toLocaleString();
          ui.pauseHeight.textContent = `${payload.stats.heightMeters.toFixed(1)}m`;
          ui.pauseAccuracy.textContent = `${payload.stats.placements > 0 ? payload.stats.accuracy : 100}%`;
          ui.pauseOverlay.classList.remove('is-hidden');
          if (!isSecondaryModalOpen()) focusLater(ui.btnResume);
        } else if (newState === 'gameover' && payload) {
          showGameOverModal(payload);
          syncModeSelection(game.modeId);
        } else if (newState === 'title') {
          hideAllModals();
          syncModeSelection(game.modeId);
          focusLater(ui.btnPlay);
        }
      },
    });

    syncModeSelection(game.modeId);
    syncPreferencesUi();
    syncAriaVisibility(game.state);

    let resizeObserver = null;
    const onWindowResize = () => game.handleResize();
    if (typeof ResizeObserver === 'function') {
      resizeObserver = new ResizeObserver(() => game.handleResize());
      resizeObserver.observe(canvas.parentElement || document.body);
    } else {
      window.addEventListener('resize', onWindowResize);
    }

    // Passive first-gesture audio unlock so the very first click/drop sound plays immediately
    const onFirstGesture = () => {
      audio.unlock();
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
    };
    window.addEventListener('pointerdown', onFirstGesture, { passive: true });
    window.addEventListener('keydown', onFirstGesture, { passive: true });

    game.startLoop();

    // Support ?autostart=1 and ?mode= query params safely across http:// and file://
    try {
      const params = new URLSearchParams(window.location.search);
      const requestedMode = params.get('mode');
      if (requestedMode && MODE_CONFIG[requestedMode]) {
        game.setMode(requestedMode);
      }
      if (params.get('autostart') === '1') {
        game.startGame(game.modeId, false);
      }
    } catch {
      // Ignore malformed search query safely
    }

    function blurBtn(e) {
      if (e && e.currentTarget && typeof e.currentTarget.blur === 'function') {
        e.currentTarget.blur();
      }
    }

    // Mode selection cards + WAI-ARIA arrow-key navigation
    ui.modeCards.forEach((card, idx) => {
      card.addEventListener('click', (e) => {
        audio.unlock();
        audio.playUiClick();
        game.setMode(card.dataset.mode);
        blurBtn(e);
      });

      card.addEventListener('keydown', (e) => {
        let nextIdx = -1;
        if (e.code === 'ArrowRight' || e.code === 'ArrowDown') {
          nextIdx = (idx + 1) % ui.modeCards.length;
        } else if (e.code === 'ArrowLeft' || e.code === 'ArrowUp') {
          nextIdx = (idx - 1 + ui.modeCards.length) % ui.modeCards.length;
        }
        if (nextIdx >= 0) {
          e.preventDefault();
          audio.unlock();
          audio.playUiClick();
          const nextCard = ui.modeCards[nextIdx];
          game.setMode(nextCard.dataset.mode);
          nextCard.focus();
        }
      });
    });

    // Title actions
    ui.btnPlay.addEventListener('click', (e) => {
      blurBtn(e);
      game.startGame();
    });

    ui.btnRecords.addEventListener('click', (e) => {
      audio.unlock();
      audio.playUiClick();
      lastFocusedBeforeModal = e.currentTarget;
      populateRecordsModal();
      ui.recordsOverlay.classList.remove('is-hidden');
      focusLater(ui.btnRecordsClose);
    });

    function closeRecords() {
      audio.playUiClick();
      ui.recordsOverlay.classList.add('is-hidden');
      restoreFocus();
    }
    ui.btnRecordsClose.addEventListener('click', closeRecords);

    function openSettings(e) {
      if (game.isTransitioning()) return;
      audio.unlock();
      audio.playUiClick();
      lastFocusedBeforeModal = e.currentTarget;
      syncPreferencesUi();
      resetConfirmButton();
      if (game.state === 'playing') {
        game.pause();
      }
      ui.settingsOverlay.classList.remove('is-hidden');
      focusLater(ui.btnSettingsClose);
    }

    ui.btnSettingsTitle.addEventListener('click', openSettings);
    ui.btnSettingsHud.addEventListener('click', openSettings);

    function closeSettings() {
      audio.playUiClick();
      ui.settingsOverlay.classList.add('is-hidden');
      resetConfirmButton();
      if (game.state === 'paused') {
        focusLater(ui.btnResume);
        lastFocusedBeforeModal = null;
      } else {
        restoreFocus();
      }
    }
    ui.btnSettingsClose.addEventListener('click', closeSettings);

    function toggleMute() {
      const prefs = storage.getPreferences();
      const nextMuted = !prefs.muted;
      const update = { muted: nextMuted };
      // Restore last audible level when unmuting after dragging volume to 0
      if (!nextMuted && prefs.volume <= 0.01) {
        update.volume = lastNonZeroVolume;
        audio.setVolume(lastNonZeroVolume);
      }
      storage.updatePreferences(update);
      audio.setMuted(nextMuted);
      if (!nextMuted) {
        audio.unlock();
        audio.playUiClick();
      }
      syncPreferencesUi();
    }

    ui.btnMute.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleMute();
      blurBtn(e);
    });

    ui.settingMute.addEventListener('click', toggleMute);

    ui.settingVolume.addEventListener('input', (e) => {
      const vol = Number(e.target.value) / 100;
      const muted = vol <= 0.005;
      if (!muted) {
        lastNonZeroVolume = vol;
      }
      storage.updatePreferences({ volume: vol, muted });
      audio.setVolume(vol);
      audio.setMuted(muted);
      syncPreferencesUi();
    });

    ui.settingGuide.addEventListener('click', () => {
      const next = !storage.getPreferences().showGuide;
      storage.updatePreferences({ showGuide: next });
      audio.playUiClick();
      syncPreferencesUi();
    });

    ui.settingMotion.addEventListener('click', () => {
      const next = !storage.getPreferences().reducedMotion;
      storage.updatePreferences({ reducedMotion: next });
      audio.playUiClick();
      syncPreferencesUi();
    });

    ui.btnResetRecords.addEventListener('click', () => {
      if (!resetConfirmArm) {
        resetConfirmArm = true;
        ui.btnResetRecords.classList.add('is-confirm');
        ui.btnResetRecords.textContent = 'Click to confirm';
        return;
      }
      storage.resetRecords();
      resetConfirmArm = false;
      ui.btnResetRecords.classList.remove('is-confirm');
      ui.btnResetRecords.textContent = 'Records cleared';
      syncModeSelection(game.modeId);
      audio.playUiClick();
      if (resetToastTimer !== null) clearTimeout(resetToastTimer);
      resetToastTimer = setTimeout(() => {
        resetToastTimer = null;
        if (!resetConfirmArm) ui.btnResetRecords.textContent = 'Reset Records';
      }, 1600);
    });

    // HUD controls
    ui.btnPause.addEventListener('click', (e) => {
      e.stopPropagation();
      if (game.state === 'playing') game.pause();
      else if (game.state === 'paused') game.resume();
      blurBtn(e);
    });

    ui.btnRestartHud.addEventListener('click', (e) => {
      e.stopPropagation();
      game.startGame();
      blurBtn(e);
    });

    // Pause modal actions
    ui.btnResume.addEventListener('click', (e) => {
      blurBtn(e);
      game.resume();
    });
    ui.btnPauseRestart.addEventListener('click', (e) => {
      blurBtn(e);
      game.startGame();
    });
    ui.btnPauseMenu.addEventListener('click', (e) => {
      blurBtn(e);
      game.returnToTitle();
    });

    // Game Over modal actions
    ui.btnPlayAgain.addEventListener('click', (e) => {
      blurBtn(e);
      game.startGame();
    });
    ui.btnGameoverMenu.addEventListener('click', (e) => {
      blurBtn(e);
      game.returnToTitle();
    });

    // Canvas pointer/touch drop input
    const onPointerDown = (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (game.state === 'playing' && !isSecondaryModalOpen()) {
        e.preventDefault();
        game.dropBlock();
      }
    };
    canvas.addEventListener('pointerdown', onPointerDown);

    // Backdrop dismissal for secondary modals
    ui.settingsOverlay.addEventListener('click', (e) => {
      if (e.target === ui.settingsOverlay) closeSettings();
    });
    ui.recordsOverlay.addEventListener('click', (e) => {
      if (e.target === ui.recordsOverlay) closeRecords();
    });

    // Unified keyboard handler with modal focus trapping
    const onKeyDown = (e) => {
      if (e.code === 'Tab') {
        const modal = getTopOpenModal();
        if (modal) {
          const items = getFocusable(modal);
          if (items.length > 0) {
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            if (!modal.contains(active)) {
              e.preventDefault();
              first.focus();
            } else if (e.shiftKey && active === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && active === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }

      if (e.repeat) return;

      const tag = document.activeElement ? document.activeElement.tagName : '';
      const isInput = tag === 'INPUT';

      if (e.code === 'KeyM') {
        toggleMute();
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!ui.settingsOverlay.classList.contains('is-hidden')) {
          closeSettings();
          return;
        }
        if (!ui.recordsOverlay.classList.contains('is-hidden')) {
          closeRecords();
          return;
        }
        if (game.state === 'playing') {
          game.pause();
        } else if (game.state === 'paused') {
          game.resume();
        }
        return;
      }

      if (e.code === 'KeyR' && !isSecondaryModalOpen()) {
        if (game.state === 'playing' || game.state === 'paused' || game.state === 'gameover') {
          game.startGame();
        }
        return;
      }

      if ((e.code === 'Space' || e.code === 'Enter') && !isInput) {
        if (isSecondaryModalOpen()) return;

        if (game.state === 'playing') {
          e.preventDefault();
          game.dropBlock();
        } else if (game.state === 'title' && tag !== 'BUTTON') {
          e.preventDefault();
          game.startGame();
        } else if (game.state === 'gameover' && tag !== 'BUTTON') {
          e.preventDefault();
          game.startGame();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    const onBeforeUnload = () => {
      if (resizeObserver) resizeObserver.disconnect();
      else window.removeEventListener('resize', onWindowResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      canvas.removeEventListener('pointerdown', onPointerDown);
      if (resetToastTimer !== null) clearTimeout(resetToastTimer);
      game.destroy();
      audio.destroy();
    };
    window.addEventListener('beforeunload', onBeforeUnload, { once: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
