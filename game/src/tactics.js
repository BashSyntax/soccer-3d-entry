import { PHYSICS, PITCH, TEAMS } from './config.js';
import { updateAdvancedGoalkeeper } from './goalkeeper.js';

export function clampToPitch(x, z, margin = 1.2) {
  return {
    x: Math.max(-PITCH.halfLength + margin, Math.min(PITCH.halfLength - margin, x)),
    z: Math.max(-PITCH.halfWidth + margin, Math.min(PITCH.halfWidth - margin, z)),
  };
}

export function findBestPassTarget(passer, teammates, aimX, aimZ) {
  const aimLen = Math.hypot(aimX, aimZ);
  const dirX = aimLen > 0.1 ? aimX / aimLen : Math.sin(passer.facing);
  const dirZ = aimLen > 0.1 ? aimZ / aimLen : Math.cos(passer.facing);

  let best = null;
  let bestScore = -Infinity;

  for (const mate of teammates) {
    if (mate.id === passer.id) continue;
    const dx = mate.x - passer.x;
    const dz = mate.z - passer.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 3.0 || dist > 48) continue;

    const dot = (dx * dirX + dz * dirZ) / dist;
    if (dot < 0.05) continue;

    const distBonus = 1 - Math.abs(dist - 16) / 38;
    const roleBonus = mate.role === 'GK' ? -0.35 : 0.18;
    const score = dot * 2.1 + distBonus + roleBonus;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function movePlayerToward(player, targetX, targetZ, dt, sprint = false, hasBall = false, speedMult = 1.0) {
  const dx = targetX - player.x;
  const dz = targetZ - player.z;
  const dist = Math.hypot(dx, dz);

  const paceFactor = 0.90 + ((player.pace ?? 84) - 80) * 0.011;
  const canSprint = sprint && player.stamina > 8;
  let maxSpeed = (canSprint ? PHYSICS.sprintSpeed : PHYSICS.baseSpeed) * paceFactor * speedMult;
  if (hasBall) maxSpeed *= PHYSICS.dribbleSpeedFactor;
  if (player.stamina < 16) maxSpeed *= 0.86;

  if (dist > 0.25) {
    const desiredVx = (dx / dist) * maxSpeed;
    const desiredVz = (dz / dist) * maxSpeed;
    const accel = Math.min(1, dt * 11.5);
    player.vx += (desiredVx - player.vx) * accel;
    player.vz += (desiredVz - player.vz) * accel;
    player.facing = Math.atan2(player.vx, player.vz);
  } else {
    player.vx *= 0.82;
    player.vz *= 0.82;
  }

  player.x += player.vx * dt;
  player.z += player.vz * dt;
  const clamped = clampToPitch(player.x, player.z, player.role === 'GK' ? 0.9 : 1.3);
  player.x = clamped.x;
  player.z = clamped.z;

  const movingFast = Math.hypot(player.vx, player.vz) > PHYSICS.baseSpeed * 1.12;
  if (movingFast) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainSprint * dt);
  } else if (Math.hypot(player.vx, player.vz) > 1.0) {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRecoverWalk * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRecoverIdle * dt);
  }
}

export function updateGoalkeeperAI(gk, ball, dt, difficulty, onSave) {
  const team = TEAMS[gk.teamId];
  const homeX = gk.teamId === 'home' ? -PITCH.halfLength + 2.2 : PITCH.halfLength - 2.2;
  const fastShotIncoming = (ball.vx * team.attackDir < -16) && Math.abs(ball.x - homeX) < 26;
  const isHomeGK = gk.teamId === 'home';

  // Human-like goalkeeper speed & reaction delay (harder to score on Legend, rewarding on Rookie/Pro)
  const gkSpeed = isHomeGK ? 0.86 : difficulty.gkSpeedFactor;
  const saveRadius = isHomeGK ? 1.48 : difficulty.gkSaveRadius;
  const reactDelay = isHomeGK ? 0.10 : difficulty.gkReactionDelay;

  if (fastShotIncoming) {
    gk.gkReactTimer = Math.max(0, (gk.gkReactTimer ?? 0) - dt);
  } else {
    gk.gkReactTimer = reactDelay;
  }

  const desiredZ = Math.max(-PITCH.goalWidth * 0.40, Math.min(PITCH.goalWidth * 0.40, ball.z * 0.68));
  const desiredX = homeX + (fastShotIncoming ? team.attackDir * 0.9 : 0);

  if (!fastShotIncoming || gk.gkReactTimer <= 0) {
    movePlayerToward(gk, desiredX, desiredZ, dt, fastShotIncoming, false, gkSpeed);
  }
  gk.facing = Math.atan2(ball.x - gk.x, ball.z - gk.z);

  const distToBall = Math.hypot(ball.x - gk.x, ball.z - gk.z);
  const ballSpeed = Math.hypot(ball.vx, ball.vz);
  // Top-corner rising shots (>2.4m high & >25m/s) can soar past the keeper's fingertips!
  const topCornerUnstoppable = !isHomeGK && ball.y > 2.35 && ballSpeed > 25 && Math.abs(ball.z - gk.z) > 1.05;

  if (!topCornerUnstoppable && distToBall < saveRadius && ball.y < 2.85 && ball.ownerId !== gk.id) {
    if (ballSpeed > 14) {
      gk.diveTimer = 0.55;
      gk.diveDir = ball.z >= gk.z ? 1 : -1;
    }
    onSave?.(gk);
  }
}

