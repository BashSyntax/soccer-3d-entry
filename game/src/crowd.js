import * as THREE from 'three';
import { PITCH } from './config.js';
import { createSeededRng } from './random.js';

// ---------------------------------------------------------------------------------------------
// Behaviors & quality presets
// ---------------------------------------------------------------------------------------------
export const BEHAVIOR = {
  SIT: 0,
  STAND: 1,
  CLAP: 2,
  CHEER: 3,
  FLAG: 4,
  HANDS_UP: 5,
  CELEBRATE: 6,
  TENSE: 7,
  DEJECTED: 8,
};
export const BEHAVIOR_NAMES = Object.keys(BEHAVIOR).map((k) => k.toLowerCase());

// density = fraction of the maximum seat layout that is populated.
// stride* = update every Nth frame for fans in that LOD tier (animation LOD).
export const CROWD_QUALITY = {
  low: {
    id: 'low', label: 'LOW', density: 0.3, flags: 6, flashes: 0, arms: false,
    lodNear: 34, lodFar: 62, strideNear: 1, strideMid: 3, strideFar: 6, ledHz: 3, screenHz: 2, lightShow: false,
  },
  medium: {
    id: 'medium', label: 'MEDIUM', density: 0.55, flags: 24, flashes: 24, arms: true,
    lodNear: 42, lodFar: 78, strideNear: 1, strideMid: 2, strideFar: 4, ledHz: 6, screenHz: 4, lightShow: true,
  },
  high: {
    id: 'high', label: 'HIGH', density: 0.8, flags: 48, flashes: 48, arms: true,
    lodNear: 50, lodFar: 95, strideNear: 1, strideMid: 2, strideFar: 3, ledHz: 10, screenHz: 6, lightShow: true,
  },
  ultra: {
    id: 'ultra', label: 'ULTRA', density: 1.0, flags: 80, flashes: 80, arms: true,
    lodNear: 60, lodFar: 110, strideNear: 1, strideMid: 1, strideFar: 2, ledHz: 15, screenHz: 10, lightShow: true,
  },
};

const MAX_FLAGS = 80;
const MAX_FLASHES = 80;
const HOME = 0;
const AWAY = 1;
const NEUTRAL = 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// ---------------------------------------------------------------------------------------------
// Seat layout (pure data; no THREE objects, fully deterministic)
// ---------------------------------------------------------------------------------------------
export function buildCrowdLayout(rng = createSeededRng(20261208)) {
  const slots = [];
  const tiers = 5;

  const push = (x, y, z, fx, fz, stand) => {
    // Home end west, away end east, north is a gradient with a neutral centre
    let side;
    const r = rng.next();
    if (stand === 'w') side = r < 0.72 ? HOME : (r < 0.88 ? NEUTRAL : AWAY);
    else if (stand === 'e') side = r < 0.72 ? AWAY : (r < 0.88 ? NEUTRAL : HOME);
    else if (x < -12) side = r < 0.6 ? HOME : (r < 0.85 ? NEUTRAL : AWAY);
    else if (x > 12) side = r < 0.6 ? AWAY : (r < 0.85 ? NEUTRAL : HOME);
    else side = r < 0.3 ? HOME : (r < 0.6 ? AWAY : NEUTRAL);
    slots.push({
      x, y, z, fx, fz, stand, side,
      phase: rng.range(0, Math.PI * 2),
      tb: rng.next(), // behavior roll
      ts: rng.next(), // stand-up roll
      tf: rng.next() < 0.14, // flag carrier
      tc: rng.next(), // colour variation
      rank: rng.next(), // density thinning rank
    });
  };

  // North stand: two staggered sub-rows per tier
  for (let t = 0; t < tiers; t++) {
    const zBase = -PITCH.halfWidth - 6.8 - t * 1.85;
    const yBase = 1.9 + t * 1.25;
    for (let row = 0; row < 2; row++) {
      const startX = -PITCH.halfLength - 4 + (row ? 0.72 : 0);
      for (let x = startX; x <= PITCH.halfLength + 4; x += 1.45) {
        if (rng.next() < 0.08) continue;
        push(x + rng.range(-0.18, 0.18), yBase + row * 0.55, zBase - row * 0.9 + rng.range(-0.15, 0.15), 0, 1, 'n');
      }
    }
  }

  // West & East stands
  for (const side of [-1, 1]) {
    for (let t = 0; t < tiers; t++) {
      const xBase = side * (PITCH.halfLength + 7.6 + t * 1.85);
      const yBase = 1.9 + t * 1.25;
      for (let row = 0; row < 2; row++) {
        const startZ = -PITCH.halfWidth - 3 + (row ? 0.82 : 0);
        for (let z = startZ; z <= PITCH.halfWidth + 3; z += 1.65) {
          if (rng.next() < 0.12) continue;
          push(
            xBase + side * row * 0.9 + rng.range(-0.15, 0.15),
            yBase + row * 0.55,
            z + rng.range(-0.18, 0.18),
            -side, 0, side < 0 ? 'w' : 'e',
          );
        }
      }
    }
  }

  // Sorting by rank lets density = "first K slots" with zero per-frame filtering.
  slots.sort((a, b) => a.rank - b.rank);
  return slots;
}

