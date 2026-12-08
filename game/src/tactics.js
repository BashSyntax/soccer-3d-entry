import { PHYSICS, PITCH, TEAMS } from './config.js';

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
    if (dist < 3.0 || dist > 46) continue;

    const dot = (dx * dirX + dz * dirZ) / dist;
    if (dot < 0.05) continue;

    const distBonus = 1 - Math.abs(dist - 16) / 36;
    const roleBonus = mate.role === 'GK' ? -0.35 : 0.15;
    const score = dot * 2.1 + distBonus + roleBonus;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function movePlayerToward(player, targetX, targetZ, dt, sprint = false, hasBall = false) {
  const dx = targetX - player.x;
  const dz = targetZ - player.z;
  const dist = Math.hypot(dx, dz);

  const canSprint = sprint && player.stamina > 8;
  let maxSpeed = canSprint ? PHYSICS.sprintSpeed : PHYSICS.baseSpeed;
  if (hasBall) maxSpeed *= PHYSICS.dribbleSpeedFactor;
  if (player.stamina < 18) maxSpeed *= 0.84;

  if (dist > 0.25) {
    const desiredVx = (dx / dist) * maxSpeed;
    const desiredVz = (dz / dist) * maxSpeed;
    const accel = Math.min(1, dt * 11);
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

  const movingFast = Math.hypot(player.vx, player.vz) > PHYSICS.baseSpeed * 1.08;
  if (movingFast) {
    player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainSprint * dt);
  } else if (Math.hypot(player.vx, player.vz) > 1.0) {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRecoverWalk * dt);
  } else {
    player.stamina = Math.min(100, player.stamina + PHYSICS.staminaRecoverIdle * dt);
  }
}

export function updateGoalkeeperAI(gk, ball, dt, onSave) {
  const team = TEAMS[gk.teamId];
  const homeX = gk.teamId === 'home' ? -PITCH.halfLength + 2.4 : PITCH.halfLength - 2.4;
  const ballApproaching = (ball.vx * team.attackDir < -5) && Math.abs(ball.x - homeX) < 22;

  const desiredZ = Math.max(-PITCH.goalWidth * 0.44, Math.min(PITCH.goalWidth * 0.44, ball.z * 0.78));
  const desiredX = homeX + (ballApproaching ? team.attackDir * 1.4 : 0);

  movePlayerToward(gk, desiredX, desiredZ, dt, ballApproaching, false);
  gk.facing = Math.atan2(ball.x - gk.x, ball.z - gk.z);

  const distToBall = Math.hypot(ball.x - gk.x, ball.z - gk.z);
  if (distToBall < 1.85 && ball.y < 3.0 && ball.ownerId !== gk.id) {
    if (Math.hypot(ball.vx, ball.vz) > 14) {
      gk.diveTimer = 0.55;
      gk.diveDir = ball.z >= gk.z ? 1 : -1;
    }
    onSave?.(gk);
  }
}

export function updateTeamTactics(players, teamId, ball, controlledId, pressingActive, dt, actions) {
  const team = TEAMS[teamId];
  const teammates = players.filter((p) => p.teamId === teamId);
  const opponents = players.filter((p) => p.teamId !== teamId);
  const ballOwner = players.find((p) => p.id === ball.ownerId) ?? null;
  const teamHasBall = ballOwner?.teamId === teamId;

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
      updateGoalkeeperAI(player, ball, dt, actions.onGoalkeeperSave);
      continue;
    }

    // AI player currently holding the ball (Away team or off-control Home pass)
    if (ball.ownerId === player.id) {
      const goalX = team.attackDir * PITCH.halfLength;
      const distToGoal = Math.hypot(goalX - player.x, -player.z);

      // Shoot if within range and angle
      if (distToGoal < 23 && Math.abs(player.z) < 14) {
        actions.onAIShoot?.(player, goalX, (player.z > 0 ? -1 : 1) * 2.6);
        continue;
      }

      // Check if pressured by an opponent -> shape a pass to an open teammate!
      let nearestOpp = Infinity;
      for (const opp of opponents) {
        nearestOpp = Math.min(nearestOpp, Math.hypot(opp.x - player.x, opp.z - player.z));
      }
      if (nearestOpp < 4.8) {
        const target = findBestPassTarget(player, teammates, team.attackDir, -player.z * 0.08);
        if (target && (target.x - player.x) * team.attackDir > -4) {
          actions.onAIPass?.(player, target);
          continue;
        }
      }

      // Advance intelligently toward space in front of goal
      movePlayerToward(player, goalX * 0.72, player.anchor.z * 0.65, dt, player.stamina > 35, true);
      continue;
    }

    // Defending: primary presser closes down ball carrier (draining stamina on press)
    if (!teamHasBall && player.id === presserId) {
      const shouldSprintPress = pressingActive || Math.hypot(player.x - ball.x, player.z - ball.z) < 15;
      player.isPressing = shouldSprintPress;
      movePlayerToward(player, ball.x, ball.z, dt, shouldSprintPress, false);
      if (shouldSprintPress) {
        player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPress * 0.35 * dt);
      }
      continue;
    }

    // Attacking & defensive formation shifting
    const ballShiftX = ball.x * 0.42 + (teamHasBall ? team.attackDir * 9.5 : -team.attackDir * 6.5);
    const ballShiftZ = ball.z * 0.32;
    let targetX = player.anchor.x + ballShiftX * 0.55;
    let targetZ = player.anchor.z + ballShiftZ;

    // Strikers make penetrating runs into space when team is in possession
    if (teamHasBall && (player.role === 'ST' || player.role === 'RW' || player.role === 'LW')) {
      targetX += team.attackDir * 7.5;
    }

    const clamped = clampToPitch(targetX, targetZ, 2.6);
    const needsBurst = Math.hypot(clamped.x - player.x, clamped.z - player.z) > 10;
    movePlayerToward(player, clamped.x, clamped.z, dt, needsBurst && player.stamina > 40, false);
  }
}