export function updateTeamTactics(players, teamId, ball, controlledId, pressingActive, dt, difficulty, actions, manualTactics = null) {
  const team = TEAMS[teamId];
  const teammates = players.filter((p) => p.teamId === teamId);
  const opponents = players.filter((p) => p.teamId !== teamId);
  const ballOwner = players.find((p) => p.id === ball.ownerId) ?? null;
  const teamHasBall = ballOwner?.teamId === teamId;
  const speedMult = teamId === 'away' ? difficulty.aiSpeedFactor : 1.0;
  const pressMult = teamId === 'home' && manualTactics ? manualTactics.pressRangeMult : 1.0;
  const pressStamMult = teamId === 'home' && manualTactics ? manualTactics.staminaMult : 1.0;
  const runShift = teamId === 'home' && manualTactics ? manualTactics.runShift : 1.0;
  const mentalityPush = teamId === 'home' && manualTactics ? manualTactics.pushOffset : 0;

  // Choose closest outfielder to press the ball when defending
  let presserId = null;
  if (!teamHasBall) {
    let minD = Infinity;
    for (const p of teammates) {
      if (p.role === 'GK' || p.id === controlledId) continue;
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < minD) {
        minD = d;
        presserId = p.id;
      }
    }
  }

  for (const player of teammates) {
    player.isPressing = false;
    if (player.id === controlledId) continue;

    if (player.role === 'GK') {
      updateAdvancedGoalkeeper(player, ball, dt, difficulty, actions);
      continue;
    }

    // AI player currently holding the ball
    if (ball.ownerId === player.id) {
      const goalX = team.attackDir * PITCH.halfLength;
      const distToGoal = Math.hypot(goalX - player.x, -player.z);

      if (distToGoal < 22 && Math.abs(player.z) < 13) {
        actions.onAIShoot?.(player, goalX, (player.z > 0 ? -1 : 1) * 3.1);
        continue;
      }

      let nearestOpp = Infinity;
      for (const opp of opponents) {
        nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - player.x, opp.z - player.z));
      }
      if (nearestOpp < 4.5) {
        const target = findBestPassTarget(player, teammates, team.attackDir, -player.z * 0.08);
        if (target && (target.x - player.x) * team.attackDir > -4) {
          actions.onAIPass?.(player, target);
          continue;
        }
      }

      movePlayerToward(player, goalX * 0.72, player.anchor.z * 0.65, dt, player.stamina > 40, true, speedMult);
      continue;
    }

    // Defending: primary presser closes down ball carrier
    if (!teamHasBall && player.id === presserId) {
      const pressRange = teamId === 'away' ? 14 * difficulty.aiPressRate : 16 * pressMult;
      const shouldSprintPress = pressingActive || Math.hypot(player.x - ball.x, player.z - ball.z) < pressRange;
      player.isPressing = shouldSprintPress;
      movePlayerToward(player, ball.x, ball.z, dt, shouldSprintPress, false, speedMult);
      if (shouldSprintPress) {
        player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPress * 0.35 * pressStamMult * dt);
      }
      continue;
    }

    // Attacking & defensive formation shifting
    const ballShiftX = ball.x * 0.42 + (teamHasBall ? team.attackDir * 10.5 * runShift : -team.attackDir * 6.0);
    const ballShiftZ = ball.z * 0.32;
    let targetX = player.anchor.x + ballShiftX * 0.55 + mentalityPush;
    let targetZ = player.anchor.z + ballShiftZ;

    if (teamHasBall && (player.role === 'ST' || player.role === 'RW' || player.role === 'LW')) {
      targetX += team.attackDir * 8.5 * runShift;
    }

    const clamped = clampToPitch(targetX, targetZ, 2.4);
    const needsBurst = Math.hypot(clamped.x - player.x, clamped.z - player.z) > 10;
    movePlayerToward(player, clamped.x, clamped.z, dt, needsBurst && player.stamina > 40, false, speedMult);
  }
}