// ---------------------------------------------------------------------------------------------
// Behavior selection (pure)
// ---------------------------------------------------------------------------------------------
export function pickBehavior(mood, tb, isFlagCarrier) {
  const I = mood.intensity;
  if (mood.joy < -0.35 && I > 0.22) {
    return tb < 0.78 ? BEHAVIOR.DEJECTED : (tb < 0.92 ? BEHAVIOR.SIT : BEHAVIOR.TENSE);
  }
  if (I > 0.78) {
    if (isFlagCarrier) return BEHAVIOR.FLAG;
    if (tb < 0.32) return BEHAVIOR.CELEBRATE;
    if (tb < 0.56) return BEHAVIOR.CHEER;
    if (tb < 0.78) return BEHAVIOR.HANDS_UP;
    return BEHAVIOR.CLAP;
  }
  if (mood.tension > 0.5 && tb < 0.62) return BEHAVIOR.TENSE;
  if (I > 0.55) {
    if (isFlagCarrier && mood.joy > 0.05) return BEHAVIOR.FLAG;
    if (tb < 0.25) return BEHAVIOR.CHEER;
    if (tb < 0.5) return BEHAVIOR.HANDS_UP;
    if (tb < 0.85) return BEHAVIOR.CLAP;
    return BEHAVIOR.STAND;
  }
  if (I > 0.3) {
    if (tb < 0.35) return BEHAVIOR.CLAP;
    if (tb < 0.7) return BEHAVIOR.STAND;
    return BEHAVIOR.SIT;
  }
  return tb < 0.14 ? BEHAVIOR.CLAP : (tb < 0.22 ? BEHAVIOR.STAND : BEHAVIOR.SIT);
}

// ---------------------------------------------------------------------------------------------
// Matrix writer: builds an orthonormal frame leaning toward the pitch (lean) and sideways (sway)
// and writes straight into an InstancedMesh matrix array (no Object3D / no allocations).
// ---------------------------------------------------------------------------------------------
export function writeFanMatrix(arr, index, px, py, pz, fx, fz, lean, sway, sx, sy, sz) {
  // right = up x forward = (fz, 0, -fx)
  const rxv = fz;
  const rzv = -fx;
  let ux = lean * fx + sway * rxv;
  let uz = lean * fz + sway * rzv;
  const ul = Math.sqrt(ux * ux + 1 + uz * uz);
  ux /= ul;
  const uy = 1 / ul;
  uz /= ul;
  // X = right - up * (right . up), normalised
  const d = rxv * ux + rzv * uz;
  let xx = rxv - ux * d;
  let xy = -uy * d;
  let xz = rzv - uz * d;
  const xl = Math.sqrt(xx * xx + xy * xy + xz * xz) || 1;
  xx /= xl;
  xy /= xl;
  xz /= xl;
  // Z = X x Y
  const zx = xy * uz - xz * uy;
  const zy = xz * ux - xx * uz;
  const zz = xx * uy - xy * ux;

  const o = index * 16;
  arr[o] = xx * sx;
  arr[o + 1] = xy * sx;
  arr[o + 2] = xz * sx;
  arr[o + 3] = 0;
  arr[o + 4] = ux * sy;
  arr[o + 5] = uy * sy;
  arr[o + 6] = uz * sy;
  arr[o + 7] = 0;
  arr[o + 8] = zx * sz;
  arr[o + 9] = zy * sz;
  arr[o + 10] = zz * sz;
  arr[o + 11] = 0;
  arr[o + 12] = px;
  arr[o + 13] = py;
  arr[o + 14] = pz;
  arr[o + 15] = 1;
}

function writeHidden(arr, index) {
  const o = index * 16;
  arr.fill(0, o, o + 16);
  arr[o + 15] = 1;
}

function mergeSimpleGeometries(geometries) {
  let total = 0;
  const prepared = geometries.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g;
    total += ni.attributes.position.count;
    return ni;
  });
  const pos = new Float32Array(total * 3);
  const nor = new Float32Array(total * 3);
  let offset = 0;
  for (const g of prepared) {
    pos.set(g.attributes.position.array, offset * 3);
    nor.set(g.attributes.normal.array, offset * 3);
    offset += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  return out;
}

