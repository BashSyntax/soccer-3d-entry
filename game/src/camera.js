import * as THREE from 'three';

const DEFAULT_GAMEPLAY_FOV = 42;

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function createBroadcastCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(DEFAULT_GAMEPLAY_FOV, aspect, 0.5, 360);
  camera.position.set(0, 34, 49);
  camera.lookAt(0, 0, 0);

  // Pre-allocated reusable vectors (zero per-frame allocations)
  const currentPos = new THREE.Vector3(0, 34, 49);
  const currentLook = new THREE.Vector3(0, 0, 0);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  const prevPos = new THREE.Vector3(0, 34, 49);
  const prevLook = new THREE.Vector3(0, 0, 0);
  const transFromPos = new THREE.Vector3();
  const transFromLook = new THREE.Vector3();
  const blendedPos = new THREE.Vector3();
  const blendedLook = new THREE.Vector3();
  const focusPoint = new THREE.Vector3();

  let currentFov = DEFAULT_GAMEPLAY_FOV;
  let targetFov = DEFAULT_GAMEPLAY_FOV;
  let transFromFov = DEFAULT_GAMEPLAY_FOV;
  let shakeIntensity = 0;
  let cameraMode = 'tele'; // 'tele' | 'dynamic'

  // Replay, celebration & presentation transition state
  let wasInReplay = false;
  let lastReplayAngle = null;
  let lastCelebrationStage = null;
  let lastPresentationStage = null;
  let transitionProgress = 1;
  let transitionDuration = 0.55;
  let replayOrbitTime = 0;

  // Reusable cinematic post-processing telemetry (consumed by cinematicPost.js)
  const cinematicParams = {
    focusDistance: 24,
    aperture: 0,
    maxBlur: 3.4,
    motionX: 0,
    motionY: 0,
    motionStrength: 0,
    vignette: 0,
  };

  function triggerShake(amount) {
    shakeIntensity = Math.max(shakeIntensity, amount);
  }

  function toggleCameraMode() {
    cameraMode = cameraMode === 'tele' ? 'dynamic' : 'tele';
    return cameraMode;
  }

  function setCameraMode(mode) {
    if (mode === 'tele' || mode === 'dynamic') {
      cameraMode = mode;
    }
  }

  function startReplayTransition(duration = 0.55) {
    transFromPos.copy(currentPos);
    transFromLook.copy(currentLook);
    transFromFov = currentFov;
    transitionProgress = 0;
    transitionDuration = duration;
  }

  function resetReplayCameraState() {
    wasInReplay = false;
    lastReplayAngle = null;
    transitionProgress = 1;
    targetFov = DEFAULT_GAMEPLAY_FOV;
    if (Math.abs(currentFov - DEFAULT_GAMEPLAY_FOV) > 0.01) {
      currentFov = DEFAULT_GAMEPLAY_FOV;
      camera.fov = DEFAULT_GAMEPLAY_FOV;
      camera.updateProjectionMatrix();
    }
    cinematicParams.aperture = 0;
    cinematicParams.motionStrength = 0;
    cinematicParams.vignette = 0;
  }

  function computeReplayShot(angleMode, replay, matchState) {
    const rb = replay.getReplayBallPos();
    const rv = replay.getReplayBallVel();
    const rs = replay.getReplayScorerPos();
    const ballSpeed = replay.getReplayBallSpeed();
    const sideSign = matchState.lastGoalSide === 'right' ? 1 : -1;
    const goalX = sideSign * 36;
    const distToGoal = Math.hypot(goalX - rb.x, rb.z);
    const boxZoom = Math.max(0, Math.min(1, 1 - distToGoal / 30));

    if (angleMode === 'broadcast') {
      // A. Broadcast Camera — classic TV gantry camera with subtle zoom near penalty area
      const leadX = Math.max(-16, Math.min(16, rb.x * 0.48 + rv.x * 0.09));
      const leadZ = Math.max(-6, Math.min(6, rb.z * 0.35));
      targetPos.set(leadX, 33.0 - boxZoom * 4.5, 47.5 - boxZoom * 5.5 + leadZ * 0.35);
      targetLook.set(leadX * 1.06, 0.95 + rb.y * 0.25, rb.z * 0.42 - 1.2);
      targetFov = 42 - boxZoom * 5.5;
      focusPoint.set(rb.x, rb.y, rb.z);
      cinematicParams.aperture = 0.025;
      cinematicParams.maxBlur = 1.8;
      return 5.4;
    }

    if (angleMode === 'behind_goal') {
      // B. Behind Goal Camera — dramatic net-cam framing the ball soaring into the net
      const netProximity = Math.max(0, Math.min(1, 1 - distToGoal / 24));
      targetPos.set(
        sideSign * (42.8 - netProximity * 1.4),
        4.6 + Math.min(1.8, rb.y * 0.35),
        rb.z * 0.32 + (rb.z >= 0 ? 4.8 : -4.8),
      );
      targetLook.set(
        rb.x * 0.58 + sideSign * 14.5,
        Math.max(1.25, rb.y * 0.85),
        rb.z * 0.52,
      );
      targetFov = 45 - netProximity * 10.5;
      focusPoint.set(rb.x, rb.y, rb.z);
      cinematicParams.aperture = 0.065;
      cinematicParams.maxBlur = 3.2;
      return 6.4;
    }

    if (angleMode === 'sideline') {
      // C. Side-Line Camera — low cinematic touchline dolly tracking attacking player + ball
      const midX = rb.x * 0.62 + rs.x * 0.38;
      const midZ = rb.z * 0.62 + rs.z * 0.38;
      const sideZ = midZ < -4 ? -23.8 : 23.8;
      const clampedX = Math.max(-28, Math.min(28, midX * 0.92));
      targetPos.set(clampedX, 4.2 + boxZoom * 1.1, sideZ);
      targetLook.set(midX, Math.max(1.25, rb.y * 0.72), midZ * 0.85);
      targetFov = 38 - boxZoom * 6.5;
      focusPoint.set(midX, Math.max(1.1, rb.y * 0.6), midZ);
      cinematicParams.aperture = 0.072;
      cinematicParams.maxBlur = 3.4;
      return 6.2;
    }

    if (angleMode === 'ball_close') {
      // D. Ball Tracking Camera — follows the ball along its shooting trajectory
      const horizSpeed = Math.hypot(rv.x, rv.z);
      let dirX = sideSign;
      let dirZ = 0;
      if (horizSpeed > 3.5) {
        dirX = rv.x / horizSpeed;
        dirZ = rv.z / horizSpeed;
      } else {
        const gdx = goalX - rb.x;
        const gdz = -rb.z;
        const gd = Math.hypot(gdx, gdz) || 1;
        dirX = gdx / gd;
        dirZ = gdz / gd;
      }
      // Position slightly behind and off-axis from trajectory so shot curve & goal stay framed
      const sideOffset = rb.z >= 0 ? -4.2 : 4.2;
      const backDist = 8.2 + Math.min(2.6, ballSpeed * 0.06);
      targetPos.set(
        rb.x - dirX * backDist - dirZ * sideOffset,
        Math.max(2.6, rb.y + 2.35),
        rb.z - dirZ * backDist + dirX * sideOffset,
      );
      targetLook.set(
        rb.x + dirX * 3.8,
        Math.max(0.85, rb.y + rv.y * 0.04),
        rb.z + dirZ * 3.8,
      );
      targetFov = 35 - Math.min(7.5, ballSpeed * 0.18);
      focusPoint.set(rb.x, rb.y, rb.z);
      cinematicParams.aperture = 0.088;
      cinematicParams.maxBlur = 3.8;
      return 7.8;
    }

    // E. Player Close-Up Camera ('scorer') — telephoto hero close-up on the goal scorer
    const orbit = replayOrbitTime * 0.78;
    const radius = 8.4;
    targetPos.set(
      rs.x + Math.sin(orbit) * radius,
      3.8 + Math.sin(orbit * 0.5) * 0.45,
      rs.z + Math.cos(orbit) * radius,
    );
    targetLook.set(rs.x, 1.55, rs.z);
    targetFov = 29;
    focusPoint.set(rs.x, 1.55, rs.z);
    cinematicParams.aperture = 0.115;
    cinematicParams.maxBlur = 4.2;
    return 6.5;
  }

  function updateBroadcastCamera(dt, elapsed, matchState, ball, players = [], replay = null, celebrations = null, presentation = null) {
    prevPos.copy(currentPos);
    prevLook.copy(currentLook);

    let lerpSpeed = 4.6;
    const inReplay = matchState.phase === 'GOAL_REPLAY' && Boolean(replay);
    const inCelebration = matchState.phase === 'GOAL_CELEBRATION';
    const inPresentation = matchState.phase === 'PREMATCH_INTRO' || matchState.phase === 'POSTMATCH_CINEMATIC';

    if (wasInReplay && !inReplay) {
      // Cleanly restore gameplay camera FOV & disable cinematic effects on replay exit
      resetReplayCameraState();
    }
    if (!inCelebration) {
      lastCelebrationStage = null;
    }
    if (!inPresentation) {
      lastPresentationStage = null;
    }

    if (matchState.phase === 'TITLE') {
      const angle = elapsed * 0.16;
      targetPos.set(Math.sin(angle) * 16, 31, 45 + Math.cos(angle) * 4);
      targetLook.set(0, 1.2, -1);
      targetFov = DEFAULT_GAMEPLAY_FOV;
    } else if (matchState.phase === 'PREMATCH_INTRO') {
      const stage = presentation?.getStageId?.() ?? 'stadium_flyover';
      const sp = presentation?.getStageProgress?.() ?? (matchState.introProgress ?? 0);
      if (stage !== lastPresentationStage) {
        lastPresentationStage = stage;
        startReplayTransition(0.65);
      }

      if (stage === 'stadium_flyover') {
        // 1. Sweeping Aerial Stadium Flyover showing architecture, floodlights, crowd & pitch
        const flyAngle = -0.95 + sp * 1.55;
        targetPos.set(Math.sin(flyAngle) * 48, 32 - sp * 11, Math.cos(flyAngle) * 52);
        targetLook.set(0, 2.2, -2);
        targetFov = 46 - sp * 4;
      } else if (stage === 'team_lineups') {
        // 2. Low-angle pitchside showcase glide during Starting XI presentation
        targetPos.set(-22 + sp * 44, 14.5, 32 - Math.sin(sp * Math.PI) * 5);
        targetLook.set(0, 1.5, -4);
        targetFov = 40;
      } else if (stage === 'player_entrance') {
        // 3. Tunnel exit tracking -> midfield lineup dolly shot
        if (sp < 0.55) {
          const u = sp / 0.55;
          targetPos.set(6 - u * 12, 6.2 + u * 2.5, -14 + u * 22);
          targetLook.set(0, 1.8, -16 + u * 12);
          targetFov = 36;
        } else {
          const u = (sp - 0.55) / 0.45;
          targetPos.set(-16 + u * 32, 7.2, 16);
          targetLook.set(0, 1.8, -2.2);
          targetFov = 35;
        }
      } else {
        // 4. Kickoff Prep: smooth pull-up into the exact live Broadcast Camera
        targetPos.set(0, 34.5, 49.5);
        targetLook.set(0, 0.8, -1.8);
        targetFov = DEFAULT_GAMEPLAY_FOV;
      }
      lerpSpeed = 4.2;
    } else if (matchState.phase === 'POSTMATCH_CINEMATIC') {
      const stage = presentation?.getStageId?.() ?? 'fulltime_whistle';
      const sp = presentation?.getStageProgress?.() ?? 0;
      if (stage !== lastPresentationStage) {
        lastPresentationStage = stage;
        startReplayTransition(0.6);
      }

      const featId = presentation?.getFeaturedPlayerId?.() ?? 'h-fw';
      const star = players.find((p) => p.id === featId) ?? players[4];

      if (stage === 'fulltime_whistle') {
        // Stage 1: Wide pitch reaction shot as referee blows final whistle
        const pan = -0.3 + sp * 0.6;
        targetPos.set(Math.sin(pan) * 26, 20, 38);
        targetLook.set(0, 1.6, 0);
        targetFov = 40;
      } else if (stage === 'winner_closeup' && star) {
        // Stage 2: Telephoto close-up orbit on Man of the Match / winning star
        const orbit = elapsed * 0.7;
        targetPos.set(star.x + Math.sin(orbit) * 8.2, 3.9, star.z + Math.cos(orbit) * 8.2);
        targetLook.set(star.x, 1.6, star.z);
        targetFov = 30;
      } else {
        // Stage 3: Sweeping crowd salute pullback
        const sweep = -0.6 + sp * 1.2;
        targetPos.set(Math.sin(sweep) * 38, 25 + sp * 7, 46);
        targetLook.set(0, 2.0, -3);
        targetFov = 43;
      }
      lerpSpeed = 4.4;
    } else if (inCelebration) {
      const goalX = matchState.lastGoalSide === 'right' ? 32 : -32;
      const scorer = players.find((p) => p.id === matchState.lastGoalScorerId);
      const stage = celebrations?.getCameraShotStage?.() ?? (matchState.phaseTimer > 1.8 ? 'scorer_closeup' : 'teammate_group');

      if (stage !== lastCelebrationStage) {
        lastCelebrationStage = stage;
        startReplayTransition(0.45);
      }

      const orbit = elapsed * 0.72;
      if (stage === 'scorer_closeup' && scorer) {
        // Phase 1: Dramatic telephoto close-up tracking the goal scorer
        targetPos.set(scorer.x + Math.sin(orbit) * 8.6, 4.4, scorer.z + Math.cos(orbit) * 8.6);
        targetLook.set(scorer.x, 1.55, scorer.z);
        targetFov = 31;
      } else if (stage === 'teammate_group' && celebrations) {
        // Phase 2: Teammate group celebration camera framing scorer + gathering teammates
        const gc = celebrations.getGroupCenter();
        targetPos.set(gc.x + Math.sin(orbit * 0.65 + 0.9) * 12.8, 6.2, gc.z + Math.cos(orbit * 0.65 + 0.9) * 12.8);
        targetLook.set(gc.x, 1.5, gc.z);
        targetFov = 36;
      } else {
        // Phase 3: Stadium pullback ready to hand off to replay or broadcast
        targetPos.set(goalX * 0.64, 15.5, 23);
        targetLook.set(goalX * 0.85, 2.0, ball.z * 0.35);
        targetFov = 40;
      }
      lerpSpeed = 4.6;
    } else if (inReplay) {
      const angleMode = replay.getActiveCameraAngle();
      replayOrbitTime += dt * (replay.isPaused() ? 0.35 : 1.0);

      if (!wasInReplay) {
        wasInReplay = true;
        lastReplayAngle = angleMode;
        startReplayTransition(0.48);
      } else if (angleMode !== lastReplayAngle) {
        lastReplayAngle = angleMode;
        startReplayTransition(0.55);
      }

      lerpSpeed = computeReplayShot(angleMode, replay, matchState);

      // Subtle camera shake for powerful shots & net impact during replay
      const impactShake = replay.consumeImpactShake ? replay.consumeImpactShake() : 0;
      if (impactShake > 0.01) {
        triggerShake(impactShake);
      }
    } else if (matchState.phase === 'FULLTIME') {
      targetPos.set(0, 35, 49);
      targetLook.set(0, 1.0, -2);
      targetFov = DEFAULT_GAMEPLAY_FOV;
    } else if (matchState.phase === 'PLAYING' && matchState.saveCinematic?.active) {
      // Dramatic Close-Up Goalkeeper Save Camera framing the keeper & deflected ball trajectory
      const gk = players.find((p) => p.id === matchState.saveCinematic.gkId);
      if (gk) {
        const sideSign = gk.teamId === 'home' ? -1 : 1;
        const midX = gk.x * 0.65 + ball.x * 0.35;
        const midZ = gk.z * 0.65 + ball.z * 0.35;
        targetPos.set(gk.x - sideSign * 11.5, 6.2, gk.z + (gk.z >= 0 ? 11.0 : -11.0));
        targetLook.set(midX, Math.max(1.3, ball.y * 0.65), midZ);
        targetFov = 32;
        lerpSpeed = 6.2;
      }
    } else if (cameraMode === 'dynamic') {
      const leadX = Math.max(-24, Math.min(24, ball.x * 0.72 + ball.vx * 0.14));
      const leadZ = Math.max(-10, Math.min(10, ball.z * 0.48));
      targetPos.set(leadX, 23.5, 34.5 + leadZ * 0.55);
      targetLook.set(leadX * 1.06, 1.1 + ball.y * 0.22, leadZ * 0.75 - 1.2);
      targetFov = DEFAULT_GAMEPLAY_FOV;
      lerpSpeed = 5.4;
    } else {
      const followX = Math.max(-13, Math.min(13, ball.x * 0.42));
      const followZ = Math.max(-6, Math.min(6, ball.z * 0.30));
      const shotZoom = Math.min(5.0, Math.max(0, (ball.y - 1.2) * 1.3));
      targetPos.set(followX, 34.5 - shotZoom * 0.6, 49.5 + followZ * 0.5 - shotZoom);
      targetLook.set(followX * 1.05, 0.8 + ball.y * 0.25, followZ * 0.55 - 1.8);
      targetFov = DEFAULT_GAMEPLAY_FOV;
    }

    if ((inReplay || inCelebration || inPresentation) && transitionProgress < 1) {
      transitionProgress = Math.min(1, transitionProgress + dt / Math.max(0.15, transitionDuration));
      const eased = easeInOutCubic(transitionProgress);
      blendedPos.copy(transFromPos).lerp(targetPos, eased);
      blendedLook.copy(transFromLook).lerp(targetLook, eased);
      currentPos.copy(blendedPos);
      currentLook.copy(blendedLook);
      currentFov = transFromFov + (targetFov - transFromFov) * eased;
    } else {
      const alpha = Math.min(1, dt * lerpSpeed);
      currentPos.lerp(targetPos, alpha);
      currentLook.lerp(targetLook, alpha);
      currentFov += (targetFov - currentFov) * Math.min(1, dt * (inReplay ? 4.8 : 6.0));
    }

    if (Math.abs(camera.fov - currentFov) > 0.015) {
      camera.fov = currentFov;
      camera.updateProjectionMatrix();
    }

    let sx = 0;
    let sy = 0;
    if (shakeIntensity > 0.008) {
      sx = (Math.sin(elapsed * 57) * 0.6 + Math.cos(elapsed * 83) * 0.4) * shakeIntensity;
      sy = (Math.cos(elapsed * 64) * 0.6 + Math.sin(elapsed * 91) * 0.4) * shakeIntensity;
      shakeIntensity = Math.max(0, shakeIntensity - dt * 2.6);
    }

    camera.position.set(currentPos.x + sx, currentPos.y + sy, currentPos.z);
    camera.lookAt(currentLook.x, currentLook.y, currentLook.z);

    // Update cinematic post-process parameters during replay
    if (inReplay) {
      cinematicParams.focusDistance = Math.max(2.5, currentPos.distanceTo(focusPoint));
      const camMoveX = (currentPos.x - prevPos.x) + (currentLook.x - prevLook.x) * 0.5;
      const camMoveY = (currentPos.y - prevPos.y) + (currentLook.y - prevLook.y) * 0.5;
      const ballSpeed = replay.getReplayBallSpeed ? replay.getReplayBallSpeed() : 0;
      const isPaused = replay.isPaused ? replay.isPaused() : false;
      const panSpeed = Math.hypot(camMoveX, camMoveY) / Math.max(0.001, dt);
      const motionMag = isPaused
        ? 0
        : Math.min(1, panSpeed * 0.012 + Math.max(0, ballSpeed - 18) * 0.016);
      const dirLen = Math.hypot(camMoveX, camMoveY);
      if (dirLen > 0.001) {
        cinematicParams.motionX = (camMoveX / dirLen) * 0.014;
        cinematicParams.motionY = (camMoveY / dirLen) * 0.014;
      } else {
        const rv = replay.getReplayBallVel ? replay.getReplayBallVel() : { x: 1, y: 0 };
        const rLen = Math.hypot(rv.x, rv.y) || 1;
        cinematicParams.motionX = (rv.x / rLen) * 0.011;
        cinematicParams.motionY = (rv.y / rLen) * 0.008;
      }
      cinematicParams.motionStrength = motionMag * 0.55;
      cinematicParams.vignette = 0.24;
    } else {
      cinematicParams.aperture = 0;
      cinematicParams.motionStrength = 0;
      cinematicParams.vignette = 0;
    }
  }

  return {
    camera,
    triggerShake,
    toggleCameraMode,
    setCameraMode,
    resetReplayCameraState,
    getCameraMode: () => cameraMode,
    getCurrentFov: () => currentFov,
    getActiveReplayAngle: () => lastReplayAngle,
    getActiveCelebrationStage: () => lastCelebrationStage,
    getActivePresentationStage: () => lastPresentationStage,
    isTransitioning: () => transitionProgress < 1,
    getCinematicParams: () => cinematicParams,
    updateBroadcastCamera,
  };
}
