export const REPLAY_CAMERAS = [
  { id: 'auto', label: 'AUTO DIRECTOR' },
  { id: 'broadcast', label: 'BROADCAST' },
  { id: 'behind_goal', label: 'BEHIND GOAL' },
  { id: 'sideline', label: 'SIDELINE' },
  { id: 'ball_close', label: 'BALL CAM' },
  { id: 'scorer', label: 'SCORER CAM' },
];

export function createReplaySystem(playerCount = 13, maxFrames = 720) {
  // Pre-allocated circular buffer (~12 seconds at 60Hz) to avoid per-frame GC churn
  const buffer = Array.from({ length: maxFrames }, () => ({
    ballX: 0,
    ballY: 0.42,
    ballZ: 0,
    ballRx: 0,
    ballRz: 0,
    ballVx: 0,
    ballVy: 0,
    ballVz: 0,
    // Packed flat Float32Array per player: [x, z, facing, vx, vz, kickTimer, diveTimer, diveDir, runCycle, celebrating]
    players: new Float32Array(playerCount * 10),
  }));

  let writeHead = 0;
  let totalRecorded = 0;
  let active = false;

  // Clip bounds (logical indices into the recorded timeline)
  let clipStart = 0;
  let clipLength = 0;
  let goalOffset = 0;
  let playCursor = 0;

  let cameraMode = 'auto'; // 'auto' | 'broadcast' | 'behind_goal' | 'sideline' | 'ball_close' | 'scorer'
  let speedMode = 'auto'; // 'auto' | 0.25 | 0.5 | 1.0
  let goalMeta = {
    scorerName: '',
    scorerId: null,
    assistName: '',
    scoringTeam: 'home',
    goalSide: 'right',
  };

  // Current visual replay ball coordinates (read by replay cameras without mutating live ball!)
  const replayBallPos = { x: 0, y: 0.42, z: 0 };
  const replayScorerPos = { x: 0, z: 0 };

  function clear() {
    writeHead = 0;
    totalRecorded = 0;
    active = false;
    clipLength = 0;
    playCursor = 0;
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
      const base = i * 10;
      arr[base] = p.x;
      arr[base + 1] = p.z;
      arr[base + 2] = p.displayFacing ?? p.facing;
      arr[base + 3] = p.vx;
      arr[base + 4] = p.vz;
      arr[base + 5] = p.kickTimer;
      arr[base + 6] = p.diveTimer;
      arr[base + 7] = p.diveDir;
      arr[base + 8] = p.runCycle;
      arr[base + 9] = celebratingTeam && p.teamId === celebratingTeam ? 1 : 0;
    }

    writeHead = (writeHead + 1) % maxFrames;
    if (totalRecorded < maxFrames) totalRecorded += 1;
  }

  function markGoalEvent(meta) {
    goalMeta = { ...meta };
    // Store how many frames were recorded right at the moment the goal occurred
    goalOffset = totalRecorded;
  }

  function startReplay(players = []) {
    if (totalRecorded < 45) return false;
    // Play up to ~7.5 seconds before goal + post-goal celebration (~9.5s max clip)
    const desiredFrames = Math.min(totalRecorded, 480);
    clipLength = desiredFrames;
    clipStart = (writeHead - desiredFrames + maxFrames) % maxFrames;
    // Position of goal frame relative to clipStart
    const framesSinceGoal = Math.max(0, totalRecorded - goalOffset);
    goalOffset = Math.max(20, Math.min(clipLength - 20, clipLength - framesSinceGoal));

    playCursor = 0;
    active = true;
    cameraMode = 'auto';
    speedMode = 'auto';

    // Capture scorer index for scorer camera tracking
    const idx = players.findIndex((p) => p.id === goalMeta.scorerId);
    goalMeta.scorerIndex = idx >= 0 ? idx : 4;
    return true;
  }

  function replayAgain() {
    if (clipLength <= 0) return;
    playCursor = 0;
    active = true;
  }

  function stopReplay(players, referee, ball) {
    active = false;
    // Immediately restore visual meshes to the untouched live simulation state
    if (ball) {
      ball.mesh.position.set(ball.x, ball.y, ball.z);
      ball.shadow.position.set(ball.x, 0.03, ball.z);
    }
    if (players) {
      for (const p of players) {
        p.mesh.position.set(p.x, 0, p.z);
        p.mesh.rotation.y = p.displayFacing ?? p.facing;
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

  function seekNormalized(ratio01) {
    if (clipLength <= 1) return;
    playCursor = Math.max(0, Math.min(clipLength - 1, ratio01 * (clipLength - 1)));
  }

  function getActiveCameraAngle() {
    if (cameraMode !== 'auto') return cameraMode;
    const progress = clipLength > 1 ? playCursor / (clipLength - 1) : 0;
    const goalRatio = clipLength > 1 ? goalOffset / (clipLength - 1) : 0.72;
    if (progress < goalRatio * 0.48) return 'broadcast';
    if (progress < goalRatio * 0.80) return 'sideline';
    if (progress < Math.min(0.92, goalRatio + 0.14)) return 'behind_goal';
    return 'scorer';
  }

  function getEffectiveSpeed() {
    if (speedMode !== 'auto') return Number(speedMode) || 0.5;
    const distFromGoal = playCursor - goalOffset;
    // Ultra slow-motion during the final shot & ball-net interaction!
    if (distFromGoal >= -45 && distFromGoal <= 36) return 0.28;
    if (distFromGoal > 36) return 0.62;
    return 0.85;
  }

  function applyVisualPose(player, arr, base) {
    const x = arr[base];
    const z = arr[base + 1];
    const facing = arr[base + 2];
    const vx = arr[base + 3];
    const vz = arr[base + 4];
    const kickTimer = arr[base + 5];
    const diveTimer = arr[base + 6];
    const diveDir = arr[base + 7];
    const runCycle = arr[base + 8];
    const celebrating = arr[base + 9] > 0.5;

    // ONLY update Three.js visual meshes — NEVER mutate live player.x / player.z / player.vx!
    player.mesh.position.set(x, 0, z);
    player.mesh.rotation.y = facing;

    const { body, leftArm, rightArm, leftLeg, rightLeg } = player.parts;
    if (celebrating) {
      body.position.y = Math.abs(Math.sin(runCycle)) * 0.65;
      body.rotation.z = 0;
      leftArm.rotation.x = -2.4 + Math.sin(runCycle * 1.5) * 0.35;
      rightArm.rotation.x = -2.4 - Math.sin(runCycle * 1.5) * 0.35;
      leftLeg.rotation.x = Math.sin(runCycle) * 0.4;
      rightLeg.rotation.x = -Math.sin(runCycle) * 0.4;
      return;
    }

    if (diveTimer > 0) {
      body.position.y = 0.38;
      body.rotation.z = diveDir * 1.15;
      leftArm.rotation.x = -2.6;
      rightArm.rotation.x = -2.6;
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

    const effSpeed = getEffectiveSpeed();
    playCursor += dt * 60 * effSpeed;
    if (playCursor >= clipLength - 1) {
      playCursor = clipLength - 1;
      active = false;
      return true;
    }

    const frameIdx = (clipStart + Math.floor(playCursor)) % maxFrames;
    const slot = buffer[frameIdx];

    // Visual-only update for ball mesh & shadow
    replayBallPos.x = slot.ballX;
    replayBallPos.y = slot.ballY;
    replayBallPos.z = slot.ballZ;
    ball.mesh.position.set(slot.ballX, slot.ballY, slot.ballZ);
    ball.mesh.rotation.x = slot.ballRx;
    ball.mesh.rotation.z = slot.ballRz;
    ball.shadow.position.set(slot.ballX, 0.03, slot.ballZ);
    const hf = Math.max(0.42, 1 - (slot.ballY - 0.42) * 0.08);
    ball.shadow.scale.setScalar(hf);

    // Visual-only update for players + referee
    const arr = slot.players;
    for (let i = 0; i < players.length; i++) {
      applyVisualPose(players[i], arr, i * 10);
    }
    if (referee && players.length < playerCount) {
      applyVisualPose(referee, arr, players.length * 10);
    }

    const sIdx = goalMeta.scorerIndex ?? 4;
    if (sIdx * 10 + 1 < arr.length) {
      replayScorerPos.x = arr[sIdx * 10];
      replayScorerPos.z = arr[sIdx * 10 + 1];
    }

    return false;
  }

  return {
    clear,
    recordFrame,
    markGoalEvent,
    startReplay,
    replayAgain,
    stopReplay,
    stepReplay,
    setCameraMode,
    cycleCameraMode,
    setSpeedMode,
    seekNormalized,
    isActive: () => active,
    getCameraMode: () => cameraMode,
    getActiveCameraAngle,
    getSpeedMode: () => speedMode,
    getEffectiveSpeed,
    getProgress: () => (clipLength > 1 ? playCursor / (clipLength - 1) : 0),
    getGoalMarkerRatio: () => (clipLength > 1 ? goalOffset / (clipLength - 1) : 0.72),
    getGoalMeta: () => goalMeta,
    getReplayBallPos: () => replayBallPos,
    getReplayScorerPos: () => replayScorerPos,
  };
}
