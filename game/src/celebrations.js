import { PITCH } from './config.js';

export const CELEBRATION_IDS = [
  'knee_slide',
  'running',
  'arms_raised',
  'point_sky',
  'fist_pump',
  'sliding_knees',
  'signature',
  'calm',
  'disappointed',
];

export const CELEBRATION_CODE = {
  none: 0,
  knee_slide: 1,
  running: 2,
  arms_raised: 3,
  point_sky: 4,
  fist_pump: 5,
  sliding_knees: 6,
  signature: 7,
  calm: 8,
  disappointed: 9,
};

export const CODE_TO_CELEBRATION = Object.fromEntries(
  Object.entries(CELEBRATION_CODE).map(([k, v]) => [v, k]),
);

const TEAMMATE_SYNC_STYLES = ['arms_raised', 'fist_pump', 'point_sky', 'running'];

// External animation clip registry (allows plugging in future GLTF/AnimationClip assets
// without generating fake animation files; falls back seamlessly to procedural poses)
const registeredClips = new Map();

export function registerCelebrationClip(celebrationId, clipAsset) {
  if (!CELEBRATION_IDS.includes(celebrationId) || !clipAsset) return false;
  registeredClips.set(celebrationId, clipAsset);
  return true;
}

export function getCelebrationAssetStatus() {
  return CELEBRATION_IDS.map((id) => ({
    id,
    hasExternalClip: registeredClips.has(id),
    mode: registeredClips.has(id) ? 'external_clip' : 'procedural_fallback',
  }));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

// Reusable scratch pose object (zero per-frame GC allocations)
const poseOut = {
  bodyY: 0,
  bodyRx: 0,
  bodyRz: 0,
  headRx: 0,
  headRy: 0,
  lArmRx: 0,
  lArmRz: 0,
  rArmRx: 0,
  rArmRz: 0,
  lLegRx: 0,
  lLegRz: 0,
  rLegRx: 0,
  rLegRz: 0,
};

/**
 * Evaluates procedural target joint rotations for any celebration ID at elapsed time `t`.
 * Used both during live `GOAL_CELEBRATION` and during `GOAL_REPLAY` playback.
 */
export function evaluateCelebrationPose(celebrationId, t, runCycle = 0, out = poseOut) {
  out.bodyY = 0;
  out.bodyRx = 0;
  out.bodyRz = 0;
  out.headRx = 0;
  out.headRy = 0;
  out.lArmRx = 0;
  out.lArmRz = 0;
  out.rArmRx = 0;
  out.rArmRz = 0;
  out.lLegRx = 0;
  out.lLegRz = 0;
  out.rLegRx = 0;
  out.rLegRz = 0;

  // If a real external AnimationClip evaluator was registered for this ID, delegate to it
  const external = registeredClips.get(celebrationId);
  if (external && typeof external.evaluatePose === 'function') {
    external.evaluatePose(t, runCycle, out);
    return out;
  }

  switch (celebrationId) {
    case 'knee_slide': {
      // Short exhilarating sprint lead-in (0..0.55s) -> drop onto knees, torso back, arms wide
      if (t < 0.55) {
        const sw = Math.sin(runCycle * 1.15) * 0.95;
        out.bodyY = Math.abs(Math.cos(runCycle)) * 0.12;
        out.bodyRx = 0.18;
        out.lArmRx = -0.5;
        out.rArmRx = -0.5;
        out.lArmRz = 0.85;
        out.rArmRz = -0.85;
        out.lLegRx = sw;
        out.rLegRx = -sw;
      } else {
        const s = clamp((t - 0.55) / 0.28, 0, 1);
        out.bodyY = -0.44 * s;
        out.bodyRx = -0.34 * s;
        out.headRx = -0.25 * s;
        out.lArmRx = -1.65 * s + Math.sin(t * 7) * 0.12;
        out.rArmRx = -1.65 * s - Math.sin(t * 7) * 0.12;
        out.lArmRz = 0.95 * s;
        out.rArmRz = -0.95 * s;
        out.lLegRx = 1.25 * s;
        out.rLegRx = 1.25 * s;
      }
      break;
    }

    case 'sliding_knees': {
      // Low forward-leaning knee glide with clenched fists pulled back and rhythmic chest pump
      if (t < 0.45) {
        const sw = Math.sin(runCycle * 1.2) * 0.9;
        out.bodyY = Math.abs(Math.cos(runCycle)) * 0.1;
        out.bodyRx = 0.22;
        out.lArmRx = -sw * 0.8;
        out.rArmRx = sw * 0.8;
        out.lLegRx = sw;
        out.rLegRx = -sw;
      } else {
        const s = clamp((t - 0.45) / 0.25, 0, 1);
        const pump = Math.sin((t - 0.45) * 10) * 0.22;
        out.bodyY = -0.46 * s;
        out.bodyRx = -0.18 * s;
        out.headRx = -0.28 * s;
        out.lArmRx = (-0.85 + pump) * s;
        out.rArmRx = (-0.85 + pump) * s;
        out.lArmRz = 0.45 * s;
        out.rArmRz = -0.45 * s;
        out.lLegRx = 1.32 * s;
        out.rLegRx = 1.32 * s;
      }
      break;
    }

    case 'running': {
      // Airplane sprint celebration — wide outstretched arms, energetic stride, joyful lean
      const sw = Math.sin(runCycle * 1.1) * 1.05;
      out.bodyY = Math.abs(Math.cos(runCycle * 1.1)) * 0.16;
      out.bodyRx = 0.2;
      out.bodyRz = Math.sin(t * 4.5) * 0.14;
      out.headRx = -0.12;
      out.lArmRx = -0.35;
      out.rArmRx = -0.35;
      out.lArmRz = 1.28 + Math.sin(t * 7) * 0.12;
      out.rArmRz = -1.28 - Math.sin(t * 7) * 0.12;
      out.lLegRx = sw;
      out.rLegRx = -sw;
      break;
    }

    case 'arms_raised': {
      // Both arms raised high toward the stadium crowd with triumphant rhythmic bounce
      const hop = Math.abs(Math.sin(t * 6.5));
      out.bodyY = hop * 0.42;
      out.bodyRx = -0.1;
      out.headRx = -0.24;
      out.lArmRx = -2.65 + Math.sin(t * 8) * 0.18;
      out.rArmRx = -2.65 - Math.sin(t * 8) * 0.18;
      out.lArmRz = 0.42;
      out.rArmRz = -0.42;
      out.lLegRx = Math.sin(t * 6.5) * 0.26;
      out.rLegRx = -Math.sin(t * 6.5) * 0.26;
      break;
    }

    case 'point_sky': {
      // Right arm pointing straight to the sky, head tilted up, left hand over heart
      out.bodyY = Math.abs(Math.sin(t * 4.0)) * 0.12;
      out.bodyRx = -0.08;
      out.headRx = -0.38;
      out.rArmRx = -2.85 + Math.sin(t * 4.5) * 0.08;
      out.rArmRz = -0.12;
      out.lArmRx = -0.95;
      out.lArmRz = -0.45;
      out.lLegRx = Math.sin(runCycle * 0.6) * 0.28;
      out.rLegRx = -Math.sin(runCycle * 0.6) * 0.28;
      break;
    }

    case 'fist_pump': {
      // Energetic alternating / double upward fist pumps with knee-drive hops
      const beat = Math.sin(t * 11.5);
      out.bodyY = Math.max(0, beat) * 0.34;
      out.bodyRx = 0.06;
      out.headRx = -0.15;
      out.lArmRx = -1.75 + beat * 0.68;
      out.rArmRx = -1.75 - beat * 0.68;
      out.lArmRz = 0.28;
      out.rArmRz = -0.28;
      out.lLegRx = beat * 0.32;
      out.rLegRx = -beat * 0.32;
      break;
    }

    case 'signature': {
      // Iconic leap-and-land power stance ("SIUUU / Star Jump"):
      // 0..0.55s sprint -> 0.55..1.15s high leap arms up -> 1.15s+ wide power landing pose
      if (t < 0.55) {
        const sw = Math.sin(runCycle * 1.2) * 0.95;
        out.bodyY = Math.abs(Math.cos(runCycle)) * 0.12;
        out.bodyRx = 0.18;
        out.lArmRx = -sw * 0.85;
        out.rArmRx = sw * 0.85;
        out.lLegRx = sw;
        out.rLegRx = -sw;
      } else if (t < 1.15) {
        const p = (t - 0.55) / 0.6;
        const arc = Math.sin(p * Math.PI);
        out.bodyY = arc * 1.05;
        out.bodyRx = -0.15 * arc;
        out.headRx = -0.22 * arc;
        out.lArmRx = -2.4 * arc;
        out.rArmRx = -2.4 * arc;
        out.lArmRz = 0.55 * arc;
        out.rArmRz = -0.55 * arc;
        out.lLegRx = -0.35 * arc;
        out.rLegRx = 0.35 * arc;
      } else {
        const hold = clamp((t - 1.15) / 0.22, 0, 1);
        out.bodyY = -0.06 * hold;
        out.bodyRx = -0.14 * hold;
        out.headRx = -0.18 * hold;
        out.lArmRx = 0.25 * hold;
        out.rArmRx = 0.25 * hold;
        out.lArmRz = 0.92 * hold;
        out.rArmRz = -0.92 * hold;
        out.lLegRz = 0.28 * hold;
        out.rLegRz = -0.28 * hold;
      }
      break;
    }

    case 'calm': {
      // Composed "calm down" double-hand downward wave with slow confident stride
      const wave = Math.sin(t * 5.2);
      out.bodyY = Math.abs(Math.sin(t * 3.0)) * 0.04;
      out.bodyRx = -0.04;
      out.headRx = -0.06;
      out.headRy = Math.sin(t * 1.8) * 0.22;
      out.lArmRx = -0.95 + wave * 0.22;
      out.rArmRx = -0.95 + wave * 0.22;
      out.lArmRz = 0.32;
      out.rArmRz = -0.32;
      out.lLegRx = Math.sin(runCycle * 0.5) * 0.22;
      out.rLegRx = -Math.sin(runCycle * 0.5) * 0.22;
      break;
    }

    case 'disappointed': {
      // Conceding reaction: slumped shoulders, bowed head, hands on hips / knees
      const sigh = Math.sin(t * 2.2) * 0.05;
      out.bodyY = -0.08 + sigh * 0.3;
      out.bodyRx = 0.28 + sigh;
      out.headRx = 0.45 + sigh;
      out.headRy = Math.sin(t * 1.4) * 0.18;
      out.lArmRx = -0.25;
      out.rArmRx = -0.25;
      out.lArmRz = 0.36;
      out.rArmRz = -0.36;
      out.lLegRx = -0.08;
      out.rLegRx = 0.08;
      break;
    }

    default:
      break;
  }

  return out;
}

/**
 * Smoothly blends a player's articulated 3D rig toward the evaluated celebration pose.
 */
export function applyBlendedCelebrationPose(player, celebrationId, t, blendWeight, dt, instant = false) {
  const pose = evaluateCelebrationPose(celebrationId, t, player.runCycle, poseOut);
  const alpha = instant ? 1 : Math.min(1, dt * 11) * clamp(blendWeight, 0, 1);
  const { body, headGroup, leftArm, rightArm, leftLeg, rightLeg } = player.parts;

  body.position.y = lerp(body.position.y, pose.bodyY, alpha);
  body.rotation.x = lerp(body.rotation.x, pose.bodyRx, alpha);
  body.rotation.z = lerp(body.rotation.z, pose.bodyRz, alpha);
  if (headGroup) {
    headGroup.rotation.x = lerp(headGroup.rotation.x, pose.headRx, alpha);
    headGroup.rotation.y = lerp(headGroup.rotation.y, pose.headRy, alpha);
  }
  leftArm.rotation.x = lerp(leftArm.rotation.x, pose.lArmRx, alpha);
  leftArm.rotation.z = lerp(leftArm.rotation.z, pose.lArmRz, alpha);
  rightArm.rotation.x = lerp(rightArm.rotation.x, pose.rArmRx, alpha);
  rightArm.rotation.z = lerp(rightArm.rotation.z, pose.rArmRz, alpha);
  leftLeg.rotation.x = lerp(leftLeg.rotation.x, pose.lLegRx, alpha);
  leftLeg.rotation.z = lerp(leftLeg.rotation.z, pose.lLegRz, alpha);
  rightLeg.rotation.x = lerp(rightLeg.rotation.x, pose.rLegRx, alpha);
  rightLeg.rotation.z = lerp(rightLeg.rotation.z, pose.rLegRz, alpha);
}

export function setPlayerCelebrationStyle(player, celebrationId) {
  if (!player || !CELEBRATION_IDS.includes(celebrationId)) return false;
  player.celebrationId = celebrationId;
  return true;
}

export function createCelebrationSystem() {
  let active = false;
  let elapsed = 0;
  let duration = 3.6;
  let scoringTeam = null;
  let scorerId = null;
  let groupStyle = 'arms_raised';
  let groupSize = 3;
  let slideSprayTimer = 0;

  // Reusable camera focus points (zero per-frame allocations)
  const scorerPos = { x: 0, z: 0 };
  const groupCenter = { x: 0, z: 0 };
  const celebrationTarget = { x: 0, z: 0 };

  // Active teammate slot assignments: Map<playerId, { angle, radius, arrived }>
  const gatherSlots = new Map();
  let goalCounter = 0;

  function initPlayerCelebrationState(player) {
    if (!player.celebration) {
      player.celebration = {
        active: false,
        id: 'none',
        code: 0,
        role: 'none', // 'scorer' | 'teammate' | 'conceding' | 'none'
        phase: 'none', // 'run_in' | 'perform' | 'gather' | 'synced' | 'disappointed'
        time: 0,
        blend: 0,
      };
    }
    return player.celebration;
  }

  function resetAllCelebrations(players = []) {
    active = false;
    elapsed = 0;
    scoringTeam = null;
    scorerId = null;
    gatherSlots.clear();

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const cs = initPlayerCelebrationState(p);
      cs.active = false;
      cs.id = 'none';
      cs.code = 0;
      cs.role = 'none';
      cs.phase = 'none';
      cs.time = 0;
      cs.blend = 0;
      if (p.parts) {
        p.parts.body.position.y = 0;
        p.parts.body.rotation.x = 0;
        p.parts.body.rotation.z = 0;
        if (p.parts.headGroup) {
          p.parts.headGroup.rotation.x = 0;
          p.parts.headGroup.rotation.y = 0;
        }
        p.parts.leftArm.rotation.set(0, 0, 0);
        p.parts.rightArm.rotation.set(0, 0, 0);
        p.parts.leftLeg.rotation.set(0, 0, 0);
        p.parts.rightLeg.rotation.set(0, 0, 0);
      }
    }
  }

  function startGoalCelebration(players, scorer, teamId, goalSide, options = {}) {
    resetAllCelebrations(players);
    active = true;
    elapsed = 0;
    duration = options.duration ?? 3.6;
    scoringTeam = teamId;
    scorerId = scorer?.id ?? null;
    slideSprayTimer = 0;
    goalCounter += 1;

    const scorerStyle = (scorer?.celebrationId && CELEBRATION_IDS.includes(scorer.celebrationId))
      ? scorer.celebrationId
      : 'knee_slide';

    // Support variable celebration group sizes (1 to 4 teammates)
    const defaultSizes = [3, 2, 4, 1];
    groupSize = options.groupSize ?? defaultSizes[goalCounter % defaultSizes.length];
    groupStyle = scorerStyle === 'calm'
      ? 'calm'
      : TEAMMATE_SYNC_STYLES[goalCounter % TEAMMATE_SYNC_STYLES.length];

    // Pick a dramatic celebration destination near the attacking corner / sideline
    const sideSign = goalSide === 'right' ? 1 : -1;
    const zSide = (scorer?.z ?? 0) >= 0 ? 1 : -1;
    celebrationTarget.x = clamp(sideSign * 26.5, -PITCH.halfLength + 4, PITCH.halfLength - 4);
    celebrationTarget.z = clamp(zSide * 14.5, -PITCH.halfWidth + 4, PITCH.halfWidth - 4);

    if (scorer) {
      const cs = initPlayerCelebrationState(scorer);
      cs.active = true;
      cs.id = scorerStyle;
      cs.code = CELEBRATION_CODE[scorerStyle] ?? 1;
      cs.role = 'scorer';
      cs.phase = 'run_in';
      cs.time = 0;
      cs.blend = 0;
      scorerPos.x = scorer.x;
      scorerPos.z = scorer.z;
    }

    // Select nearest outfield teammates to run toward and gather around the scorer
    const candidates = players
      .filter((p) => p.teamId === teamId && p.id !== scorerId && p.role !== 'GK')
      .sort((a, b) => {
        const da = scorer ? Math.hypot(a.x - scorer.x, a.z - scorer.z) : 0;
        const db = scorer ? Math.hypot(b.x - scorer.x, b.z - scorer.z) : 0;
        return da - db;
      });

    const chosenCount = Math.min(groupSize, candidates.length);
    for (let i = 0; i < chosenCount; i++) {
      const mate = candidates[i];
      const cs = initPlayerCelebrationState(mate);
      cs.active = true;
      cs.id = groupStyle;
      cs.code = CELEBRATION_CODE[groupStyle] ?? CELEBRATION_CODE.arms_raised;
      cs.role = 'teammate';
      cs.phase = 'gather';
      cs.time = 0;
      cs.blend = 0;

      // Arrange gather ring slots cleanly around the scorer (preventing overlap)
      const angle = (i / Math.max(1, chosenCount)) * Math.PI * 2 + 0.55;
      const radius = 2.35 + (i % 2) * 0.55;
      gatherSlots.set(mate.id, { angle, radius, arrived: false });
    }

    // Remaining teammates (e.g. goalkeeper or distant defenders) celebrate in place
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const cs = initPlayerCelebrationState(p);
      if (cs.active) continue;

      if (p.teamId === teamId) {
        cs.active = true;
        cs.id = p.role === 'GK' ? 'fist_pump' : 'arms_raised';
        cs.code = CELEBRATION_CODE[cs.id];
        cs.role = 'teammate';
        cs.phase = 'synced';
        cs.time = 0;
        cs.blend = 0;
      } else {
        // Conceding team players show disappointed reaction
        cs.active = true;
        cs.id = 'disappointed';
        cs.code = CELEBRATION_CODE.disappointed;
        cs.role = 'conceding';
        cs.phase = 'disappointed';
        cs.time = 0;
        cs.blend = 0;
      }
    }

    return {
      scorerId,
      scorerStyle,
      groupStyle,
      groupSize: chosenCount,
    };
  }

  function stepCelebration(players, dt, atmosphere = null) {
    if (!active) return;
    elapsed += dt;

    const scorer = players.find((p) => p.id === scorerId) ?? null;

    // 1. Update scorer movement & celebration progression
    if (scorer) {
      const cs = initPlayerCelebrationState(scorer);
      cs.time += dt;
      cs.blend = clamp(cs.blend + dt * 3.4, 0, 1);

      const dx = celebrationTarget.x - scorer.x;
      const dz = celebrationTarget.z - scorer.z;
      const dist = Math.hypot(dx, dz);

      const isSlide = cs.id === 'knee_slide' || cs.id === 'sliding_knees';
      if (cs.id === 'running') {
        // Continuous energetic run toward touchline
        if (dist > 1.2) {
          const spd = 9.2;
          scorer.vx = (dx / dist) * spd;
          scorer.vz = (dz / dist) * spd;
          scorer.facing = Math.atan2(dx, dz);
        } else {
          scorer.vx *= 0.88;
          scorer.vz *= 0.88;
        }
        cs.phase = 'perform';
      } else if (isSlide) {
        if (cs.time < 0.52 && dist > 1.5) {
          // Sprint into the knee slide
          const spd = 10.4;
          scorer.vx = (dx / dist) * spd;
          scorer.vz = (dz / dist) * spd;
          scorer.facing = Math.atan2(dx, dz);
          cs.phase = 'run_in';
        } else if (cs.time < 1.65) {
          // Smooth slide deceleration with turf spray particles
          const drag = Math.pow(0.935, dt * 60);
          scorer.vx *= drag;
          scorer.vz *= drag;
          cs.phase = 'perform';
          slideSprayTimer -= dt;
          if (slideSprayTimer <= 0 && Math.hypot(scorer.vx, scorer.vz) > 1.4) {
            atmosphere?.spawnTurfSpray(scorer.x, scorer.z, 5, false);
            slideSprayTimer = 0.09;
          }
        } else {
          scorer.vx *= 0.82;
          scorer.vz *= 0.82;
          cs.phase = 'perform';
        }
      } else if (cs.id === 'signature') {
        if (cs.time < 0.55 && dist > 1.5) {
          const spd = 8.6;
          scorer.vx = (dx / dist) * spd;
          scorer.vz = (dz / dist) * spd;
          scorer.facing = Math.atan2(dx, dz);
          cs.phase = 'run_in';
        } else if (cs.time < 1.15) {
          // Mid-air signature leap spin
          scorer.vx *= 0.9;
          scorer.vz *= 0.9;
          scorer.facing += dt * Math.PI * 1.65;
          cs.phase = 'perform';
        } else {
          scorer.vx *= 0.78;
          scorer.vz *= 0.78;
          // Face main broadcast camera (positive Z)
          scorer.facing = lerpAngle(scorer.facing, 0, Math.min(1, dt * 8));
          cs.phase = 'perform';
        }
      } else if (cs.id === 'calm') {
        // Composed slow jog
        if (dist > 2.0 && cs.time < 1.5) {
          const spd = 4.2;
          scorer.vx = (dx / dist) * spd;
          scorer.vz = (dz / dist) * spd;
          scorer.facing = Math.atan2(dx, dz);
        } else {
          scorer.vx *= 0.85;
          scorer.vz *= 0.85;
          scorer.facing = lerpAngle(scorer.facing, 0, Math.min(1, dt * 5));
        }
        cs.phase = 'perform';
      } else {
        // arms_raised, point_sky, fist_pump: brief run-in then jubilant celebration
        if (cs.time < 0.5 && dist > 2.0) {
          const spd = 7.4;
          scorer.vx = (dx / dist) * spd;
          scorer.vz = (dz / dist) * spd;
          scorer.facing = Math.atan2(dx, dz);
          cs.phase = 'run_in';
        } else {
          scorer.vx *= 0.84;
          scorer.vz *= 0.84;
          scorer.facing = lerpAngle(scorer.facing, 0, Math.min(1, dt * 6));
          cs.phase = 'perform';
        }
      }

      scorer.x = clamp(scorer.x + scorer.vx * dt, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5);
      scorer.z = clamp(scorer.z + scorer.vz * dt, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5);
      scorerPos.x = scorer.x;
      scorerPos.z = scorer.z;
    }

    // 2. Update teammates (gather around scorer + synchronized celebration) & conceding players
    let sumX = scorer ? scorer.x : 0;
    let sumZ = scorer ? scorer.z : 0;
    let groupCount = scorer ? 1 : 0;

    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      if (p.id === scorerId) continue;
      const cs = initPlayerCelebrationState(p);
      if (!cs.active) continue;

      if (cs.role === 'teammate') {
        const slot = gatherSlots.get(p.id);
        if (slot && scorer) {
          const tx = clamp(scorer.x + Math.cos(slot.angle) * slot.radius, -PITCH.halfLength + 1.8, PITCH.halfLength - 1.8);
          const tz = clamp(scorer.z + Math.sin(slot.angle) * slot.radius, -PITCH.halfWidth + 1.8, PITCH.halfWidth - 1.8);
          const dx = tx - p.x;
          const dz = tz - p.z;
          const dist = Math.hypot(dx, dz);

          if (!slot.arrived && dist > 1.15) {
            // Sprint toward the scorer to join the group celebration
            const spd = Math.min(11.2, 6.0 + dist * 0.45);
            p.vx = (dx / dist) * spd;
            p.vz = (dz / dist) * spd;
            p.facing = Math.atan2(dx, dz);
            p.x = clamp(p.x + p.vx * dt, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5);
            p.z = clamp(p.z + p.vz * dt, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5);
            cs.phase = 'gather';
            // Keep blend low while sprinting so running -> celebration transitions smoothly
            cs.blend = clamp(cs.blend - dt * 2.5, 0, 1);
          } else {
            slot.arrived = true;
            p.vx *= 0.8;
            p.vz *= 0.8;
            // Face toward the scorer / crowd
            const toScorer = Math.atan2(scorer.x - p.x, scorer.z - p.z);
            p.facing = lerpAngle(p.facing, toScorer, Math.min(1, dt * 8));
            cs.phase = 'synced';
            // Synchronized celebration phase with the group!
            cs.time = elapsed;
            cs.blend = clamp(cs.blend + dt * 3.8, 0, 1);
          }

          sumX += p.x;
          sumZ += p.z;
          groupCount += 1;
        } else {
          // Distant teammate / GK celebrates in place
          p.vx *= 0.82;
          p.vz *= 0.82;
          cs.time = elapsed;
          cs.blend = clamp(cs.blend + dt * 3.2, 0, 1);
        }
      } else if (cs.role === 'conceding') {
        // Dejected slow stop & slumped reaction
        p.vx *= 0.86;
        p.vz *= 0.86;
        p.x = clamp(p.x + p.vx * dt, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5);
        p.z = clamp(p.z + p.vz * dt, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5);
        cs.time += dt;
        cs.blend = clamp(cs.blend + dt * 2.6, 0, 1);
      }
    }

    groupCenter.x = sumX / Math.max(1, groupCount);
    groupCenter.z = sumZ / Math.max(1, groupCount);

    // 3. Anti-overlap separation pass so celebrating players never clip into each other
    const minSep = 1.65;
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.0001 && dist < minSep) {
          const push = (minSep - dist) * 0.55;
          const nx = dx / dist;
          const nz = dz / dist;
          a.x = clamp(a.x - nx * push, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5);
          a.z = clamp(a.z - nz * push, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5);
          b.x = clamp(b.x + nx * push, -PITCH.halfLength + 1.5, PITCH.halfLength - 1.5);
          b.z = clamp(b.z + nz * push, -PITCH.halfWidth + 1.5, PITCH.halfWidth - 1.5);
        }
      }
    }
  }

  function getCameraShotStage() {
    if (!active) return 'none';
    const progress = clamp(elapsed / Math.max(0.1, duration), 0, 1);
    if (progress < 0.45) return 'scorer_closeup';
    if (progress < 0.82) return 'teammate_group';
    return 'stadium_pullback';
  }

  return {
    startGoalCelebration,
    stepCelebration,
    resetAllCelebrations,
    isActive: () => active,
    getElapsed: () => elapsed,
    getDuration: () => duration,
    getCameraShotStage,
    getScorerPos: () => scorerPos,
    getGroupCenter: () => groupCenter,
    getGroupStyle: () => groupStyle,
    getGroupSize: () => gatherSlots.size,
    getScoringTeam: () => scoringTeam,
  };
}
