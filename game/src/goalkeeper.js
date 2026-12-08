import { PHYSICS, PITCH, TEAMS } from './config.js';
import { clampToPitch, movePlayerToward } from './tactics.js';

export const SAVE_TYPES = [
  'dive_left',
  'dive_right',
  'dive_high',
  'dive_low',
  'reflex',
  'one_handed',
  'punch',
  'catch',
  'close_range',
];

export const SAVE_TYPE_CODE = {
  none: 0,
  dive_left: 1,
  dive_right: 2,
  dive_high: 3,
  dive_low: 4,
  reflex: 5,
  one_handed: 6,
  punch: 7,
  catch: 8,
  close_range: 9,
};

export const CODE_TO_SAVE_TYPE = Object.fromEntries(
  Object.entries(SAVE_TYPE_CODE).map(([k, v]) => [v, k]),
);

// External save animation clip registry (no fake assets; procedural fallback when empty)
const registeredSaveClips = new Map();

export function registerSaveClip(saveType, clipAsset) {
  if (!SAVE_TYPES.includes(saveType) || !clipAsset) return false;
  registeredSaveClips.set(saveType, clipAsset);
  return true;
}

export function getSaveAnimationAssetStatus() {
  return SAVE_TYPES.map((id) => ({
    id,
    hasExternalClip: registeredSaveClips.has(id),
    mode: registeredSaveClips.has(id) ? 'external_clip' : 'procedural_fallback',
  }));
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Reusable scratch pose object (zero per-frame allocations)
const savePoseOut = {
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
 * Evaluates procedural target joint rotations for all 9 goalkeeper save animations.
 * `progress` is normalized 0..1 across the save duration; `dir` is -1 (left) or +1 (right).
 */
export function evaluateSavePose(saveType, progress, dir = 1, out = savePoseOut) {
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

  const ext = registeredSaveClips.get(saveType);
  if (ext && typeof ext.evaluatePose === 'function') {
    ext.evaluatePose(progress, dir, out);
    return out;
  }

  const p = clamp(progress, 0, 1);
  // Smooth bell curve peaking at mid-dive and settling smoothly back toward recovery
  const arc = Math.sin(p * Math.PI);
  const s = dir >= 0 ? 1 : -1;

  switch (saveType) {
    case 'dive_left': {
      out.bodyY = 0.25 + arc * 0.42;
      out.bodyRz = -1.28 * arc;
      out.headRy = -0.35 * arc;
      out.lArmRx = -2.65 * arc;
      out.rArmRx = -2.45 * arc;
      out.lArmRz = 0.28 * arc;
      out.rArmRz = -0.15 * arc;
      out.lLegRx = 0.3 * arc;
      out.rLegRx = -0.25 * arc;
      break;
    }

    case 'dive_right': {
      out.bodyY = 0.25 + arc * 0.42;
      out.bodyRz = 1.28 * arc;
      out.headRy = 0.35 * arc;
      out.lArmRx = -2.45 * arc;
      out.rArmRx = -2.65 * arc;
      out.lArmRz = 0.15 * arc;
      out.rArmRz = -0.28 * arc;
      out.lLegRx = -0.25 * arc;
      out.rLegRx = 0.3 * arc;
      break;
    }

    case 'dive_high': {
      // Explosive airborne top-corner stretch
      out.bodyY = 0.45 + arc * 0.92;
      out.bodyRz = s * 0.98 * arc;
      out.bodyRx = -0.12 * arc;
      out.headRx = -0.28 * arc;
      out.lArmRx = -2.85 * arc;
      out.rArmRx = -2.85 * arc;
      out.lArmRz = 0.22 * arc;
      out.rArmRz = -0.22 * arc;
      out.lLegRx = -0.35 * arc;
      out.rLegRx = 0.28 * arc;
      break;
    }

    case 'dive_low': {
      // Rapid low collapse to scoop a bottom-corner daisy-cutter
      out.bodyY = -0.28 * arc;
      out.bodyRz = s * 1.42 * arc;
      out.bodyRx = 0.18 * arc;
      out.lArmRx = -2.25 * arc;
      out.rArmRx = -2.25 * arc;
      out.lLegRx = 0.42 * arc;
      out.rLegRx = -0.18 * arc;
      break;
    }

    case 'reflex': {
      // Split-second upright torso recoil + rapid arm/leg deflection
      out.bodyY = 0.14 * arc;
      out.bodyRz = s * 0.48 * arc;
      out.bodyRx = -0.18 * arc;
      out.lArmRx = -1.95 * arc;
      out.rArmRx = -2.25 * arc;
      out.lArmRz = 0.72 * arc;
      out.rArmRz = -0.72 * arc;
      out.lLegRz = 0.42 * arc;
      out.rLegRz = -0.42 * arc;
      break;
    }

    case 'one_handed': {
      // Dramatic full-extension single-arm fingertip parry
      out.bodyY = 0.42 + arc * 0.78;
      out.bodyRz = s * 1.18 * arc;
      out.headRx = -0.2 * arc;
      if (s > 0) {
        out.rArmRx = -2.95 * arc;
        out.rArmRz = -0.18 * arc;
        out.lArmRx = -0.75 * arc;
        out.lArmRz = 0.55 * arc;
      } else {
        out.lArmRx = -2.95 * arc;
        out.lArmRz = 0.18 * arc;
        out.rArmRx = -0.75 * arc;
        out.rArmRz = -0.55 * arc;
      }
      out.lLegRx = -0.28 * arc;
      out.rLegRx = 0.28 * arc;
      break;
    }

    case 'punch': {
      // Vertical leap + double-fist forward punch clearance
      out.bodyY = arc * 0.88;
      out.bodyRx = 0.15 * arc;
      out.headRx = -0.25 * arc;
      out.lArmRx = -2.35 * arc;
      out.rArmRx = -2.35 * arc;
      out.lArmRz = 0.15 * arc;
      out.rArmRz = -0.15 * arc;
      out.lLegRx = 0.55 * arc;
      out.rLegRx = -0.22 * arc;
      break;
    }

    case 'catch': {
      // Clean two-handed chest-cradle secure catch
      out.bodyY = arc * 0.22;
      out.bodyRx = 0.12 * arc;
      out.headRx = 0.14 * arc;
      out.lArmRx = -1.35 * arc;
      out.rArmRx = -1.35 * arc;
      out.lArmRz = -0.35 * arc;
      out.rArmRz = 0.35 * arc;
      out.lLegRx = 0.12 * arc;
      out.rLegRx = -0.12 * arc;
      break;
    }

    case 'close_range': {
      // Star-jump smother block when striker shoots from point-blank range
      out.bodyY = -0.12 * arc;
      out.bodyRx = 0.22 * arc;
      out.lArmRx = -1.15 * arc;
      out.rArmRx = -1.15 * arc;
      out.lArmRz = 1.25 * arc;
      out.rArmRz = -1.25 * arc;
      out.lLegRz = 0.65 * arc;
      out.rLegRz = -0.65 * arc;
      break;
    }

    default:
      break;
  }

  return out;
}

export function applyGoalkeeperSavePose(gk, saveType, progress, dir, dt, instant = false) {
  const pose = evaluateSavePose(saveType, progress, dir, savePoseOut);
  const alpha = instant ? 1 : Math.min(1, dt * 15);
  const { body, headGroup, leftArm, rightArm, leftLeg, rightLeg } = gk.parts;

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

/**
 * Predicts where an incoming shot will intersect the goalkeeper's defensive plane `planeX`,
 * incorporating gravity, ground bounce, and Magnus spin curve.
 */
export function predictBallTrajectoryAtX(ball, planeX, teamAttackDir) {
  const towardsGoalSpeed = -ball.vx * teamAttackDir;
  if (towardsGoalSpeed <= 4.5) {
    return { incoming: false, onTarget: false, tIntercept: Infinity, predZ: ball.z, predY: ball.y, speed: Math.hypot(ball.vx, ball.vy, ball.vz) };
  }

  const dxToPlane = planeX - ball.x;
  // Ensure ball is in front of the plane (moving toward it, not already behind it)
  if (dxToPlane * ball.vx <= 0) {
    return { incoming: false, onTarget: false, tIntercept: Infinity, predZ: ball.z, predY: ball.y, speed: Math.hypot(ball.vx, ball.vy, ball.vz) };
  }

  const tIntercept = clamp(dxToPlane / ball.vx, 0.01, 2.2);
  const horizSpeed = Math.hypot(ball.vx, ball.vz) || 1;
  // Approximate lateral Magnus drift over tIntercept
  const magnusAccelZ = (ball.vx / horizSpeed) * (ball.spinY ?? 0) * 3.8;
  const predZ = ball.z + ball.vz * tIntercept + 0.5 * magnusAccelZ * tIntercept * tIntercept;

  let predY = ball.y + ball.vy * tIntercept - 0.5 * PHYSICS.gravity * tIntercept * tIntercept;
  if (predY < PHYSICS.ballRadius) {
    // Simple single-bounce reflection approximation
    predY = PHYSICS.ballRadius + Math.abs(PHYSICS.ballRadius - predY) * PHYSICS.ballBounce * 0.5;
  }

  const halfGoalW = PITCH.goalWidth * 0.5;
  const onTarget = Math.abs(predZ) <= halfGoalW + 0.9 && predY <= PITCH.goalHeight + 0.75;
  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);

  return {
    incoming: true,
    onTarget,
    tIntercept,
    predZ,
    predY,
    speed,
    towardsGoalSpeed,
  };
}

/**
 * Evaluates closest distance from a 3D swept ball segment [prev -> curr] to the GK's position.
 * Prevents fast shots from tunneling through the goalkeeper between physics steps.
 */
export function sweptDistanceToGK(prevX, prevY, prevZ, currX, currY, currZ, gkX, gkZ) {
  const sx = currX - prevX;
  const sy = currY - prevY;
  const sz = currZ - prevZ;
  const segLenSq = sx * sx + sz * sz;
  let t = 1;
  if (segLenSq > 0.00001) {
    t = clamp(((gkX - prevX) * sx + (gkZ - prevZ) * sz) / segLenSq, 0, 1);
  }
  const cx = prevX + sx * t;
  const cy = prevY + sy * t;
  const cz = prevZ + sz * t;
  return {
    distXZ: Math.hypot(cx - gkX, cz - gkZ),
    closestX: cx,
    closestY: cy,
    closestZ: cz,
    t,
  };
}

/**
 * Chooses the most authentic of the 9 goalkeeper save animations given shot geometry & dynamics.
 */
export function chooseSaveAnimation(gk, shotInfo, distToBallAtImpact, shotDistance, teamAttackDir) {
  const dz = shotInfo.predZ - gk.z;
  const absDz = Math.abs(dz);
  // Convert world Z delta into keeper's facing-relative left (-1) vs right (+1)
  // Facing +X (home, dir=+1): -Z is left, +Z is right. Facing -X (away, dir=-1): +Z is left, -Z is right.
  const localDir = dz * teamAttackDir < 0 ? -1 : 1;
  const height = shotInfo.predY;
  const speed = shotInfo.speed;

  // 1. Close-range point-blank reaction block
  if (shotDistance < 8.5 && speed > 17) {
    return { saveType: 'close_range', diveDir: localDir };
  }

  // 2. High lofted ball near center -> Punching clearance
  if (height > 2.25 && absDz < 1.15 && speed < 26) {
    return { saveType: 'punch', diveDir: localDir };
  }

  // 3. Controllable central shot -> Clean two-handed Catch
  if (absDz < 0.95 && height < 2.15 && speed < 21) {
    return { saveType: 'catch', diveDir: localDir };
  }

  // 4. Split-second reflex save on very fast central/near-body shots
  if (absDz < 1.1 && speed >= 24) {
    return { saveType: 'reflex', diveDir: localDir };
  }

  // 5. Extreme reach fingertip One-Handed save
  if (absDz > 1.75 && height > 1.45 && speed > 22) {
    return { saveType: 'one_handed', diveDir: localDir };
  }

  // 6. Top-corner High Diving save
  if (height > 1.95 && absDz >= 1.0) {
    return { saveType: 'dive_high', diveDir: localDir };
  }

  // 7. Bottom-corner Low Diving save
  if (height < 0.85 && absDz >= 1.15) {
    return { saveType: 'dive_low', diveDir: localDir };
  }

  // 8 & 9. Classic Left or Right Diving save
  return {
    saveType: localDir < 0 ? 'dive_left' : 'dive_right',
    diveDir: localDir,
  };
}

/**
 * Applies physically grounded ball deflection or clean catch physics upon save contact.
 */
export function resolveGoalkeeperSavePhysics(gk, ball, saveType, diveDir, teamAttackDir) {
  const speed = Math.hypot(ball.vx, ball.vy, ball.vz);

  if (saveType === 'catch') {
    // Clean secure catch — keeper holds ball without awkward bounce
    ball.ownerId = gk.id;
    ball.lastTouchTeam = gk.teamId;
    ball.lastTouchPlayerId = gk.id;
    ball.vx = 0;
    ball.vy = 0;
    ball.vz = 0;
    ball.spinY = 0;
    ball.x = gk.x + teamAttackDir * 0.65;
    ball.y = 1.15;
    ball.z = gk.z;
    return { caught: true, deflectedSpeed: 0 };
  }

  // Push ball cleanly outside goalkeeper capsule so it NEVER passes through the keeper
  const safeX = gk.x + teamAttackDir * (PHYSICS.playerRadius + PHYSICS.ballRadius + 0.35);
  ball.x = safeX;
  ball.ownerId = null;
  ball.lastTouchTeam = gk.teamId;
  ball.lastTouchPlayerId = gk.id;

  const outwardZ = (ball.z - gk.z) >= 0 ? 1 : -1;

  if (saveType === 'punch') {
    const clearSpeed = Math.max(20, Math.min(27, speed * 0.72 + 8));
    ball.vx = teamAttackDir * clearSpeed * 0.88;
    ball.vz = outwardZ * clearSpeed * 0.45;
    ball.vy = 6.2;
    ball.spinY = 0;
    return { caught: false, deflectedSpeed: clearSpeed };
  }

  // Realistic directional parry away from the goal mouth
  const deflectFactor = saveType === 'one_handed' || saveType === 'dive_high' ? 0.56 : 0.62;
  const outSpeed = Math.max(13.5, Math.min(26, speed * deflectFactor));
  const lateralBias = saveType === 'one_handed' || saveType === 'dive_high' ? 0.72 : 0.58;
  const forwardBias = Math.sqrt(Math.max(0.2, 1 - lateralBias * lateralBias));

  ball.vx = teamAttackDir * outSpeed * forwardBias;
  ball.vz = outwardZ * outSpeed * lateralBias;
  ball.vy = saveType === 'dive_low' ? 2.4 : Math.max(3.2, Math.min(6.4, ball.y * 1.45 + 1.8));
  ball.spinY = outwardZ * 1.2;

  return { caught: false, deflectedSpeed: outSpeed };
}

/**
 * Full Goalkeeper AI + Swept-Collision Save Detection + Spectacular Save Evaluation.
 */
export function updateAdvancedGoalkeeper(gk, ball, dt, difficulty, callbacks = {}) {
  const team = TEAMS[gk.teamId];
  const teamAttackDir = team.attackDir;
  const goalLineX = gk.teamId === 'home' ? -PITCH.halfLength : PITCH.halfLength;
  const isHomeGK = gk.teamId === 'home';

  if (gk.saveCooldown > 0) gk.saveCooldown = Math.max(0, gk.saveCooldown - dt);
  if (gk.saveCatchHold > 0) gk.saveCatchHold = Math.max(0, gk.saveCatchHold - dt);

  // If keeper just caught the ball cleanly, briefly hold then distribute safely upfield
  if (ball.ownerId === gk.id) {
    gk.vx *= 0.78;
    gk.vz *= 0.78;
    gk.facing = teamAttackDir > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (gk.saveCatchHold <= 0) {
      callbacks.onGoalkeeperDistribute?.(gk);
    }
    return null;
  }

  // Maintain realistic distance from goal line (narrowing angle when ball approaches penalty area)
  const distBallToLine = Math.abs(ball.x - goalLineX);
  const stepOut = clamp((24 - distBallToLine) * 0.14, 0, 2.5);
  const desiredX = goalLineX + teamAttackDir * (2.0 + stepOut);

  const shotInfo = predictBallTrajectoryAtX(ball, desiredX, teamAttackDir);
  const gkSpeed = isHomeGK ? 0.90 : difficulty.gkSpeedFactor;
  const baseSaveRadius = isHomeGK ? 1.56 : difficulty.gkSaveRadius;
  const baseReactDelay = isHomeGK ? 0.08 : difficulty.gkReactionDelay;

  // Adjust reaction timing dynamically based on shot difficulty (speed, height, curve)
  const shotDifficulty01 = shotInfo.incoming
    ? clamp((shotInfo.speed - 18) / 22 + Math.abs(ball.spinY ?? 0) * 0.08, 0, 1)
    : 0;
  const dynamicReactDelay = baseReactDelay * (0.75 + shotDifficulty01 * 0.55);

  if (shotInfo.incoming && shotInfo.onTarget) {
    gk.gkReactTimer = Math.max(0, (gk.gkReactTimer ?? dynamicReactDelay) - dt);
  } else {
    gk.gkReactTimer = dynamicReactDelay;
  }

  // Target lateral position: track predicted intercept Z for incoming shots, or bisect angle otherwise
  const maxGoalZ = PITCH.goalWidth * 0.44;
  const desiredZ = (shotInfo.incoming && shotInfo.onTarget && gk.gkReactTimer <= 0)
    ? clamp(shotInfo.predZ, -maxGoalZ, maxGoalZ)
    : clamp(ball.z * 0.62, -maxGoalZ * 0.88, maxGoalZ * 0.88);

  // Move smoothly via bounded kinematics — NEVER teleport!
  const needsBurst = shotInfo.incoming && shotInfo.onTarget && gk.gkReactTimer <= 0;
  movePlayerToward(gk, desiredX, desiredZ, dt, needsBurst, false, gkSpeed * (needsBurst ? 1.08 : 0.92));
  gk.facing = Math.atan2(ball.x - gk.x, ball.z - gk.z);

  // Swept-segment collision check prevents fast shots from tunneling through the goalkeeper
  const prevX = ball.x - ball.vx * dt;
  const prevY = ball.y - ball.vy * dt;
  const prevZ = ball.z - ball.vz * dt;
  const sweep = sweptDistanceToGK(prevX, prevY, prevZ, ball.x, ball.y, ball.z, gk.x, gk.z);

  // Guard against false save registration: ball must be unowned, outside cooldown,
  // and either moving toward goal or struck by the opposing team
  const isOpponentShot = ball.lastTouchTeam && ball.lastTouchTeam !== gk.teamId;
  const validShotThreat = !ball.ownerId && gk.saveCooldown <= 0 && (shotInfo.incoming || (isOpponentShot && Math.hypot(ball.vx, ball.vz) > 8));

  if (!validShotThreat) return null;

  // Calculate dynamic reachability (arm extension bonus during active reaction)
  const reachRadius = baseSaveRadius + (gk.gkReactTimer <= 0 ? 0.34 : 0.05);
  const maxReachHeight = 3.15;
  const reachRatio = sweep.distXZ / Math.max(0.1, reachRadius);

  // Truly unstoppable top-corner rockets (>2.7m high, >30 m/s, far from keeper) can still beat the keeper
  const unstoppableTopCorner = !isHomeGK && sweep.closestY > 2.68 && shotInfo.speed > 30 && sweep.distXZ > baseSaveRadius * 0.88;

  if (!unstoppableTopCorner && sweep.distXZ <= reachRadius && sweep.closestY <= maxReachHeight) {
    const shotDist = Math.hypot(ball.x - goalLineX, ball.z);
    const { saveType, diveDir } = chooseSaveAnimation(gk, shotInfo, sweep.distXZ, shotDist, teamAttackDir);

    // Trigger save animation state on the keeper rig
    const saveDur = saveType === 'catch' || saveType === 'reflex' ? 0.48 : 0.68;
    gk.diveTimer = saveDur;
    gk.diveDuration = saveDur;
    gk.diveDir = diveDir;
    gk.saveType = saveType;
    gk.saveCode = SAVE_TYPE_CODE[saveType] ?? 1;
    gk.saveCooldown = 0.42;

    // Apply realistic lateral dive momentum (bounded, never teleporting)
    if (saveType !== 'catch' && saveType !== 'punch') {
      const diveSignZ = (shotInfo.predZ - gk.z) >= 0 ? 1 : -1;
      gk.vz = clamp(gk.vz + diveSignZ * 4.5, -10.5, 10.5);
    }

    const phys = resolveGoalkeeperSavePhysics(gk, ball, saveType, diveDir, teamAttackDir);
    if (phys.caught) {
      gk.saveCatchHold = 0.55;
    }

    // Evaluate Normal vs. Spectacular Save
    let specScore = 0;
    if (shotInfo.speed > 26) specScore += 0.5;
    if (reachRatio > 0.68) specScore += 0.45;
    if (sweep.closestY > 1.85) specScore += 0.4;
    if (saveType === 'one_handed' || saveType === 'dive_high' || saveType === 'reflex' || saveType === 'close_range') {
      specScore += 0.45;
    }
    const isSpectacular = specScore >= 1.0;

    const saveEvent = {
      gkId: gk.id,
      gkName: gk.name,
      teamId: gk.teamId,
      saveType,
      saveCode: gk.saveCode,
      diveDir,
      isSpectacular,
      caught: phys.caught,
      shotSpeed: Math.round(shotInfo.speed * 10) / 10,
      shotHeight: Math.round(sweep.closestY * 100) / 100,
      shotDistance: Math.round(shotDist * 10) / 10,
      ballX: ball.x,
      ballY: ball.y,
      ballZ: ball.z,
      gkX: gk.x,
      gkZ: gk.z,
    };

    callbacks.onGoalkeeperSave?.(gk, saveEvent);
    return saveEvent;
  }

  return null;
}
