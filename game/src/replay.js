import { applyBlendedCelebrationPose, CODE_TO_CELEBRATION } from './celebrations.js';
import { applyGoalkeeperSavePose, CODE_TO_SAVE_TYPE } from './goalkeeper.js';

const PLAYER_STRIDE = 13;

export const REPLAY_CAMERAS = [
  { id: 'auto', label: 'AUTO DIRECTOR' },
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'behind_goal', label: 'BEHIND GOAL' },
  { id: 'sideline', label: 'SIDELINE' },
  { id: 'ball_close', label: 'BALL CAM' },
  { id: 'scorer', label: 'SCORER CAM' },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function smoothstep(edge0, edge1, x) {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function createReplaySystem(playerCount = 13, maxFrames = 960) {
  // Pre-allocated circular buffer (16 seconds at 60Hz) — zero per-frame GC allocations
  const buffer = Array.from({ length: maxFrames }, () => ({
    ballX: 0,
    ballY: 0.42,
    ballZ: 0,
    ballRx: 0,
    ballRz: 0,
    ballVx: 0,
    ballVy: 0,
    ballVz: 0,
    // Packed flat Float32Array per player (stride 12):
    // [x, z, facing, vx, vz, kickTimer, diveTimer, diveDir, runCycle, celebCode, celebTime, celebBlend]
    players: new Float32Array(playerCount * PLAYER_STRIDE),
  }));

  let writeHead = 0;
  let totalFramesWritten = 0; // Monotonically increasing so circular wrap never corrupts goal offset
  let goalFrameNumber = 0;
  let active = false;
  let paused = false;

  // Clip bounds (logical indices into the circular buffer)
  let clipStart = 0;
  let clipLength = 0;
  let goalOffset = 0;
  let playCursor = 0;

  let cameraMode = 'auto'; // 'auto' | 'broadcast' | 'behind_goal' | 'sideline' | 'ball_close' | 'scorer'
  let speedMode = 'auto'; // 'auto' | 0.25 | 0.5 | 1.0
  let goalMeta = {
    scorerName: '',
    scorerId: null,
    scorerIndex: 4,
    assistName: '',
    scoringTeam: 'home',
    goalSide: 'right',
  };

  // Pre-allocated telemetry objects read by replay cameras without mutating live simulation
  const replayBallPos = { x: 0, y: 0.42, z: 0 };
  const replayBallVel = { x: 0, y: 0, z: 0 };
  const replayScorerPos = { x: 0, z: 0 };
  let replayScorerFacing = 0;
  let replayBallSpeed = 0;

  // One-shot impact shake tracking (powerful shot strike & net entry)
  let pendingImpactShake = 0;
  let lastShakeFrame = -999;
  let goalShakeTriggered = false;
  const saveEvents = [];

  function clear() {
    writeHead = 0;
    totalFramesWritten = 0;
    goalFrameNumber = 0;
    active = false;
    paused = false;
    clipLength = 0;
    goalOffset = 0;
    playCursor = 0;
    pendingImpactShake = 0;
    lastShakeFrame = -999;
    goalShakeTriggered = false;
    saveEvents.length = 0;
  }

  function recordSaveEvent(saveEvent) {
    if (!saveEvent) return;
    saveEvents.push({
      ...saveEvent,
      frameNumber: totalFramesWritten,
    });
    if (saveEvents.length > 40) saveEvents.shift();
  }

  function recordFrame(players, referee, ball, celebratingTeam = null) {
    if (active) return;
    const slot = buffer[writeHead];
    slot.ballX = ball.x;
    slot.ballY = ball.y;
    slot.ballZ = ball.z;
    slot.ballRx = ball.mesh.rotation.x;
    slot.ballRz = ball.mesh.rotation.z;
    slot.ballVx = ball.vx;
    slot.ballVy = ball.vy;
    slot.ballVz = ball.vz;

    const arr = slot.players;
    const allCount = Math.min(playerCount, players.length + (referee ? 1 : 0));
    for (let i = 0; i < allCount; i++) {
      const p = i < players.length ? players[i] : referee;
      const base = i * PLAYER_STRIDE;
      const cs = p.celebration;
      arr[base] = p.x;
      arr[base + 1] = p.z;
      arr[base + 2] = p.displayFacing ?? p.facing;
      arr[base + 3] = p.vx;
      arr[base + 4] = p.vz;
      arr[base + 5] = p.kickTimer;
      arr[base + 6] = p.diveTimer;
      arr[base + 7] = p.diveDir;
      arr[base + 8] = p.runCycle;
      arr[base + 9] = cs?.active ? cs.code : (celebratingTeam && p.teamId === celebratingTeam ? 3 : 0);
      arr[base + 10] = cs?.active ? cs.time : 0;
      arr[base + 11] = cs?.active ? cs.blend : (celebratingTeam && p.teamId === celebratingTeam ? 1 : 0);
      arr[base + 12] = p.diveTimer > 0 ? (p.saveCode ?? 1) : 0;
    }

    writeHead = (writeHead + 1) % maxFrames;
    totalFramesWritten += 1;
  }

  function markGoalEvent(meta) {
    goalMeta = { ...goalMeta, ...meta };
    goalFrameNumber = totalFramesWritten;
  }

  function startReplay(players = []) {
    const availableFrames = Math.min(totalFramesWritten, maxFrames);
    if (availableFrames < 45) return false;

    // Target 9.5–10s before goal (~600 frames) + all post-goal frames (~168 frames = 2.8s)
    const framesSinceGoal = Math.max(0, Math.min(availableFrames - 20, totalFramesWritten - goalFrameNumber));
    const desiredPreGoal = Math.min(availableFrames - framesSinceGoal, 600);
    const desiredTotal = Math.min(availableFrames, desiredPreGoal + framesSinceGoal);

    clipLength = Math.max(45, desiredTotal);
    clipStart = (writeHead - clipLength + maxFrames) % maxFrames;
    goalOffset = Math.max(20, Math.min(clipLength - 15, clipLength - framesSinceGoal));

    playCursor = 0;
    active = true;
    paused = false;
    cameraMode = 'auto';
    speedMode = 'auto';
    pendingImpactShake = 0;
    lastShakeFrame = -999;
    goalShakeTriggered = false;

    const idx = players.findIndex((p) => p.id === goalMeta.scorerId);
    goalMeta.scorerIndex = idx >= 0 ? idx : 4;
    return true;
  }

  function replayAgain() {
    if (clipLength <= 0) return;
    playCursor = 0;
    active = true;
    paused = false;
    pendingImpactShake = 0;
    lastShakeFrame = -999;
    goalShakeTriggered = false;
  }

  function stopReplay(players, referee, ball) {
    active = false;
    paused = false;
    pendingImpactShake = 0;

    // Immediately restore visual meshes & poses to the untouched live simulation state
    if (ball) {
      ball.mesh.position.set(ball.x, ball.y, ball.z);
      ball.shadow.position.set(ball.x, 0.03, ball.z);
      const hf = Math.max(0.42, 1 - (ball.y - 0.42) * 0.08);
      ball.shadow.scale.setScalar(hf);
      if (ball.trailNodes) {
        for (let i = 0; i < ball.trailNodes.length; i++) {
          const node = ball.trailNodes[i];
          node.mesh.position.set(node.x, node.y, node.z);
          node.mat.opacity = 0;
        }
      }
    }
    if (players) {
      for (let i = 0; i < players.length; i++) {
        const p = players[i];
        p.mesh.position.set(p.x, 0, p.z);
        p.mesh.rotation.y = p.displayFacing ?? p.facing;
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
    if (referee) {
      referee.mesh.position.set(referee.x, 0, referee.z);
      referee.mesh.rotation.y = referee.displayFacing ?? referee.facing;
    }
  }

  function setCameraMode(mode) {
    if (REPLAY_CAMERAS.some((c) => c.id === mode)) {
      cameraMode = mode;
    }
  }

  function cycleCameraMode() {
    const idx = REPLAY_CAMERAS.findIndex((c) => c.id === cameraMode);
    cameraMode = REPLAY_CAMERAS[(idx + 1) % REPLAY_CAMERAS.length].id;
    return cameraMode;
  }

  function setSpeedMode(mode) {
    speedMode = mode;
  }

  function toggleSlowMo() {
    if (speedMode === 0.25) {
      speedMode = 1.0;
    } else {
      speedMode = 0.25;
    }
    return speedMode;
  }

  function togglePause() {
    if (!active) return false;
    paused = !paused;
    return paused;
  }

  function setPaused(value) {
    paused = Boolean(value);
  }

  function seekNormalized(ratio01) {
    if (clipLength <= 1) return;
    playCursor = Math.max(0, Math.min(clipLength - 1, ratio01 * (clipLength - 1)));
    goalShakeTriggered = playCursor > goalOffset + 8;
    lastShakeFrame = -999;
  }

  function getActiveCameraAngle() {
    if (cameraMode !== 'auto') return cameraMode;
    const progress = clipLength > 1 ? playCursor / (clipLength - 1) : 0;
    const goalRatio = clipLength > 1 ? goalOffset / (clipLength - 1) : 0.78;
    if (progress < goalRatio * 0.36) return 'broadcast';
    if (progress < goalRatio * 0.68) return 'sideline';
    if (progress < goalRatio * 0.94) return 'ball_close';
    if (progress < Math.min(0.92, goalRatio + 0.14)) return 'behind_goal';
    return 'scorer';
  }

  function getEffectiveSpeed() {
    if (paused) return 0;
    if (speedMode !== 'auto') return Number(speedMode) || 0.5;

    const distFromGoal = playCursor - goalOffset;
    // Smooth cinematic slow-motion ramp around shot strike & net entry
    if (distFromGoal < -72) return 0.92;
    if (distFromGoal < -28) {
      // Smoothly ramp from 0.92x down to 0.24x as shooter lines up the strike
      const t = smoothstep(-72, -28, distFromGoal);
      return lerp(0.92, 0.24, t);
    }
    if (distFromGoal <= 28) {
      // Peak dramatic slow motion through ball flight & net ripple
      return 0.24;
    }
    if (distFromGoal <= 68) {
      // Smooth ramp back up into celebration speed
      const t = smoothstep(28, 68, distFromGoal);
      return lerp(0.24, 0.64, t);
    }
    return 0.64;
  }

  function applyInterpolatedVisualPose(player, arrA, arrB, base, frac) {
    const x = lerp(arrA[base], arrB[base], frac);
    const z = lerp(arrA[base + 1], arrB[base + 1], frac);
    const facing = lerpAngle(arrA[base + 2], arrB[base + 2], frac);
    const vx = lerp(arrA[base + 3], arrB[base + 3], frac);
    const vz = lerp(arrA[base + 4], arrB[base + 4], frac);
    const kickTimer = lerp(arrA[base + 5], arrB[base + 5], frac);
    const diveTimer = lerp(arrA[base + 6], arrB[base + 6], frac);
    const diveDir = frac < 0.5 ? arrA[base + 7] : arrB[base + 7];
    const runCycle = lerp(arrA[base + 8], arrB[base + 8], frac);
    const celebCode = Math.round(frac < 0.5 ? arrA[base + 9] : arrB[base + 9]);
    const celebTime = lerp(arrA[base + 10], arrB[base + 10], frac);
    const celebBlend = lerp(arrA[base + 11], arrB[base + 11], frac);
    const saveCode = Math.round(frac < 0.5 ? arrA[base + 12] : arrB[base + 12]);

    // Visual-only update — NEVER mutates live player.x / player.z / player.vx!
    player.mesh.position.set(x, 0, z);
    player.mesh.rotation.y = facing;

    const { body, headGroup, leftArm, rightArm, leftLeg, rightLeg } = player.parts;
    if (celebCode > 0 && celebBlend > 0.01) {
      const celebId = CODE_TO_CELEBRATION[celebCode] ?? 'arms_raised';
      const savedRunCycle = player.runCycle;
      player.runCycle = runCycle;
      applyBlendedCelebrationPose(player, celebId, celebTime, celebBlend, 1 / 60, true);
      player.runCycle = savedRunCycle;
      return;
    }

    if (headGroup) {
      headGroup.rotation.x = 0;
      headGroup.rotation.y = 0;
    }
    leftArm.rotation.z = 0;
    rightArm.rotation.z = 0;
    leftLeg.rotation.z = 0;
    rightLeg.rotation.z = 0;

    if (diveTimer > 0) {
      const sType = CODE_TO_SAVE_TYPE[saveCode] ?? (diveDir < 0 ? 'dive_left' : 'dive_right');
      const progress = 1 - Math.max(0, Math.min(1, diveTimer / 0.65));
      applyGoalkeeperSavePose(player, sType, progress, diveDir || 1, 1 / 60, true);
      return;
    }

    body.rotation.z = 0;
    const speed = Math.hypot(vx, vz);
    if (speed > 0.35) {
      const swing = Math.sin(runCycle) * Math.min(1.05, speed * 0.085);
      leftLeg.rotation.x = swing;
      rightLeg.rotation.x = -swing;
      leftArm.rotation.x = -swing * 0.85;
      rightArm.rotation.x = swing * 0.85;
      body.position.y = Math.abs(Math.cos(runCycle)) * 0.09;
      body.rotation.x = Math.min(0.2, speed * 0.014);
    } else {
      leftLeg.rotation.x = 0;
      rightLeg.rotation.x = 0;
      leftArm.rotation.x = 0;
      rightArm.rotation.x = 0;
      body.position.y = 0;
      body.rotation.x = 0;
    }

    if (kickTimer > 0) {
      const k = Math.sin((kickTimer / 0.28) * Math.PI);
      rightLeg.rotation.x = -k * 1.35;
      leftArm.rotation.x = k * 0.7;
    }
  }

  function stepReplay(players, referee, ball, dt) {
    if (!active || clipLength <= 0) return true;

    if (!paused) {
      const effSpeed = getEffectiveSpeed();
      playCursor += dt * 60 * effSpeed;
      if (playCursor >= clipLength - 1) {
        playCursor = clipLength - 1;
        active = false;
        return true;
      }
    }

    const frameA = Math.min(clipLength - 1, Math.floor(playCursor));
    const frameB = Math.min(clipLength - 1, frameA + 1);
    const frac = playCursor - frameA;

    const slotA = buffer[(clipStart + frameA) % maxFrames];
    const slotB = buffer[(clipStart + frameB) % maxFrames];

    // Smoothly interpolated visual-only ball state
    const bx = lerp(slotA.ballX, slotB.ballX, frac);
    const by = lerp(slotA.ballY, slotB.ballY, frac);
    const bz = lerp(slotA.ballZ, slotB.ballZ, frac);
    const bvx = lerp(slotA.ballVx, slotB.ballVx, frac);
    const bvy = lerp(slotA.ballVy, slotB.ballVy, frac);
    const bvz = lerp(slotA.ballVz, slotB.ballVz, frac);

    replayBallPos.x = bx;
    replayBallPos.y = by;
    replayBallPos.z = bz;
    replayBallVel.x = bvx;
    replayBallVel.y = bvy;
    replayBallVel.z = bvz;
    replayBallSpeed = Math.hypot(bvx, bvy, bvz);

    ball.mesh.position.set(bx, by, bz);
    ball.mesh.rotation.x = lerp(slotA.ballRx, slotB.ballRx, frac);
    ball.mesh.rotation.z = lerp(slotA.ballRz, slotB.ballRz, frac);
    ball.shadow.position.set(bx, 0.03, bz);
    const hf = Math.max(0.42, 1 - (by - 0.42) * 0.08);
    ball.shadow.scale.setScalar(hf);

    // Reconstruct smooth shooting trail directly from replay history (zero allocations)
    if (ball.trailNodes) {
      const trailStrength = Math.max(0, Math.min(1, (replayBallSpeed - 12) / 18));
      const len = ball.trailNodes.length;
      for (let i = 0; i < len; i++) {
        const node = ball.trailNodes[i];
        const histCursor = Math.max(0, playCursor - i * 0.65);
        const hA = Math.min(clipLength - 1, Math.floor(histCursor));
        const hB = Math.min(clipLength - 1, hA + 1);
        const hF = histCursor - hA;
        const hsA = buffer[(clipStart + hA) % maxFrames];
        const hsB = buffer[(clipStart + hB) % maxFrames];
        node.mesh.position.set(
          lerp(hsA.ballX, hsB.ballX, hF),
          lerp(hsA.ballY, hsB.ballY, hF),
          lerp(hsA.ballZ, hsB.ballZ, hF),
        );
        const fade = 1 - i / len;
        node.mat.opacity = trailStrength * fade * 0.62;
      }
    }

    // Detect powerful shot strike or net-entry impact for subtle replay camera shake
    if (!paused) {
      const prevFrame = Math.max(0, frameA - 2);
      const prevSlot = buffer[(clipStart + prevFrame) % maxFrames];
      const prevSpeed = Math.hypot(prevSlot.ballVx, prevSlot.ballVy, prevSlot.ballVz);
      const accel = replayBallSpeed - prevSpeed;
      if (accel > 11 && replayBallSpeed > 23 && frameA - lastShakeFrame > 24) {
        const shotPower01 = Math.min(1, (replayBallSpeed - 20) / 22);
        pendingImpactShake = Math.max(pendingImpactShake, 0.18 + shotPower01 * 0.24);
        lastShakeFrame = frameA;
      }
      if (!goalShakeTriggered && playCursor >= goalOffset && playCursor <= goalOffset + 12) {
        const netImpact01 = Math.min(1, replayBallSpeed / 36);
        pendingImpactShake = Math.max(pendingImpactShake, 0.22 + netImpact01 * 0.26);
        goalShakeTriggered = true;
      }
    }

    // Interpolated visual-only update for players + referee
    const arrA = slotA.players;
    const arrB = slotB.players;
    for (let i = 0; i < players.length; i++) {
      applyInterpolatedVisualPose(players[i], arrA, arrB, i * PLAYER_STRIDE, frac);
    }
    if (referee && players.length < playerCount) {
      applyInterpolatedVisualPose(referee, arrA, arrB, players.length * PLAYER_STRIDE, frac);
    }

    const sIdx = goalMeta.scorerIndex ?? 4;
    if (sIdx * PLAYER_STRIDE + 2 < arrA.length) {
      replayScorerPos.x = lerp(arrA[sIdx * PLAYER_STRIDE], arrB[sIdx * PLAYER_STRIDE], frac);
      replayScorerPos.z = lerp(arrA[sIdx * PLAYER_STRIDE + 1], arrB[sIdx * PLAYER_STRIDE + 1], frac);
      replayScorerFacing = lerpAngle(arrA[sIdx * PLAYER_STRIDE + 2], arrB[sIdx * PLAYER_STRIDE + 2], frac);
    }

    return false;
  }

  function consumeImpactShake() {
    const val = pendingImpactShake;
    pendingImpactShake = 0;
    return val;
  }

  return {
    clear,
    recordFrame,
    recordSaveEvent,
    getSaveEvents: () => saveEvents,
    markGoalEvent,
    startReplay,
    replayAgain,
    stopReplay,
    stepReplay,
    setCameraMode,
    cycleCameraMode,
    setSpeedMode,
    toggleSlowMo,
    togglePause,
    setPaused,
    seekNormalized,
    consumeImpactShake,
    isActive: () => active,
    isPaused: () => paused,
    isSlowMo: () => !paused && getEffectiveSpeed() < 0.55,
    getCameraMode: () => cameraMode,
    getActiveCameraAngle,
    getSpeedMode: () => speedMode,
    getEffectiveSpeed,
    getProgress: () => (clipLength > 1 ? playCursor / (clipLength - 1) : 0),
    getGoalMarkerRatio: () => (clipLength > 1 ? goalOffset / (clipLength - 1) : 0.78),
    getGoalFrameOffset: () => goalOffset,
    getClipLength: () => clipLength,
    getClipDurationSeconds: () => clipLength / 60,
    getCurrentTimeSeconds: () => playCursor / 60,
    getGoalMeta: () => goalMeta,
    getReplayBallPos: () => replayBallPos,
    getReplayBallVel: () => replayBallVel,
    getReplayBallSpeed: () => replayBallSpeed,
    getReplayScorerPos: () => replayScorerPos,
    getReplayScorerFacing: () => replayScorerFacing,
  };
}
