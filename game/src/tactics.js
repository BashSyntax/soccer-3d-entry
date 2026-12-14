import { PHYSICS, PITCH, TEAMS } from './config.js';
import { updateAdvancedGoalkeeper } from './goalkeeper.js';
import { decideCarrierAction, evaluatePassOptions, getFatigueSpeedFactor, getSpacingOffset, STYLE_PROFILES } from './footballAI.js';

export function clampToPitch(x, z, margin = 1.2) {
  return {
    x: Math.max(-PITCH.halfLength + margin, Math.min(PITCH.halfLength - margin, x)),
    z: Math.max(-PITCH.halfWidth + margin, Math.min(PITCH.halfWidth - margin, z)),
  };
}

export function startTackle(player, duration) {
  player.tackleSequence = (player.tackleSequence ?? 0) + 1;
  player.tackleIncidentId = `${player.id}:tackle:${player.tackleSequence}`;
  player.tackleTimer = duration;
  return player.tackleIncidentId;
}

export function findBestPassTarget(passer, teammates, aimX, aimZ, opponents = [], styleId = 'balanced') {
  const aimLen = Math.hypot(aimX, aimZ);
  const dirX = aimLen > 0.1 ? aimX / aimLen : Math.sin(passer.facing);
  const dirZ = aimLen > 0.1 ? aimZ / aimLen : Math.cos(passer.facing);

  let best = null;
  let bestScore = -Infinity;
  const tacticalScores = evaluatePassOptions(passer, teammates, opponents, { attackDir: TEAMS[passer.teamId]?.attackDir ?? 1, styleId });
  const scoreById = new Map(tacticalScores.map((option) => [option.player.id, option.score]));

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
    const tacticalBonus = scoreById.get(mate.id) ?? 0;
    const score = dot * 1.65 + distBonus * 0.55 + roleBonus + tacticalBonus;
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
  const fatigueFactor = getFatigueSpeedFactor(player.stamina);
  const canSprint = sprint && player.stamina > 10;
  let maxSpeed = (canSprint ? PHYSICS.sprintSpeed : PHYSICS.baseSpeed) * paceFactor * speedMult * fatigueFactor;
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

export function updateTeamTactics(players, teamId, ball, controlledId, pressingActive, dt, difficulty, actions, manualTactics = null, matchContext = null) {
  const team = TEAMS[teamId];
  const teammates = players.filter((p) => p.teamId === teamId);
  const opponents = players.filter((p) => p.teamId !== teamId);
  const ballOwner = players.find((p) => p.id === ball.ownerId) ?? null;
  const teamHasBall = ballOwner?.teamId === teamId;
  const speedMult = teamId === 'away' ? difficulty.aiSpeedFactor : 1.0;
  const styleId = manualTactics?.styleId ?? 'balanced';
  const style = STYLE_PROFILES[styleId] ?? STYLE_PROFILES.balanced;
  const pressMult = (manualTactics?.pressRangeMult ?? 1) * style.press;
  const pressStamMult = manualTactics?.staminaMult ?? 1;
  const runShift = (manualTactics?.runShift ?? 1) * style.forward;
  let mentalityPush = manualTactics?.pushOffset ?? 0;
  if (matchContext?.secondsRemaining <= 24) {
    if ((manualTactics?.scoreDiff ?? 0) < 0) mentalityPush += 3.4;
    else if ((manualTactics?.scoreDiff ?? 0) > 0) mentalityPush -= 2.8;
  }
  const transitionRun = matchContext?.transitionTeam === teamId ? 1.35 : 1;

  // Choose closest outfielder to press the ball when defending
  const presserIds = new Set();
  if (!teamHasBall) {
    const pressureTarget = ballOwner?.teamId !== teamId ? ballOwner : null;
    const targetX = pressureTarget?.x ?? ball.x;
    const targetZ = pressureTarget?.z ?? ball.z;
    let candidates = [];
    for (const p of teammates) {
      if (p.role === 'GK' || p.id === controlledId) continue;
      candidates.push({ player: p, distance: Math.hypot(p.x - targetX, p.z - targetZ) });
    }
    candidates.sort((a, b) => a.distance - b.distance);
    if (candidates[0]) presserIds.add(candidates[0].player.id);
    // A second defender joins only under an aggressive press or close to goal.
    if (candidates[1] && (pressMult > 1.25 || (pressureTarget && (pressureTarget.x * team.attackDir > 12)))) presserIds.add(candidates[1].player.id);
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
      const options = evaluatePassOptions(player, teammates, opponents, { attackDir: team.attackDir, styleId });
      let nearestOpp = Infinity;
      let nearestDefender = null;
      for (const opp of opponents) {
        const d = Math.hypot(opp.x - player.x, opp.z - player.z);
        if (d < nearestOpp) { nearestOpp = d; nearestDefender = opp; }
      }
      const action = decideCarrierAction({
        distanceToGoal: distToGoal,
        lateralDistance: Math.abs(player.z),
        pressure: nearestOpp,
        bestPassScore: options[0]?.score ?? -Infinity,
        stamina: player.stamina,
        shot: player.shot,
        styleId,
      });
      if (action === 'shoot') {
        actions.onAIShoot?.(player, goalX, (player.z > 0 ? -1 : 1) * 3.1);
        continue;
      }
      if (action === 'pass' && options[0]) {
        actions.onAIPass?.(player, options[0].player);
        continue;
      }
      const escapeX = nearestDefender ? (player.x - nearestDefender.x) / Math.max(0.1, nearestOpp) : 0;
      const escapeZ = nearestDefender ? (player.z - nearestDefender.z) / Math.max(0.1, nearestOpp) : 0;
      movePlayerToward(player, player.x + team.attackDir * 7 + escapeX * 4, player.z + escapeZ * 4, dt, player.stamina > 32, true, speedMult);
      continue;
    }

    // Defending: primary presser closes down ball carrier
    if (!teamHasBall && presserIds.has(player.id)) {
      const pressRange = (teamId === 'away' ? 14 * difficulty.aiPressRate : 16) * pressMult;
      const pressTarget = ballOwner?.teamId !== teamId ? ballOwner : null;
      const pressX = pressTarget?.x ?? ball.x;
      const pressZ = pressTarget?.z ?? ball.z;
      const shouldSprintPress = pressingActive || Math.hypot(player.x - pressX, player.z - pressZ) < pressRange;
      player.isPressing = shouldSprintPress;
      player.aiTackleCooldown = Math.max(0, (player.aiTackleCooldown ?? 0) - dt);
      const tackleDistance = Math.hypot(player.x - pressX, player.z - pressZ);
      if (pressTarget && tackleDistance < 1.65 && player.stamina > 17 && player.aiTackleCooldown === 0) {
        startTackle(player, 0.18);
        player.aiTackleCooldown = 1.15;
        player.stamina = Math.max(0, player.stamina - 6);
      }
      movePlayerToward(player, pressX, pressZ, dt, shouldSprintPress && player.stamina > 20, false, speedMult);
      if (shouldSprintPress) {
        player.stamina = Math.max(0, player.stamina - PHYSICS.staminaDrainPress * 0.35 * pressStamMult * dt);
      }
      continue;
    }

    // Attacking & defensive formation shifting
    const ballShiftX = ball.x * 0.42 + (teamHasBall ? team.attackDir * 9.0 * runShift * transitionRun : -team.attackDir * 6.0);
    const ballShiftZ = ball.z * (styleId === 'central' ? 0.16 : 0.32);
    let targetX = player.anchor.x + ballShiftX * 0.55 + mentalityPush * team.attackDir;
    let targetZ = player.anchor.z + ballShiftZ * (0.55 + style.width * 0.45);

    if (teamHasBall && (player.role === 'ST' || player.role === 'RW' || player.role === 'LW')) {
      const forwardSpace = opponents.reduce((nearest, opp) => Math.min(nearest, Math.hypot(opp.x - player.x, opp.z - player.z)), Infinity);
      targetX += team.attackDir * (forwardSpace > 7 ? 8.5 : 4.2) * runShift * transitionRun;
    }

    // A wide defender overlaps the winger when the ball is in that channel.
    const wideLane = Math.abs(player.anchor.z) > 5.5 && Math.abs(ball.z - player.anchor.z) < 8;
    if (teamHasBall && wideLane && (player.role === 'DEF' || player.role === 'FB' || player.role === 'WB')) {
      targetX += team.attackDir * 5.5 * style.width;
      targetZ += Math.sign(player.anchor.z) * 1.8;
    }

    if (!teamHasBall) {
      // Keep a connected block, then shade toward the nearest opponent and the
      // likely route from that opponent to goal instead of chasing every pass.
      const mark = opponents.reduce((best, opp) => {
        const d = Math.hypot(opp.x - player.anchor.x, opp.z - player.anchor.z);
        return d < best.distance ? { player: opp, distance: d } : best;
      }, { player: null, distance: Infinity }).player;
      if (mark && player.role !== 'GK') {
        const ownGoalX = -team.attackDir * PITCH.halfLength;
        const towardGoalX = ownGoalX - mark.x;
        const towardGoalZ = -mark.z;
        const length = Math.hypot(towardGoalX, towardGoalZ) || 1;
        const coverX = mark.x + (towardGoalX / length) * 3.6;
        const coverZ = mark.z + (towardGoalZ / length) * 3.6;
        targetX = targetX * 0.64 + coverX * 0.36;
        targetZ = targetZ * 0.64 + coverZ * 0.36;
      }
    }

    const spacing = getSpacingOffset(player, teammates, { radius: 5.2, strength: style.support * 2.4 });
    targetX += spacing.x;
    targetZ += spacing.z;

    const clamped = clampToPitch(targetX, targetZ, 2.4);
    const needsBurst = Math.hypot(clamped.x - player.x, clamped.z - player.z) > 10;
    movePlayerToward(player, clamped.x, clamped.z, dt, needsBurst && player.stamina > 32, false, speedMult);
  }
}