// ---------------------------------------------------------------------------------------------
// Crowd system
// ---------------------------------------------------------------------------------------------
export function createCrowdSystem(scene, options = {}) {
  const rng = options.rng ?? createSeededRng(20261208);
  const layout = buildCrowdLayout(rng);
  const total = layout.length;

  // Per-fan typed state (no per-fan objects touched in the hot loop)
  const posX = new Float32Array(total);
  const posY = new Float32Array(total);
  const posZ = new Float32Array(total);
  const fwdX = new Float32Array(total);
  const fwdZ = new Float32Array(total);
  const phase = new Float32Array(total);
  const tBeh = new Float32Array(total);
  const tStand = new Float32Array(total);
  const tColor = new Float32Array(total);
  const sideArr = new Uint8Array(total);
  const flagCarrier = new Uint8Array(total);
  const behavior = new Uint8Array(total);
  const pose = new Float32Array(total); // 0 sit .. 1 stand
  const raise = new Float32Array(total); // arm raise 0..1
  const spread = new Float32Array(total);
  const tier = new Uint8Array(total); // 0 near, 1 mid, 2 far
  const lastMesh = new Int8Array(total).fill(-1); // 0 near body mesh, 1 far body mesh

  const flagFans = [];
  layout.forEach((s, i) => {
    posX[i] = s.x;
    posY[i] = s.y;
    posZ[i] = s.z;
    fwdX[i] = s.fx;
    fwdZ[i] = s.fz;
    phase[i] = s.phase;
    tBeh[i] = s.tb;
    tStand[i] = s.ts;
    tColor[i] = s.tc;
    sideArr[i] = s.side;
    flagCarrier[i] = s.tf ? 1 : 0;
    pose[i] = 0.2;
    if (s.tf && flagFans.length < MAX_FLAGS) flagFans.push(i);
  });

  // Geometry: two body LODs, arms pair, flag cloth, flash sprite
  const bodyNearGeo = new THREE.CapsuleGeometry(0.28, 0.56, 4, 6);
  const bodyFarGeo = new THREE.CapsuleGeometry(0.3, 0.5, 1, 4);
  const armCylA = new THREE.CylinderGeometry(0.05, 0.045, 0.62, 5, 1).translate(0, 0.31, 0).rotateZ(-0.3).translate(0.2, 0, 0);
  const armCylB = new THREE.CylinderGeometry(0.05, 0.045, 0.62, 5, 1).translate(0, 0.31, 0).rotateZ(0.3).translate(-0.2, 0, 0);
  const armsGeo = mergeSimpleGeometries([armCylA, armCylB]);
  const flagGeo = new THREE.PlaneGeometry(0.95, 0.58).translate(0.475, 0, 0);
  const flashGeo = new THREE.IcosahedronGeometry(0.22, 0);

  const bodyMat = new THREE.MeshStandardMaterial({ roughness: 0.72, metalness: 0.05 });
  const armMat = new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.02 });
  const flagMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#ffffff', transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const bodyNear = new THREE.InstancedMesh(bodyNearGeo, bodyMat, total);
  const bodyFar = new THREE.InstancedMesh(bodyFarGeo, bodyMat, total);
  const arms = new THREE.InstancedMesh(armsGeo, armMat, total);
  const flags = new THREE.InstancedMesh(flagGeo, flagMat, MAX_FLAGS);
  const flashes = new THREE.InstancedMesh(flashGeo, flashMat, MAX_FLASHES);
  for (const m of [bodyNear, bodyFar, arms, flags, flashes]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
  }
  bodyNear.name = 'crowd-body-near';
  bodyFar.name = 'crowd-body-far';
  arms.name = 'crowd-arms';
  flags.name = 'crowd-flags';
  flashes.name = 'crowd-flashes';

  const nearArr = bodyNear.instanceMatrix.array;
  const farArr = bodyFar.instanceMatrix.array;
  const armArr = arms.instanceMatrix.array;
  const flagArr = flags.instanceMatrix.array;
  const flashArr = flashes.instanceMatrix.array;
  for (let i = 0; i < total; i++) {
    writeHidden(nearArr, i);
    writeHidden(farArr, i);
    writeHidden(armArr, i);
  }
  for (let i = 0; i < MAX_FLAGS; i++) writeHidden(flagArr, i);
  for (let i = 0; i < MAX_FLASHES; i++) writeHidden(flashArr, i);

  // Colours
  const teamColors = {
    home: new THREE.Color('#ffca3a'),
    away: new THREE.Color('#29d3f2'),
  };
  const neutralPalette = ['#eef5fc', '#e05263', '#34c97b', '#9aa7b8', '#f09d18', '#1a90c4'].map((c) => new THREE.Color(c));
  const skinPalette = ['#f0c8ab', '#d89b72', '#c88b62', '#8d5534', '#6b3e26', '#e8b896'].map((c) => new THREE.Color(c));
  const tmpColor = new THREE.Color();

  function recolor() {
    for (let i = 0; i < total; i++) {
      const s = sideArr[i];
      if (s === NEUTRAL) {
        tmpColor.copy(neutralPalette[Math.floor(tColor[i] * neutralPalette.length) % neutralPalette.length]);
      } else {
        tmpColor.copy(s === HOME ? teamColors.home : teamColors.away);
        const v = 0.78 + tColor[i] * 0.4;
        tmpColor.multiplyScalar(v);
      }
      bodyNear.setColorAt(i, tmpColor);
      bodyFar.setColorAt(i, tmpColor);
      arms.setColorAt(i, skinPalette[Math.floor(tBeh[i] * 997) % skinPalette.length]);
    }
    for (let k = 0; k < MAX_FLAGS; k++) {
      const fan = flagFans[k];
      const side = fan === undefined ? HOME : sideArr[fan];
      tmpColor.copy(side === AWAY ? teamColors.away : teamColors.home);
      flags.setColorAt(k, tmpColor);
    }
    for (const m of [bodyNear, bodyFar, arms, flags]) {
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  let teamKey = '';
  function setTeams(homeHex, awayHex) {
    const key = `${homeHex}|${awayHex}`;
    if (key === teamKey) return false;
    teamKey = key;
    teamColors.home.set(homeHex);
    teamColors.away.set(awayHex);
    recolor();
    return true;
  }
  recolor();

  // ---- Settings -----------------------------------------------------------------------------
  const settings = {
    quality: 'high',
    density: CROWD_QUALITY.high.density,
    flags: CROWD_QUALITY.high.flags,
    flashes: CROWD_QUALITY.high.flashes,
    arms: CROWD_QUALITY.high.arms,
    lodNear: CROWD_QUALITY.high.lodNear,
    lodFar: CROWD_QUALITY.high.lodFar,
    strideNear: CROWD_QUALITY.high.strideNear,
    strideMid: CROWD_QUALITY.high.strideMid,
    strideFar: CROWD_QUALITY.high.strideFar,
  };
  let activeCount = total;

  function applyActiveCounts() {
    activeCount = clamp(Math.floor(total * settings.density), 0, total);
    bodyNear.count = activeCount;
    bodyFar.count = activeCount;
    arms.count = settings.arms ? activeCount : 0;
    flags.count = Math.min(MAX_FLAGS, settings.flags, flagFans.length);
    flashes.count = Math.min(MAX_FLASHES, settings.flashes);
    // Hide fans that just dropped out of the active range
    for (let i = activeCount; i < total; i++) {
      if (lastMesh[i] !== -1) {
        writeHidden(nearArr, i);
        writeHidden(farArr, i);
        writeHidden(armArr, i);
        lastMesh[i] = -1;
      }
    }
    if (!settings.arms) {
      for (let i = 0; i < total; i++) writeHidden(armArr, i);
    }
    lastMesh.fill(-1, 0, activeCount);
    forceFull = true;
  }
  let forceFull = true;

  function setQuality(id) {
    const q = CROWD_QUALITY[id];
    if (!q) return false;
    settings.quality = id;
    settings.density = q.density;
    settings.flags = q.flags;
    settings.flashes = q.flashes;
    settings.arms = q.arms;
    settings.lodNear = q.lodNear;
    settings.lodFar = q.lodFar;
    settings.strideNear = q.strideNear;
    settings.strideMid = q.strideMid;
    settings.strideFar = q.strideFar;
    applyActiveCounts();
    return true;
  }

  function setDensity(fraction) {
    settings.density = clamp(Number(fraction) || 0, 0.05, 1);
    applyActiveCounts();
    return settings.density;
  }

  // ---- Mood model ---------------------------------------------------------------------------
  const sides = [
    { boost: 0, hold: 0, joy: 0, joyHold: 0, intensity: 0.2, tensionLift: 0 },
    { boost: 0, hold: 0, joy: 0, joyHold: 0, intensity: 0.2, tensionLift: 0 },
  ];
  const moods = [
    { intensity: 0.2, joy: 0, tension: 0 },
    { intensity: 0.2, joy: 0, tension: 0 },
    { intensity: 0.2, joy: 0, tension: 0 },
  ];
  let baseIntensity = 0.22;
  let baseTarget = 0.22;
  let tension = 0;
  let globalIntensity = 0.22;
  let lastAttackSwellAt = -99;
  const attackListeners = new Set();
  let timeNow = 0;

  function impulse(sideIdx, boost, joy, holdSec = 1.2, joyHoldSec = 4) {
    const s = sides[sideIdx];
    s.boost = Math.max(s.boost, boost);
    s.hold = Math.max(s.hold, holdSec);
    if (Math.abs(joy) >= Math.abs(s.joy) || s.joyHold <= 0) {
      s.joy = joy;
      s.joyHold = Math.max(s.joyHold, joyHoldSec);
    }
  }

  const sideIndex = (team) => (team === 'home' ? HOME : (team === 'away' ? AWAY : -1));
  const otherSide = (idx) => (idx === HOME ? AWAY : HOME);

  // Public reaction entry point used by the event director (and debug tools)
  function react(type, payload = {}) {
    const team = payload.team ?? null;
    const a = sideIndex(team);
    const o = a >= 0 ? otherSide(a) : -1;
    switch (type) {
      case 'goal':
        if (a >= 0) {
          impulse(a, 1.0, 1.0, 3.4, 7);
          impulse(o, 0.55, -0.85, 2.0, 7);
        } else {
          impulse(HOME, 0.9, 0.5, 2.5, 5);
          impulse(AWAY, 0.9, 0.5, 2.5, 5);
        }
        break;
      case 'match_winner':
        if (a >= 0) {
          impulse(a, 1.0, 1.0, 6, 11);
          impulse(o, 0.7, -1.0, 4, 11);
        }
        break;
      case 'near_miss':
        // attacking side: gasp then hope, defending side: relief
        if (a >= 0) {
          impulse(a, 0.62, 0.15, 0.9, 2);
          impulse(o, 0.5, 0.35, 0.9, 2);
        } else {
          impulse(HOME, 0.55, 0.1, 0.8, 2);
          impulse(AWAY, 0.55, 0.1, 0.8, 2);
        }
        break;
      case 'save':
        if (a >= 0) {
          impulse(a, 0.42, 0.35, 0.8, 2);
        }
        break;
      case 'spectacular_save':
        // team = goalkeeper's team
        if (a >= 0) {
          impulse(a, 0.88, 0.8, 1.6, 4);
          impulse(o, 0.55, -0.2, 1.0, 2);
        }
        break;
      case 'penalty':
        // team = team awarded the penalty
        if (a >= 0) {
          impulse(a, 0.82, 0.45, 3.0, 5);
          impulse(o, 0.7, -0.45, 3.0, 5);
        }
        break;
      case 'red_card':
        // team = offending team
        if (a >= 0) {
          impulse(a, 0.55, -0.6, 2.0, 5);
          impulse(o, 0.8, 0.5, 2.0, 5);
        }
        break;
      case 'foul':
        if (a >= 0) {
          impulse(o, 0.38, -0.1, 0.8, 1.5);
        }
        break;
      case 'fulltime': {
        const outcome = payload.outcome ?? 'draw';
        if (outcome === 'home' || outcome === 'away') {
          const w = sideIndex(outcome);
          impulse(w, 1.0, 1.0, 9, 14);
          impulse(otherSide(w), 0.6, -0.9, 6, 14);
        } else {
          impulse(HOME, 0.55, 0.0, 3, 6);
          impulse(AWAY, 0.55, 0.0, 3, 6);
        }
        break;
      }
      case 'prematch':
        impulse(HOME, 0.75, 0.6, 5, 6);
        impulse(AWAY, 0.7, 0.4, 5, 6);
        break;
      case 'kickoff':
        impulse(HOME, 0.55, 0.3, 1.5, 3);
        impulse(AWAY, 0.55, 0.3, 1.5, 3);
        break;
      case 'halftime':
        impulse(HOME, 0.4, 0.1, 1.5, 3);
        impulse(AWAY, 0.4, 0.1, 1.5, 3);
        break;
      case 'excite': {
        const lvl = clamp(payload.level ?? 0.5, 0, 1);
        impulse(HOME, lvl, 0.2, 1.5, 3);
        impulse(AWAY, lvl, 0.2, 1.5, 3);
        break;
      }
      default:
        return false;
    }
    return true;
  }

  function updateMood(dt, ctx) {
    // Phase-based ambient base intensity
    switch (ctx?.phase) {
      case 'TITLE': baseTarget = 0.12; break;
      case 'PREMATCH_INTRO': baseTarget = 0.5; break;
      case 'KICKOFF': baseTarget = 0.34; break;
      case 'PLAYING': baseTarget = 0.22; break;
      case 'GOAL_CELEBRATION':
      case 'GOAL_REPLAY': baseTarget = 0.3; break;
      case 'HALFTIME': baseTarget = 0.26; break;
      case 'POSTMATCH_CINEMATIC':
      case 'FULLTIME': baseTarget = 0.34; break;
      default: baseTarget = 0.22;
    }
    baseIntensity += (baseTarget - baseIntensity) * Math.min(1, dt * 1.2);

    // Dangerous-attack tension from ball proximity to the attacked goal
    let tensionTarget = 0;
    let attackerSide = -1;
    const ball = ctx?.ball;
    if (ball && ctx.phase === 'PLAYING') {
      const attackTeam = ball.lastTouchTeam;
      if (attackTeam) {
        const goalX = attackTeam === 'home' ? PITCH.halfLength : -PITCH.halfLength;
        const dist = Math.hypot(goalX - ball.x, ball.z);
        const speed = Math.hypot(ball.vx ?? 0, ball.vz ?? 0);
        const moving = ball.ownerId ? 0.75 : 1.0;
        tensionTarget = clamp((28 - dist) / 22, 0, 1) * moving * (0.7 + clamp(speed / 22, 0, 0.5));
        tensionTarget = clamp(tensionTarget, 0, 1);
        attackerSide = sideIndex(attackTeam);
      }
    }
    tension += (tensionTarget - tension) * Math.min(1, dt * 3);
    if (tension > 0.62 && timeNow - lastAttackSwellAt > 6) {
      lastAttackSwellAt = timeNow;
      for (const fn of attackListeners) fn(tension, attackerSide);
    }

    for (let s = 0; s < 2; s++) {
      const sd = sides[s];
      if (sd.hold > 0) sd.hold -= dt;
      else sd.boost *= Math.exp(-dt * 0.55);
      if (sd.boost < 0.002) sd.boost = 0;
      if (sd.joyHold > 0) sd.joyHold -= dt;
      else sd.joy *= Math.exp(-dt * 0.45);
      if (Math.abs(sd.joy) < 0.01) sd.joy = 0;
      // Attacking side gets hopeful lift, defending side gets anxious lift
      const lift = tension * (s === attackerSide ? 0.34 : 0.22);
      sd.intensity = clamp(baseIntensity + sd.boost + lift, 0, 1);
      moods[s].intensity = sd.intensity;
      moods[s].joy = sd.joy;
      moods[s].tension = tension;
    }
    moods[NEUTRAL].intensity = (moods[HOME].intensity + moods[AWAY].intensity) * 0.5;
    moods[NEUTRAL].joy = (moods[HOME].joy + moods[AWAY].joy) * 0.25;
    moods[NEUTRAL].tension = tension;
    globalIntensity = Math.max(moods[HOME].intensity, moods[AWAY].intensity);
  }

  // ---- LOD ----------------------------------------------------------------------------------
  let frame = 0;
  let lastUpdatedFans = 0;
  function recomputeTiers(cam) {
    const near2 = settings.lodNear * settings.lodNear;
    const far2 = settings.lodFar * settings.lodFar;
    for (let i = 0; i < activeCount; i++) {
      const dx = posX[i] - cam.x;
      const dy = posY[i] - cam.y;
      const dz = posZ[i] - cam.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      tier[i] = d2 < near2 ? 0 : (d2 < far2 ? 1 : 2);
    }
  }
  let camPos = { x: 0, y: 34, z: 49 };

  // ---- Per-frame update ---------------------------------------------------------------------
  function update(dt, elapsed, ctx = {}) {
    frame += 1;
    timeNow = elapsed;
    updateMood(dt, ctx);

    if (ctx.cameraPos) camPos = ctx.cameraPos;
    if (frame % 20 === 1 || forceFull) recomputeTiers(camPos);

    const standBias = clamp(0.08 + globalIntensity * 1.05, 0, 1);
    const sN = settings.strideNear;
    const sM = settings.strideMid;
    const sF = settings.strideFar;
    const armsOn = settings.arms;
    let updated = 0;

    for (let i = 0; i < activeCount; i++) {
      const tr = tier[i];
      const stride = tr === 0 ? sN : (tr === 1 ? sM : sF);
      if (!forceFull && stride > 1 && ((i + frame) % stride) !== 0) continue;
      updated += 1;
      const dtE = dt * (forceFull ? 1 : stride);

      const mood = moods[sideArr[i]];
      let beh = pickBehavior(mood, tBeh[i], flagCarrier[i] === 1);
      // standing variation: sitting fans stand up as the crowd gets louder
      const wantsStand = tStand[i] < standBias || (beh >= BEHAVIOR.CLAP && beh !== BEHAVIOR.DEJECTED);
      if (beh === BEHAVIOR.SIT && wantsStand) beh = BEHAVIOR.STAND;
      behavior[i] = beh;

      const ph = phase[i];
      const t = elapsed;
      let targetPose = 0;
      let targetRaise = 0;
      let targetSpread = 0.6;
      let hop = 0;
      let lean = 0.04;
      let sway = 0;

      switch (beh) {
        case BEHAVIOR.SIT:
          targetPose = 0;
          break;
        case BEHAVIOR.STAND:
          targetPose = 1;
          sway = Math.sin(t * 1.4 + ph) * 0.03;
          break;
        case BEHAVIOR.CLAP:
          targetPose = 1;
          targetRaise = 0.5;
          targetSpread = 0.1 + 0.9 * Math.abs(Math.sin(t * 8.5 + ph));
          lean = 0.06;
          break;
        case BEHAVIOR.CHEER:
          targetPose = 1;
          targetRaise = 1;
          targetSpread = 1;
          hop = Math.abs(Math.sin(t * (6 + mood.intensity * 4) + ph)) * 0.26;
          sway = Math.sin(t * 3 + ph) * 0.08;
          break;
        case BEHAVIOR.HANDS_UP:
          targetPose = 1;
          targetRaise = 1;
          targetSpread = 0.65;
          hop = Math.abs(Math.sin(t * 4.2 + ph)) * 0.1;
          sway = Math.sin(t * 2.4 + ph) * 0.1;
          break;
        case BEHAVIOR.FLAG:
          targetPose = 1;
          targetRaise = 0.85;
          targetSpread = 0.4;
          hop = Math.abs(Math.sin(t * 4.8 + ph)) * 0.14;
          sway = Math.sin(t * 3.2 + ph) * 0.12;
          break;
        case BEHAVIOR.CELEBRATE:
          targetPose = 1;
          targetRaise = 1;
          targetSpread = 1.25;
          hop = Math.abs(Math.sin(t * (9 + mood.intensity * 3) + ph)) * 0.55;
          sway = Math.sin(t * 5 + ph) * 0.14;
          lean = -0.08;
          break;
        case BEHAVIOR.TENSE:
          targetPose = 1;
          targetRaise = 0.55;
          targetSpread = 0.22;
          lean = 0.22;
          sway = Math.sin(t * 2.1 + ph) * 0.06;
          break;
        case BEHAVIOR.DEJECTED:
          targetPose = 0.15;
          targetRaise = 0.35;
          targetSpread = 0.2;
          lean = 0.42;
          break;
        default:
          break;
      }

      // Smooth transitions (no popping between behaviors)
      const k = Math.min(1, dtE * 6);
      pose[i] += (targetPose - pose[i]) * k;
      raise[i] += (targetRaise - raise[i]) * Math.min(1, dtE * 8);
      spread[i] += (targetSpread - spread[i]) * Math.min(1, dtE * 10);

      const p = pose[i];
      const sy = 0.78 + 0.22 * p;
      const py = posY[i] - (1 - p) * 0.12 + hop;

      // Body LOD assignment
      const meshIdx = tr === 2 ? 1 : 0;
      if (lastMesh[i] !== meshIdx) {
        if (meshIdx === 0) writeHidden(farArr, i);
        else writeHidden(nearArr, i);
        lastMesh[i] = meshIdx;
      }
      writeFanMatrix(meshIdx === 0 ? nearArr : farArr, i, posX[i], py, posZ[i], fwdX[i], fwdZ[i], lean, sway, 1, sy, 1);

      // Arms (skipped for far LOD and low quality)
      if (armsOn) {
        if (tr === 2 || raise[i] < 0.03) {
          writeHidden(armArr, i);
        } else {
          writeFanMatrix(
            armArr, i, posX[i], py + 0.3 * sy, posZ[i], fwdX[i], fwdZ[i], lean, sway,
            spread[i], raise[i], spread[i],
          );
        }
      }
    }
    forceFull = false;
    lastUpdatedFans = updated;

    bodyNear.instanceMatrix.needsUpdate = true;
    bodyFar.instanceMatrix.needsUpdate = true;
    if (armsOn) arms.instanceMatrix.needsUpdate = true;

    // Flags (fixed carrier subset, visible only while the fan is flag-waving or celebrating)
    const flagN = flags.count;
    if (flagN > 0) {
      for (let k = 0; k < flagN; k++) {
        const fan = flagFans[k];
        const o = k * 16;
        const show = fan < activeCount && tier[fan] < 2 && (behavior[fan] === BEHAVIOR.FLAG || behavior[fan] === BEHAVIOR.CELEBRATE);
        if (!show) {
          flagArr.fill(0, o, o + 16);
          flagArr[o + 15] = 1;
          continue;
        }
        const ph = phase[fan];
        const ang = Math.sin(elapsed * 6.5 + ph) * 0.5;
        const c = Math.cos(ang);
        const s = Math.sin(ang);
        flagArr[o] = c;
        flagArr[o + 1] = s;
        flagArr[o + 2] = 0;
        flagArr[o + 3] = 0;
        flagArr[o + 4] = -s;
        flagArr[o + 5] = c;
        flagArr[o + 6] = 0;
        flagArr[o + 7] = 0;
        flagArr[o + 8] = 0;
        flagArr[o + 9] = 0;
        flagArr[o + 10] = 1;
        flagArr[o + 11] = 0;
        flagArr[o + 12] = posX[fan] - 0.15;
        flagArr[o + 13] = posY[fan] + 1.35 + Math.abs(Math.sin(elapsed * 4.8 + ph)) * 0.3;
        flagArr[o + 14] = posZ[fan];
        flagArr[o + 15] = 1;
      }
      flags.instanceMatrix.needsUpdate = true;
    }

    // Camera flashes in the stands
    updateFlashes(dt);
  }

  // ---- Camera flashes -----------------------------------------------------------------------
  const flashTimer = new Float32Array(MAX_FLASHES);
  let flashSpawnAcc = 0;
  function updateFlashes(dt) {
    const n = flashes.count;
    if (n <= 0) return;
    flashSpawnAcc += dt * globalIntensity * globalIntensity * 5 * (n / 10);
    for (let k = 0; k < n; k++) {
      const o = k * 16;
      if (flashTimer[k] > 0) {
        flashTimer[k] -= dt;
        const s = flashTimer[k] > 0 ? Math.sin((flashTimer[k] / 0.14) * Math.PI) : 0;
        flashArr[o] = s;
        flashArr[o + 5] = s;
        flashArr[o + 10] = s;
        if (flashTimer[k] <= 0) {
          flashArr[o] = 0;
          flashArr[o + 5] = 0;
          flashArr[o + 10] = 0;
        }
      } else if (flashSpawnAcc >= 1 && activeCount > 0) {
        flashSpawnAcc -= 1;
        const fan = Math.floor(rng.next() * activeCount);
        flashTimer[k] = 0.14;
        flashArr[o] = 0.01;
        flashArr[o + 5] = 0.01;
        flashArr[o + 10] = 0.01;
        flashArr[o + 12] = posX[fan];
        flashArr[o + 13] = posY[fan] + 0.95;
        flashArr[o + 14] = posZ[fan];
        flashArr[o + 15] = 1;
      }
    }
    flashes.instanceMatrix.needsUpdate = true;
  }

  applyActiveCounts();
  setQuality('high');

  function getBehaviorCounts() {
    const counts = new Array(BEHAVIOR_NAMES.length).fill(0);
    for (let i = 0; i < activeCount; i++) counts[behavior[i]] += 1;
    const out = {};
    BEHAVIOR_NAMES.forEach((n, i) => { out[n] = counts[i]; });
    return out;
  }

  function getLodCounts() {
    const c = [0, 0, 0];
    for (let i = 0; i < activeCount; i++) c[tier[i]] += 1;
    return { near: c[0], mid: c[1], far: c[2] };
  }

  return {
    update,
    react,
    setQuality,
    setDensity,
    setTeams,
    onDangerousAttack: (fn) => {
      attackListeners.add(fn);
      return () => attackListeners.delete(fn);
    },
    getSettings: () => ({ ...settings }),
    getMood: (side) => ({ ...moods[side === 'away' ? AWAY : (side === 'neutral' ? NEUTRAL : HOME)] }),
    getIntensity: () => globalIntensity,
    getTension: () => tension,
    getBehaviorCounts,
    getLodCounts,
    getStats: () => ({
      totalSeats: total,
      activeFans: activeCount,
      updatedLastFrame: lastUpdatedFans,
      drawCalls: 2 + (settings.arms ? 1 : 0) + (flags.count > 0 ? 1 : 0) + (flashes.count > 0 ? 1 : 0),
      flagsActive: flags.count,
      flashesActive: flashes.count,
    }),
    meshes: { bodyNear, bodyFar, arms, flags, flashes },
    totalSeats: total,
    layout,
  };
}
