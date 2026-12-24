/**
 * TOWER BLOCKS — Architectural HTML5 Canvas 2D Renderer
 * Renders golden-hour parallax skyline, drafted elevation markers, sculptural blocks,
 * active alignment guides matched to mode tolerance, tumbling fragments, and particles.
 */
(function (root) {
  'use strict';

  const { WORLD, getBlockPalette } = root.TowerBlocks;

  const PALETTE = {
    midnight: '#17243D',
    midnightDeep: '#101A2D',
    coral: '#F08A65',
    amber: '#F4BE72',
    sky: '#A9C6D9',
    ivory: '#F5EEE2',
  };

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function hexToRgb(hex) {
    const clean = hex.replace('#', '');
    const n = parseInt(clean, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function lerpColor(hexA, hexB, t) {
    const [r1, g1, b1] = hexToRgb(hexA);
    const [r2, g2, b2] = hexToRgb(hexB);
    const k = clamp(t, 0, 1);
    return `rgb(${Math.round(lerp(r1, r2, k))}, ${Math.round(lerp(g1, g2, k))}, ${Math.round(lerp(b1, b2, k))})`;
  }

  class TowerRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.width = 1280;
      this.height = 720;
      this.dpr = 1;
      this.worldScale = 1;

      this.farBuildings = this._generateBuildings(22, 0.22, 90, 260, 13);
      this.midBuildings = this._generateBuildings(18, 0.42, 65, 195, 29);
      this.nearBuildings = this._generateBuildings(14, 0.65, 45, 130, 53);
      this.clouds = this._generateClouds(10);
      this.stars = this._generateStars(48);

      this.vignetteCanvas = null;
      this._skyGrad = null;
      this._skyGradBand = -1;
      this._skyGradHeight = -1;
      this._groundGrad = null;
    }

    _seeded(seed) {
      let s = seed % 2147483647;
      if (s <= 0) s += 2147483646;
      return () => {
        s = (s * 16807) % 2147483647;
        return (s - 1) / 2147483646;
      };
    }

    _generateBuildings(count, depth, minH, maxH, seed) {
      const rand = this._seeded(seed);
      const list = [];
      for (let i = 0; i < count; i++) {
        const w = 36 + rand() * 78;
        const h = minH + rand() * (maxH - minH);
        const xNorm = i / count - 0.1 + (rand() - 0.5) * 0.04;
        const roof = rand() > 0.6 ? 'setback' : rand() > 0.35 ? 'slanted' : 'flat';
        const windows = [];
        const cols = Math.max(2, Math.floor(w / 18));
        const rows = Math.max(2, Math.floor(h / 26));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            if (rand() > 0.58) {
              windows.push({ c, r, cols, rows, warm: rand() > 0.3 });
            }
          }
        }
        list.push({ xNorm, w, h, roof, depth, windows });
      }
      return list;
    }

    _generateClouds(count) {
      const rand = this._seeded(91);
      const clouds = [];
      for (let i = 0; i < count; i++) {
        clouds.push({
          x: rand(),
          yWorld: 155 + i * 155 + rand() * 80,
          w: 96 + rand() * 110,
          h: 24 + rand() * 16,
          speed: 4 + rand() * 6,
          alpha: 0.16 + rand() * 0.12,
          puffOffset: (rand() - 0.5) * 0.22,
        });
      }
      return clouds;
    }

    _generateStars(count) {
      const rand = this._seeded(211);
      const stars = [];
      for (let i = 0; i < count; i++) {
        stars.push({
          x: rand(),
          y: rand() * 0.72,
          r: 1.0 + rand() * 1.9,
          phase: rand() * Math.PI * 2,
          speed: 0.8 + rand() * 1.6,
        });
      }
      return stars;
    }

    _buildVignetteCache() {
      if (typeof document === 'undefined') return;
      const vc = document.createElement('canvas');
      vc.width = Math.max(1, Math.round(this.width));
      vc.height = Math.max(1, Math.round(this.height));
      const vctx = vc.getContext('2d');
      if (vctx) {
        const vig = vctx.createRadialGradient(
          vc.width * 0.5,
          vc.height * 0.45,
          Math.min(vc.width, vc.height) * 0.34,
          vc.width * 0.5,
          vc.height * 0.5,
          Math.max(vc.width, vc.height) * 0.85
        );
        vig.addColorStop(0, 'rgba(16, 26, 45, 0)');
        vig.addColorStop(1, 'rgba(16, 26, 45, 0.36)');
        vctx.fillStyle = vig;
        vctx.fillRect(0, 0, vc.width, vc.height);
      }
      this.vignetteCanvas = vc;
    }

    resize(cssWidth, cssHeight) {
      this.width = Math.max(300, cssWidth);
      this.height = Math.max(300, cssHeight);
      this.dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 2);
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = `${this.width}px`;
      this.canvas.style.height = `${this.height}px`;

      const fitW = this.width / WORLD.WIDTH;
      const fitH = this.height / 760;
      this.worldScale = clamp(Math.min(fitW, fitH * 1.15), 0.62, 1.38);

      this._skyGrad = null;
      this._skyGradBand = -1;
      this._skyGradHeight = -1;
      this._buildVignetteCache();
    }

    destroy() {
      this.vignetteCanvas = null;
      this._skyGrad = null;
      this._groundGrad = null;
    }

    _worldOriginX(focusShiftPx) {
      return this.width * 0.5 + focusShiftPx;
    }

    _worldOriginY(cameraY) {
      return this.height * 0.81 + cameraY * this.worldScale;
    }

    render(snapshot) {
      const ctx = this.ctx;
      if (!ctx) return;

      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      const {
        time,
        cameraY,
        blocks,
        activeBlock,
        fragments,
        particles,
        effects,
        floatingTexts,
        swayAngle,
        shakeX,
        shakeY,
        showGuide,
        perfectTolerance,
        bestHeightMeters,
        modeId,
        state,
        collapseProgress,
        collapseDir,
        focusShiftPx,
        perfectFlashAlpha,
        crackFlashAlpha,
      } = snapshot;

      const altitude = clamp(cameraY / 1100, 0, 1);

      this._drawSky(ctx, altitude, time);
      this._drawStars(ctx, altitude, time);
      this._drawCelestialDisc(ctx, altitude, focusShiftPx);
      this._drawClouds(ctx, cameraY, time);

      this._drawSkylineLayer(ctx, this.farBuildings, cameraY, 0.1, '#365278', altitude, false);
      this._drawSkylineLayer(ctx, this.midBuildings, cameraY, 0.18, '#24385A', altitude, true);
      this._drawSkylineLayer(ctx, this.nearBuildings, cameraY, 0.28, '#192842', altitude, true);

      const originX = this._worldOriginX(focusShiftPx) + shakeX;
      const originY = this._worldOriginY(cameraY) + shakeY;

      this._drawElevationScale(ctx, originY, cameraY, bestHeightMeters, state);

      ctx.save();
      ctx.translate(originX, originY);
      ctx.scale(this.worldScale, this.worldScale);

      // Draw falling fragments strictly behind/above the ground plaza plane so they don't clip through stone
      if (fragments.length > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-1800, -4000, 3600, 4002);
        ctx.clip();
        for (let i = 0; i < fragments.length; i++) {
          this._drawFragment(ctx, fragments[i]);
        }
        ctx.restore();
      }

      this._drawGroundPlaza(ctx, blocks.length > 0 ? blocks[0].width : WORLD.BASE_WIDTH);

      const topBlock = blocks[blocks.length - 1];
      ctx.save();
      const totalTilt =
        swayAngle +
        (collapseProgress > 0 ? collapseDir * collapseProgress * collapseProgress * 1.18 : 0);
      ctx.rotate(totalTilt);

      if (blocks.length > 0) {
        this._drawFoundationShadow(ctx, blocks[0]);
      }

      for (let i = 0; i < blocks.length; i++) {
        this._drawBlock(ctx, blocks[i], i === blocks.length - 1, time, i === 0);
      }

      if (activeBlock && topBlock && showGuide && state === 'playing') {
        this._drawAlignmentGuides(ctx, topBlock, activeBlock, perfectTolerance, time);
      }

      ctx.restore();

      if (activeBlock && (state === 'playing' || state === 'title' || state === 'paused')) {
        this._drawActiveBlock(ctx, activeBlock, modeId, time);
      }

      for (let i = 0; i < effects.length; i++) {
        this._drawEffect(ctx, effects[i]);
      }

      this._drawParticles(ctx, particles);
      this._drawFloatingTexts(ctx, floatingTexts);

      ctx.restore();

      if (perfectFlashAlpha > 0.005) {
        const grad = ctx.createRadialGradient(
          this.width * 0.5,
          this.height * 0.42,
          this.width * 0.12,
          this.width * 0.5,
          this.height * 0.5,
          this.width * 0.72
        );
        grad.addColorStop(0, `rgba(244, 190, 114, ${perfectFlashAlpha * 0.18})`);
        grad.addColorStop(1, 'rgba(244, 190, 114, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (crackFlashAlpha > 0.005) {
        ctx.fillStyle = `rgba(240, 138, 101, ${crackFlashAlpha * 0.22})`;
        ctx.fillRect(0, 0, this.width, this.height);
      }

      if (this.vignetteCanvas) {
        ctx.drawImage(this.vignetteCanvas, 0, 0, this.width, this.height);
      }

      ctx.restore();
    }

    _drawSky(ctx, altitude, time) {
      const band = Math.round(altitude * 25);
      if (!this._skyGrad || this._skyGradBand !== band || this._skyGradHeight !== this.height) {
        const a = band / 25;
        const grad = ctx.createLinearGradient(0, 0, 0, this.height);
        grad.addColorStop(0, lerpColor('#17243D', '#0F1829', a));
        grad.addColorStop(0.32, lerpColor('#2A4166', '#192947', a));
        grad.addColorStop(0.68, lerpColor('#6E93B0', '#2E496E', a));
        grad.addColorStop(0.89, lerpColor('#D9B996', '#56789A', Math.min(1, a * 1.18)));
        grad.addColorStop(1, lerpColor('#F4BE72', '#263B5B', Math.min(1, a * 1.25)));
        this._skyGrad = grad;
        this._skyGradBand = band;
        this._skyGradHeight = this.height;
      }

      ctx.fillStyle = this._skyGrad;
      ctx.fillRect(0, 0, this.width, this.height);

      const drift = Math.sin(time * 0.12) * 8;
      ctx.strokeStyle = 'rgba(245, 238, 226, 0.045)';
      ctx.lineWidth = 1;
      const step = Math.max(90, this.width / 12);
      ctx.beginPath();
      for (let x = (this.width % step) * 0.5 + drift; x < this.width; x += step) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, this.height);
      }
      ctx.stroke();
    }

    _drawStars(ctx, altitude, time) {
      const baseVisibility = clamp(0.18 + altitude * 0.82, 0.18, 1);
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        const twinkle = 0.55 + 0.45 * Math.sin(time * s.speed + s.phase);
        const alpha = baseVisibility * twinkle * (0.28 + (1 - s.y) * 0.55);
        if (alpha < 0.04) continue;
        ctx.fillStyle = `rgba(245, 238, 226, ${alpha.toFixed(3)})`;
        const x = s.x * this.width;
        const y = s.y * this.height;
        ctx.beginPath();
        ctx.moveTo(x, y - s.r);
        ctx.lineTo(x + s.r * 0.65, y);
        ctx.lineTo(x, y + s.r);
        ctx.lineTo(x - s.r * 0.65, y);
        ctx.closePath();
        ctx.fill();
      }
    }

    _drawCelestialDisc(ctx, altitude, focusShiftPx) {
      const discX = this.width * 0.5 + focusShiftPx * 0.25 + this.width * 0.19;
      const discY = this.height * lerp(0.56, 0.26, altitude);
      const radius = clamp(Math.min(this.width, this.height) * 0.095, 42, 86);

      const halo = ctx.createRadialGradient(discX, discY, radius * 0.4, discX, discY, radius * 3.1);
      halo.addColorStop(0, `rgba(244, 190, 114, ${lerp(0.32, 0.14, altitude)})`);
      halo.addColorStop(0.5, `rgba(240, 138, 101, ${lerp(0.11, 0.04, altitude)})`);
      halo.addColorStop(1, 'rgba(244, 190, 114, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(discX, discY, radius * 3.1, 0, Math.PI * 2);
      ctx.fill();

      const discGrad = ctx.createLinearGradient(discX, discY - radius, discX, discY + radius);
      discGrad.addColorStop(0, PALETTE.ivory);
      discGrad.addColorStop(1, altitude > 0.6 ? PALETTE.sky : PALETTE.amber);
      ctx.globalAlpha = lerp(0.72, 0.34, altitude);
      ctx.fillStyle = discGrad;
      ctx.beginPath();
      ctx.arc(discX, discY, radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = `rgba(245, 238, 226, ${lerp(0.24, 0.14, altitude)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(discX, discY, radius * 1.48, -Math.PI * 0.75, Math.PI * 0.25);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    _drawClouds(ctx, cameraY, time) {
      for (let i = 0; i < this.clouds.length; i++) {
        const c = this.clouds[i];
        const screenY = this.height * 0.78 - (c.yWorld - cameraY * 0.28) * this.worldScale;
        if (screenY < -80 || screenY > this.height * 0.82) continue;

        const wrapW = this.width + c.w * 2;
        const x = ((c.x * wrapW + time * c.speed) % wrapW) - c.w;
        const baseY = screenY + c.h;

        ctx.save();
        ctx.globalAlpha = c.alpha;

        ctx.fillStyle = PALETTE.ivory;
        ctx.beginPath();
        ctx.moveTo(x, baseY);
        ctx.lineTo(x + c.w, baseY);
        ctx.arc(x + c.w * 0.82, baseY - c.h * 0.22, c.h * 0.38, 0.3, Math.PI * 1.48, true);
        ctx.arc(
          x + c.w * (0.52 + c.puffOffset),
          baseY - c.h * 0.45,
          c.h * 0.56,
          -0.1,
          Math.PI + 0.15,
          true
        );
        ctx.arc(x + c.w * 0.2, baseY - c.h * 0.2, c.h * 0.36, -0.35, Math.PI + 0.05, true);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.sky;
        ctx.globalAlpha = c.alpha * 0.55;
        ctx.fillRect(x + c.w * 0.06, baseY - 4, c.w * 0.88, 4);
        ctx.restore();
      }
    }

    _drawSkylineLayer(ctx, buildings, cameraY, parallax, color, altitude, drawWindows) {
      const baseY = this.height * 0.81 + cameraY * parallax * this.worldScale;
      if (baseY > this.height + 420) return;

      const fade = clamp(1 - altitude * 0.62, 0.16, 1);
      ctx.save();
      ctx.globalAlpha = fade;

      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        const x = b.xNorm * this.width * 1.12;
        const w = b.w * clamp(this.width / 1100, 0.72, 1.32);
        const h = b.h * clamp(this.height / 820, 0.62, 1.16) * (0.62 + parallax * 0.9);
        const topY = baseY - h;

        ctx.fillStyle = color;
        if (b.roof === 'setback') {
          ctx.fillRect(x, topY + 22, w, h - 22);
          ctx.fillRect(x + w * 0.18, topY, w * 0.64, 24);
        } else if (b.roof === 'slanted') {
          ctx.beginPath();
          ctx.moveTo(x, baseY);
          ctx.lineTo(x, topY + 18);
          ctx.lineTo(x + w, topY);
          ctx.lineTo(x + w, baseY);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(x, topY, w, h);
        }

        ctx.fillStyle = 'rgba(244, 190, 114, 0.1)';
        ctx.fillRect(x, b.roof === 'setback' ? topY + 22 : topY, 2, h);

        if (drawWindows && altitude < 0.75) {
          const winW = Math.max(2.5, w / 12);
          const winH = 5;
          for (let j = 0; j < b.windows.length; j++) {
            const win = b.windows[j];
            const wx = x + ((win.c + 0.6) / win.cols) * w - winW * 0.5;
            const wy = topY + 28 + ((win.r + 0.5) / win.rows) * (h - 40);
            if (wy > baseY - 10) continue;
            ctx.fillStyle = win.warm
              ? 'rgba(244, 190, 114, 0.28)'
              : 'rgba(169, 198, 217, 0.18)';
            ctx.fillRect(wx, wy, winW, winH);
          }
        }
      }

      ctx.restore();
    }

    _drawElevationScale(ctx, originY, cameraY, bestHeightMeters, state) {
      const stepMeters = 5;
      const stepWorld = stepMeters * WORLD.UNITS_PER_METER;
      const minMeters = Math.max(stepMeters, Math.floor((cameraY - 220) / stepWorld) * stepMeters);
      const maxMeters =
        minMeters + Math.ceil(this.height / this.worldScale / stepWorld) * stepMeters + 10;

      const isCompact = this.width <= 600;
      const topClear = state === 'playing' && isCompact ? 132 : 84;
      const tickRight = this.width - (isCompact ? 14 : 24);

      ctx.save();
      ctx.font = '500 11px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';

      for (let m = minMeters; m <= maxMeters; m += stepMeters) {
        const y = originY - m * WORLD.UNITS_PER_METER * this.worldScale;
        if (y < topClear || y > this.height - 52) continue;

        ctx.strokeStyle = 'rgba(245, 238, 226, 0.24)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tickRight - 12, y);
        ctx.lineTo(tickRight, y);
        ctx.stroke();

        ctx.fillStyle = 'rgba(245, 238, 226, 0.68)';
        ctx.fillText(`${m}m`, tickRight - 18, y);
      }

      if (bestHeightMeters > 0) {
        const bestY = originY - bestHeightMeters * WORLD.UNITS_PER_METER * this.worldScale;
        if (bestY > topClear - 10 && bestY < this.height - 40) {
          ctx.strokeStyle = 'rgba(244, 190, 114, 0.58)';
          ctx.lineWidth = 1.25;
          ctx.setLineDash([6, 6]);
          ctx.beginPath();
          ctx.moveTo(24, bestY);
          ctx.lineTo(this.width - 24, bestY);
          ctx.stroke();
          ctx.setLineDash([]);

          const label = `BEST ${bestHeightMeters.toFixed(1)}m`;
          ctx.font = '600 11px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
          const tw = ctx.measureText(label).width;
          ctx.fillStyle = 'rgba(16, 26, 45, 0.72)';
          ctx.fillRect(22, bestY - 21, tw + 12, 17);
          ctx.fillStyle = PALETTE.amber;
          ctx.textAlign = 'left';
          ctx.fillText(label, 28, bestY - 12);
        }
      }

      ctx.restore();
    }

    _drawGroundPlaza(ctx, baseWidth) {
      const terraceW = 1400;
      if (!this._groundGrad) {
        const grad = ctx.createLinearGradient(0, 0, 0, 260);
        grad.addColorStop(0, '#223352');
        grad.addColorStop(0.28, '#17243D');
        grad.addColorStop(1, '#0E1626');
        this._groundGrad = grad;
      }
      ctx.fillStyle = this._groundGrad;
      ctx.fillRect(-terraceW, 0, terraceW * 2, 340);

      ctx.fillStyle = 'rgba(245, 238, 226, 0.28)';
      ctx.fillRect(-terraceW, 0, terraceW * 2, 2);

      ctx.strokeStyle = 'rgba(169, 198, 217, 0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = -720; x <= 720; x += 90) {
        ctx.moveTo(x, 2);
        ctx.lineTo(x * 1.45, 210);
      }
      ctx.moveTo(-terraceW, 28);
      ctx.lineTo(terraceW, 28);
      ctx.moveTo(-terraceW, 74);
      ctx.lineTo(terraceW, 74);
      ctx.stroke();

      const refGrad = ctx.createLinearGradient(0, 0, 0, 82);
      refGrad.addColorStop(0, 'rgba(244, 190, 114, 0.14)');
      refGrad.addColorStop(1, 'rgba(244, 190, 114, 0)');
      ctx.fillStyle = refGrad;
      ctx.fillRect(-baseWidth * 0.65, 2, baseWidth * 1.3, 80);

      const step1W = baseWidth + 56;
      const step2W = baseWidth + 108;
      ctx.fillStyle = '#2B4063';
      ctx.fillRect(-step2W * 0.5, 0, step2W, 10);
      ctx.fillStyle = '#3B547D';
      ctx.fillRect(-step1W * 0.5, -6, step1W, 8);
      ctx.fillStyle = PALETTE.amber;
      ctx.globalAlpha = 0.68;
      ctx.fillRect(-step1W * 0.5, -6, step1W, 1.5);
      ctx.globalAlpha = 1;

      const lampOffsets = [-step2W * 0.5 - 32, step2W * 0.5 + 32];
      for (const lx of lampOffsets) {
        const cone = ctx.createLinearGradient(lx, 0, lx, -48);
        cone.addColorStop(0, 'rgba(244, 190, 114, 0.24)');
        cone.addColorStop(1, 'rgba(244, 190, 114, 0)');
        ctx.fillStyle = cone;
        ctx.beginPath();
        ctx.moveTo(lx - 4, 0);
        ctx.lineTo(lx - 18, -48);
        ctx.lineTo(lx + 18, -48);
        ctx.lineTo(lx + 4, 0);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = PALETTE.amber;
        ctx.fillRect(lx - 3, -3, 6, 3);
      }
    }

    _drawFoundationShadow(ctx, baseBlock) {
      ctx.fillStyle = 'rgba(10, 16, 28, 0.35)';
      ctx.fillRect(baseBlock.x - 6, baseBlock.y + baseBlock.height - 2, baseBlock.width + 12, 8);
    }

    _drawBlock(ctx, b, isTop, time, isFoundation) {
      const pal = b.palette || getBlockPalette(b.floorIndex ?? 0);
      const squash = b.squash || 0;
      const scaleY = 1 - squash * 0.22;
      const scaleX = 1 + squash * 0.06;

      const cx = b.x + b.width * 0.5;
      const bottomY = b.y + b.height;

      ctx.save();
      ctx.translate(cx, bottomY);
      ctx.scale(scaleX, scaleY);
      ctx.translate(-cx, -bottomY);

      if (!isFoundation) {
        ctx.fillStyle = 'rgba(16, 26, 45, 0.28)';
        ctx.fillRect(b.x + 2, b.y + b.height - 2, b.width - 4, 4);
      }

      const faceGrad = ctx.createLinearGradient(b.x, b.y, b.x + b.width, b.y + b.height);
      faceGrad.addColorStop(0, pal.top);
      faceGrad.addColorStop(0.55, pal.front);
      faceGrad.addColorStop(1, pal.side);
      ctx.fillStyle = faceGrad;
      ctx.fillRect(b.x, b.y, b.width, b.height);

      ctx.fillStyle = 'rgba(245, 238, 226, 0.34)';
      ctx.fillRect(b.x, b.y, b.width, 4);

      ctx.fillStyle = 'rgba(23, 36, 61, 0.28)';
      ctx.fillRect(b.x, b.y + b.height - 3, b.width, 3);

      ctx.fillStyle = 'rgba(16, 26, 45, 0.2)';
      ctx.fillRect(b.x + b.width - 5, b.y, 5, b.height);

      ctx.fillStyle = 'rgba(245, 238, 226, 0.24)';
      ctx.fillRect(b.x, b.y, 2, b.height);

      if (b.width >= 58 && !isFoundation) {
        const margin = 12;
        const innerW = b.width - margin * 2;
        const bayCount = Math.max(2, Math.floor(innerW / 24));
        const baySpacing = innerW / bayCount;
        const winW = Math.min(11, baySpacing * 0.48);
        const winH = b.height * 0.42;
        const winY = b.y + b.height * 0.31;

        ctx.fillStyle = 'rgba(23, 36, 61, 0.22)';
        for (let i = 0; i < bayCount; i++) {
          const wx = b.x + margin + baySpacing * (i + 0.5) - winW * 0.5;
          ctx.fillRect(wx, winY, winW, winH);
          if ((i + (b.floorIndex || 0)) % 3 === 0) {
            ctx.fillStyle = 'rgba(244, 190, 114, 0.38)';
            ctx.fillRect(wx + 1, winY + 1, Math.max(1, winW - 2), Math.max(1, winH * 0.45));
            ctx.fillStyle = 'rgba(23, 36, 61, 0.22)';
          }
        }
      }

      if (b.wasPerfect) {
        ctx.fillStyle = PALETTE.amber;
        ctx.fillRect(b.x, b.y + b.height - 3, b.width, 3);
        if (b.glow > 0.01) {
          ctx.fillStyle = `rgba(245, 238, 226, ${b.glow * 0.65})`;
          ctx.fillRect(b.x, b.y, b.width, b.height);
        }
      }

      if (b.cracked) {
        ctx.strokeStyle = PALETTE.midnight;
        ctx.lineWidth = 2;
        ctx.beginPath();
        const midX = b.x + b.width * 0.52;
        ctx.moveTo(midX - 5, b.y);
        ctx.lineTo(midX + 4, b.y + b.height * 0.45);
        ctx.lineTo(midX - 3, b.y + b.height * 0.72);
        ctx.lineTo(midX + 6, b.y + b.height);
        ctx.stroke();
      }

      ctx.strokeStyle = isTop ? 'rgba(245, 238, 226, 0.44)' : 'rgba(23, 36, 61, 0.34)';
      ctx.lineWidth = 1;
      ctx.strokeRect(b.x + 0.5, b.y + 0.5, b.width - 1, b.height - 1);

      if (isTop && !isFoundation) {
        ctx.fillStyle = `rgba(244, 190, 114, ${0.14 + 0.06 * Math.sin(time * 4)})`;
        ctx.fillRect(b.x, b.y, b.width, 2);
      }

      ctx.restore();
    }

    _drawAlignmentGuides(ctx, topBlock, activeBlock, perfectTolerance, time) {
      ctx.save();
      const topY = activeBlock.y - 16;
      const baseY = topBlock.y;

      const tc = topBlock.x + topBlock.width * 0.5;
      const mc = activeBlock.x + activeBlock.width * 0.5;
      const tol = typeof perfectTolerance === 'number' ? perfectTolerance : 6.5;
      const aligned =
        Math.abs(mc - tc) <= tol && Math.abs(activeBlock.width - topBlock.width) <= tol * 2;

      ctx.strokeStyle = aligned
        ? `rgba(244, 190, 114, ${(0.55 + 0.18 * Math.sin(time * 10)).toFixed(3)})`
        : 'rgba(245, 238, 226, 0.24)';
      ctx.lineWidth = aligned ? 1.25 : 1;
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(topBlock.x, baseY);
      ctx.lineTo(topBlock.x, topY);
      ctx.moveTo(topBlock.x + topBlock.width, baseY);
      ctx.lineTo(topBlock.x + topBlock.width, topY);
      ctx.stroke();
      ctx.setLineDash([]);

      // Subtle center snap tick so exact alignment is readable in Precision mode
      ctx.strokeStyle = aligned ? PALETTE.amber : 'rgba(245, 238, 226, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(tc - tol, baseY - 1.5);
      ctx.lineTo(tc + tol, baseY - 1.5);
      ctx.stroke();

      ctx.fillStyle = aligned ? PALETTE.amber : 'rgba(245, 238, 226, 0.5)';
      ctx.beginPath();
      ctx.moveTo(tc, baseY - 2);
      ctx.lineTo(tc - 4.5, baseY - 8.5);
      ctx.lineTo(tc + 4.5, baseY - 8.5);
      ctx.closePath();
      ctx.fill();

      const oL = Math.max(activeBlock.x, topBlock.x);
      const oR = Math.min(activeBlock.x + activeBlock.width, topBlock.x + topBlock.width);
      if (oR > oL) {
        const grad = ctx.createLinearGradient(0, activeBlock.y + activeBlock.height, 0, baseY);
        grad.addColorStop(0, aligned ? 'rgba(244, 190, 114, 0.26)' : 'rgba(245, 238, 226, 0.06)');
        grad.addColorStop(1, 'rgba(245, 238, 226, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(
          oL,
          activeBlock.y + activeBlock.height,
          oR - oL,
          baseY - (activeBlock.y + activeBlock.height)
        );
      }

      ctx.restore();
    }

    _drawActiveBlock(ctx, block, modeId, time) {
      const cx = block.x + block.width * 0.5;
      const accent = modeId === 'precision' ? PALETTE.sky : PALETTE.amber;

      ctx.save();
      const cableTop = block.y - 1600;
      ctx.strokeStyle = 'rgba(245, 238, 226, 0.32)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx, cableTop);
      ctx.lineTo(cx, block.y - 14);
      ctx.stroke();

      // Subtle architectural rigging yoke & hook housing
      const yokeHalf = Math.min(28, block.width * 0.3);
      ctx.strokeStyle = 'rgba(245, 238, 226, 0.42)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(cx - yokeHalf, block.y);
      ctx.lineTo(cx, block.y - 11);
      ctx.lineTo(cx + yokeHalf, block.y);
      ctx.stroke();

      ctx.fillStyle = PALETTE.midnight;
      ctx.fillRect(cx - 5, block.y - 17, 10, 6);
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.2;
      ctx.strokeRect(cx - 5, block.y - 17, 10, 6);

      ctx.fillStyle = 'rgba(244, 190, 114, 0.14)';
      ctx.fillRect(block.x + 4, block.y + block.height, block.width - 8, 5);

      this._drawBlock(ctx, { ...block, squash: 0, wasPerfect: false }, true, time, false);
      ctx.restore();
    }

    _drawFragment(ctx, f) {
      if (f.alpha <= 0.01) return;
      const cx = f.x + f.width * 0.5;
      const cy = f.y + f.height * 0.5;

      ctx.save();
      ctx.globalAlpha = f.alpha;
      ctx.translate(cx, cy);
      ctx.rotate(f.angle);

      ctx.fillStyle = f.color;
      ctx.fillRect(-f.width * 0.5, -f.height * 0.5, f.width, f.height);

      ctx.fillStyle = 'rgba(245, 238, 226, 0.34)';
      ctx.fillRect(-f.width * 0.5, -f.height * 0.5, f.width, 4);

      ctx.fillStyle = 'rgba(16, 26, 45, 0.24)';
      ctx.fillRect(-f.width * 0.5, f.height * 0.5 - 3, f.width, 3);

      ctx.strokeStyle = 'rgba(23, 36, 61, 0.32)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-f.width * 0.5 + 0.5, -f.height * 0.5 + 0.5, f.width - 1, f.height - 1);
      ctx.restore();
    }

    _drawEffect(ctx, e) {
      if (e.alpha <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = e.alpha;

      const expand = e.progress * (e.isCombo ? 42 : 24);
      ctx.strokeStyle = e.color;
      ctx.lineWidth = Math.max(1, (1 - e.progress) * (e.isCombo ? 4.5 : 3));
      ctx.strokeRect(
        e.x - expand,
        e.y - expand * 0.55,
        e.width + expand * 2,
        e.height + expand * 1.1
      );

      if (e.isPerfect) {
        const h = (1 - e.progress) * 90;
        ctx.fillStyle = PALETTE.amber;
        ctx.fillRect(e.x - 1.5, e.y - h * 0.7, 3, h);
        ctx.fillRect(e.x + e.width - 1.5, e.y - h * 0.7, 3, h);
      }

      ctx.restore();
    }

    _drawParticles(ctx, particles) {
      for (let i = 0; i < particles.capacity; i++) {
        const p = particles.items[i];
        if (!p.active || p.alpha <= 0.01) continue;
        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;
        if (p.shape === 'diamond') {
          const r = p.size;
          ctx.beginPath();
          ctx.moveTo(0, -r);
          ctx.lineTo(r * 0.72, 0);
          ctx.lineTo(0, r);
          ctx.lineTo(-r * 0.72, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillRect(-p.size * 0.5, -p.size * 0.5, p.size, p.size);
        }
        ctx.restore();
      }
    }

    _drawFloatingTexts(ctx, list) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (let i = 0; i < list.length; i++) {
        const ft = list[i];
        if (ft.alpha <= 0.01) continue;
        ctx.globalAlpha = ft.alpha;
        const scale = ft.scale || 1;
        ctx.font = `700 ${Math.round(ft.size * scale)}px "Outfit", system-ui, -apple-system, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(23, 36, 61, 0.88)';
        ctx.lineJoin = 'round';
        ctx.strokeText(ft.text, ft.x, ft.y);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);

        if (ft.subText) {
          ctx.font = '600 12px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace';
          ctx.lineWidth = 3;
          ctx.strokeText(ft.subText, ft.x, ft.y + 18);
          ctx.fillStyle = PALETTE.ivory;
          ctx.fillText(ft.subText, ft.x, ft.y + 18);
        }
      }

      ctx.restore();
    }
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  ns.TowerRenderer = TowerRenderer;
})(typeof globalThis !== 'undefined' ? globalThis : window);
