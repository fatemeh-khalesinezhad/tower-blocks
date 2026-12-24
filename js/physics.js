/**
 * TOWER BLOCKS — Pure Physics & Geometry Engine
 * Handles horizontal block oscillation, exact overlap/trimming math,
 * falling fragment kinematics, structural stability/sway, and pooled particles.
 *
 * Loaded via standard <script defer> so index.html works directly over file://
 * as well as HTTP servers and GitHub Pages.
 */
(function (root) {
  'use strict';

  const WORLD = {
    /** Logical horizontal playfield width in virtual units */
    WIDTH: 520,
    /** Height of each architectural block */
    BLOCK_HEIGHT: 32,
    /** Default starting foundation width */
    BASE_WIDTH: 224,
    /** Minimum playable sliver width before auto-fail on cut */
    MIN_WIDTH: 10,
    /** Vertical pixel height represented as 1.0 architectural meter */
    UNITS_PER_METER: 10,
    /** Gravity applied to trimmed falling fragments */
    GRAVITY: 1560,
    /** Vertical camera follow damping speed */
    CAMERA_DAMP: 7.5,
    /** Horizontal travel margin past playfield edges */
    SPAWN_MARGIN: 44,
    /** Maximum dt allowed per frame to prevent tunneling on tab switches */
    MAX_DT: 0.05,
  };

  const MODE_ORDER = ['classic', 'time', 'precision', 'endless'];

  const MODE_CONFIG = {
    classic: {
      id: 'classic',
      name: 'Classic',
      shortDesc: 'Tallest tower wins',
      rulesSummary: 'Standard speed curve, balanced stability, miss or collapse ends the run.',
      baseWidth: 224,
      perfectTolerance: 6.5,
      baseSpeed: 185,
      speedPerFloor: 7.2,
      maxSpeed: 500,
      timeLimit: null,
      maxCracks: null,
      stabilitySensitivity: 1.0,
      recoveryCombo: 5,
      recoveryAmount: 6,
    },
    time: {
      id: 'time',
      name: 'Time Challenge',
      shortDesc: '60s sprint · +2s perfect',
      rulesSummary: 'Stack high before time expires. Perfect drops add +2s; misses cost 5s.',
      baseWidth: 230,
      perfectTolerance: 7.5,
      baseSpeed: 215,
      speedPerFloor: 8.5,
      maxSpeed: 520,
      timeLimit: 60,
      maxCracks: null,
      stabilitySensitivity: 0.72,
      recoveryCombo: 3,
      recoveryAmount: 10,
    },
    precision: {
      id: 'precision',
      name: 'Precision',
      shortDesc: '±3px · 3 cracks',
      rulesSummary: '±3px perfect window. Drops under 50% overlap crack structural integrity.',
      baseWidth: 208,
      perfectTolerance: 3.0,
      baseSpeed: 165,
      speedPerFloor: 6.8,
      maxSpeed: 460,
      timeLimit: null,
      maxCracks: 3,
      stabilitySensitivity: 1.35,
      recoveryCombo: 4,
      recoveryAmount: 4,
    },
    endless: {
      id: 'endless',
      name: 'Endless',
      shortDesc: 'Rhythmic climb · Recovery',
      rulesSummary: 'Capped glide speed and generous recovery on 5× perfect streaks until a miss.',
      baseWidth: 232,
      perfectTolerance: 7.0,
      baseSpeed: 175,
      speedPerFloor: 4.5,
      maxSpeed: 390,
      timeLimit: null,
      maxCracks: null,
      stabilitySensitivity: 0.85,
      recoveryCombo: 5,
      recoveryAmount: 14,
    },
  };

  function clampDt(dt) {
    return Math.min(Math.max(Number(dt) || 0, 0), WORLD.MAX_DT);
  }

  function getModeConfig(modeId) {
    return MODE_CONFIG[modeId] || MODE_CONFIG.classic;
  }

  /**
   * Computes horizontal travel speed for the active moving block based on floor index and mode.
   */
  function getBlockSpeed(floorIndex, modeId) {
    const cfg = getModeConfig(modeId);
    const safeFloor = Math.max(0, Number(floorIndex) || 0);
    return Math.min(cfg.maxSpeed, cfg.baseSpeed + safeFloor * cfg.speedPerFloor);
  }

  /**
   * Advances the active block horizontally within bounded travel limits using delta time.
   */
  function updateMovingBlock(block, dt, minX, maxX) {
    const safeDt = clampDt(dt);
    let nextX = block.x + block.dir * block.speed * safeDt;
    let nextDir = block.dir;

    const limitRight = Math.max(minX, maxX - block.width);
    if (nextX >= limitRight) {
      nextX = limitRight;
      nextDir = -1;
    } else if (nextX <= minX) {
      nextX = minX;
      nextDir = 1;
    }

    return {
      ...block,
      x: nextX,
      dir: nextDir,
    };
  }

  /**
   * Exact horizontal overlap & trimming computation between moving block and top placed block.
   */
  function computeOverlap(movingBlock, prevBlock, perfectTolerance = 6.5) {
    const mLeft = movingBlock.x;
    const mRight = movingBlock.x + movingBlock.width;
    const pLeft = prevBlock.x;
    const pRight = prevBlock.x + prevBlock.width;

    const movingCenter = mLeft + movingBlock.width * 0.5;
    const prevCenter = pLeft + prevBlock.width * 0.5;
    const offset = movingCenter - prevCenter;
    const absOffset = Math.abs(offset);

    if (
      absOffset <= perfectTolerance &&
      Math.abs(movingBlock.width - prevBlock.width) <= perfectTolerance * 2
    ) {
      return {
        result: 'perfect',
        placed: { x: pLeft, width: prevBlock.width },
        fragment: null,
        overlapRatio: 1,
        offset: 0,
        absOffset,
      };
    }

    const overlapLeft = Math.max(mLeft, pLeft);
    const overlapRight = Math.min(mRight, pRight);
    const overlapWidth = overlapRight - overlapLeft;

    if (overlapWidth <= 0 || overlapWidth < WORLD.MIN_WIDTH) {
      return {
        result: 'miss',
        placed: null,
        fragment: {
          x: mLeft,
          width: movingBlock.width,
          side: offset >= 0 ? 'right' : 'left',
        },
        overlapRatio: 0,
        offset,
        absOffset,
      };
    }

    const trimmedWidth = Math.min(prevBlock.width, overlapWidth);
    const overlapRatio = Math.max(0, Math.min(1, trimmedWidth / movingBlock.width));

    let fragment = null;
    if (mLeft < pLeft - 0.5) {
      fragment = {
        x: mLeft,
        width: pLeft - mLeft,
        side: 'left',
      };
    } else if (mRight > pRight + 0.5) {
      fragment = {
        x: pRight,
        width: mRight - pRight,
        side: 'right',
      };
    }

    return {
      result: 'partial',
      placed: {
        x: overlapLeft,
        width: trimmedWidth,
      },
      fragment,
      overlapRatio,
      offset,
      absOffset,
    };
  }

  /**
   * Updates structural stability score & sway oscillator impulse after a placement.
   */
  function computeStabilityStep(state, overlapResult, modeId, floorCount) {
    const cfg = getModeConfig(modeId);
    const sensitivity = cfg.stabilitySensitivity;
    let instability = Number(state.instability) || 0;
    let leanBias = Number(state.leanBias) || 0;
    let swayVelocity = Number(state.swayVelocity) || 0;

    if (overlapResult.result === 'perfect') {
      instability = Math.max(0, instability - 0.14);
      leanBias *= 0.62;
      swayVelocity *= 0.5;
    } else if (overlapResult.result === 'partial') {
      const missFraction = 1 - overlapResult.overlapRatio;
      const widthPenalty = overlapResult.placed && overlapResult.placed.width < 46 ? 0.08 : 0;
      const heightFactor = 1 + Math.min(floorCount, 40) * 0.012;
      const delta = (missFraction * 0.44 + widthPenalty) * sensitivity * heightFactor;

      instability = Math.min(1.05, instability + delta);
      const sign = overlapResult.offset >= 0 ? 1 : -1;
      leanBias = Math.max(-1, Math.min(1, leanBias + sign * missFraction * 0.52 * sensitivity));
      swayVelocity += sign * (0.28 + missFraction * 0.85) * sensitivity;
    } else {
      instability = 1.0;
    }

    const collapsed = floorCount >= 2 && instability >= 1.0;

    let status = 'stable';
    if (instability >= 0.72) {
      status = 'critical';
    } else if (instability >= 0.36) {
      status = 'sway';
    }

    return {
      instability,
      leanBias,
      swayVelocity,
      collapsed,
      status,
    };
  }

  /**
   * Steps the damped harmonic sway oscillator for smooth architectural breathing/tilt.
   */
  function stepSwayOscillator(state, dt) {
    const safeDt = clampDt(dt);
    const stiffness = 14.5;
    const damping = 3.2;
    const target = state.leanBias * state.instability * 0.042;
    const accel = (target - state.swayAngle) * stiffness - state.swayVelocity * damping;
    const nextVel = state.swayVelocity + accel * safeDt;
    const nextAngle = state.swayAngle + nextVel * safeDt;

    return {
      swayAngle: nextAngle,
      swayVelocity: nextVel,
    };
  }

  /**
   * Creates a falling trimmed fragment body.
   */
  function createFragment(spec, y, height, palette) {
    const sideSign = spec.side === 'left' ? -1 : 1;
    return {
      x: spec.x,
      y,
      width: spec.width,
      height,
      vx: sideSign * (55 + Math.random() * 60),
      vy: -65 - Math.random() * 45,
      angle: 0,
      angularVel: sideSign * (1.8 + Math.random() * 2.2),
      color: palette.front,
      topColor: palette.top,
      sideColor: palette.side,
      alpha: 1,
      life: 0,
      maxLife: 2.2,
    };
  }

  /**
   * Advances a falling fragment with gravity and rotational inertia.
   * Fades softly once it passes below the ground terrace plane (y >= 0).
   */
  function stepFragment(frag, dt) {
    const safeDt = clampDt(dt);
    frag.life += safeDt;
    frag.vy += WORLD.GRAVITY * safeDt;
    frag.x += frag.vx * safeDt;
    frag.y += frag.vy * safeDt;
    frag.angle += frag.angularVel * safeDt;

    const lifeAlpha = Math.max(0, 1 - Math.max(0, frag.life - 1.2) / 1.0);
    const groundFade = frag.y > 0 ? Math.max(0, 1 - frag.y / 64) : 1;
    frag.alpha = Math.min(lifeAlpha, groundFade);
    return frag.life < frag.maxLife && frag.alpha > 0.01;
  }

  /**
   * Fixed-capacity ring-buffer particle pool (zero GC inside requestAnimationFrame).
   */
  class ParticlePool {
    constructor(capacity = 140) {
      this.capacity = capacity;
      this.cursor = 0;
      this.items = new Array(capacity);
      for (let i = 0; i < capacity; i++) {
        this.items[i] = {
          active: false,
          x: 0,
          y: 0,
          vx: 0,
          vy: 0,
          size: 3,
          color: '#F4BE72',
          alpha: 0,
          life: 0,
          maxLife: 0.6,
          gravity: 220,
          shape: 'square',
          rotation: 0,
          rotSpeed: 0,
        };
      }
    }

    clear() {
      for (let i = 0; i < this.capacity; i++) {
        this.items[i].active = false;
      }
    }

    spawnBurst(x, y, count, options = {}) {
      const {
        spreadX = 160,
        minVy = -190,
        maxVy = -40,
        sizeMin = 2.5,
        sizeMax = 6.0,
        colors = ['#F4BE72', '#F5EEE2'],
        gravity = 320,
        maxLifeMin = 0.35,
        maxLifeMax = 0.78,
        shape = 'square',
      } = options;

      for (let i = 0; i < count; i++) {
        const p = this.items[this.cursor];
        this.cursor = (this.cursor + 1) % this.capacity;
        p.active = true;
        p.x = x + (Math.random() - 0.5) * 14;
        p.y = y + (Math.random() - 0.5) * 4;
        p.vx = (Math.random() - 0.5) * spreadX * 2;
        p.vy = minVy + Math.random() * (maxVy - minVy);
        p.size = sizeMin + Math.random() * (sizeMax - sizeMin);
        p.color = colors[i % colors.length];
        p.alpha = 1;
        p.life = 0;
        p.maxLife = maxLifeMin + Math.random() * (maxLifeMax - maxLifeMin);
        p.gravity = gravity;
        p.shape = shape;
        p.rotation = Math.random() * Math.PI * 2;
        p.rotSpeed = (Math.random() - 0.5) * 8;
      }
    }

    update(dt) {
      const safeDt = clampDt(dt);
      for (let i = 0; i < this.capacity; i++) {
        const p = this.items[i];
        if (!p.active) continue;
        p.life += safeDt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        p.vy += p.gravity * safeDt;
        p.x += p.vx * safeDt;
        p.y += p.vy * safeDt;
        p.rotation += p.rotSpeed * safeDt;
        p.alpha = 1 - p.life / p.maxLife;
      }
    }
  }

  /**
   * Harmonious architectural block surface colors cycling through the brand palette.
   */
  const ARCH_PALETTE = [
    { front: '#2B4063', top: '#435F8A', side: '#1D2C47', trim: '#A9C6D9' },
    { front: '#D47654', top: '#F08A65', side: '#B15D3F', trim: '#F5EEE2' },
    { front: '#7A9CB5', top: '#A9C6D9', side: '#597890', trim: '#F5EEE2' },
    { front: '#D8A252', top: '#F4BE72', side: '#B5843A', trim: '#17243D' },
    { front: '#3D5678', top: '#58759C', side: '#293B54', trim: '#F4BE72' },
    { front: '#E2D8C8', top: '#F5EEE2', side: '#C5B9A6', trim: '#17243D' },
    { front: '#DF7F5D', top: '#F5A384', side: '#B86346', trim: '#F5EEE2' },
    { front: '#61829B', top: '#8CB0C9', side: '#446177', trim: '#F4BE72' },
  ];

  function getBlockPalette(floorIndex) {
    if (floorIndex < 0) {
      return {
        front: '#233452',
        top: '#3B547D',
        side: '#17243D',
        trim: '#F4BE72',
      };
    }
    return ARCH_PALETTE[floorIndex % ARCH_PALETTE.length];
  }

  const ns = (root.TowerBlocks = root.TowerBlocks || {});
  Object.assign(ns, {
    WORLD,
    MODE_ORDER,
    MODE_CONFIG,
    clampDt,
    getModeConfig,
    getBlockSpeed,
    updateMovingBlock,
    computeOverlap,
    computeStabilityStep,
    stepSwayOscillator,
    createFragment,
    stepFragment,
    ParticlePool,
    getBlockPalette,
  });
})(typeof globalThis !== 'undefined' ? globalThis : window);
