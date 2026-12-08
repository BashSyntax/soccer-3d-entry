import * as THREE from 'three';

export function createBroadcastCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 360);
  camera.position.set(0, 34, 49);
  camera.lookAt(0, 0, 0);

  const currentPos = new THREE.Vector3(0, 34, 49);
  const currentLook = new THREE.Vector3(0, 0, 0);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  let shakeIntensity = 0;
  let cameraMode = 'tele'; // 'tele' | 'dynamic'

  function triggerShake(amount) {
    shakeIntensity = Math.max(shakeIntensity, amount);
  }

  function toggleCameraMode() {
    cameraMode = cameraMode === 'tele' ? 'dynamic' : 'tele';
    return cameraMode;
  }

  function updateBroadcastCamera(dt, elapsed, matchState, ball, players = [], replay = null) {
    let lerpSpeed = 4.6;

    if (matchState.phase === 'TITLE') {
      const angle = elapsed * 0.16;
      targetPos.set(Math.sin(angle) * 16, 31, 45 + Math.cos(angle) * 4);
      targetLook.set(0, 1.2, -1);
    } else if (matchState.phase === 'PREMATCH_INTRO') {
      const t = matchState.introProgress ?? 0;
      if (t < 0.5) {
        // Phase A: Sweeping Stadium Flyover Camera
        const p = t / 0.5;
        const flyAngle = -0.75 + p * 1.15;
        targetPos.set(Math.sin(flyAngle) * 42, 26 - p * 9, Math.cos(flyAngle) * 46);
        targetLook.set(0, 1.5, -2);
      } else {
        // Phase B: Cinematic Midfield Team Lineup Tracking Shot
        const p = (t - 0.5) / 0.5;
        targetPos.set(-14 + p * 28, 8.5, 19);
        targetLook.set(0, 1.8, -1);
      }
      lerpSpeed = 3.2;
    } else if (matchState.phase === 'GOAL_CELEBRATION') {
      const goalX = matchState.lastGoalSide === 'right' ? 32 : -32;
      const scorer = players.find((p) => p.id === matchState.lastGoalScorerId);
      const orbit = elapsed * 0.9;
      if (scorer && matchState.phaseTimer < 1.8) {
        // Celebration Hero Orbit Camera around the goalscorer
        targetPos.set(scorer.x + Math.sin(orbit) * 13, 10.5, scorer.z + Math.cos(orbit) * 13);
        targetLook.set(scorer.x, 1.7, scorer.z);
      } else {
        // Dramatic Goal Close-Up Camera
        targetPos.set(goalX * 0.68, 15.5, 22);
        targetLook.set(goalX, 2.2, ball.z * 0.35);
      }
      lerpSpeed = 4.0;
    } else if (matchState.phase === 'GOAL_REPLAY' && replay) {
      const angleMode = replay.getActiveCameraAngle();
      const rb = replay.getReplayBallPos();
      const rs = replay.getReplayScorerPos();
      const sideSign = matchState.lastGoalSide === 'right' ? 1 : -1;

      if (angleMode === 'broadcast') {
        // 1. Main Broadcast Angle
        const fx = Math.max(-14, Math.min(14, rb.x * 0.45));
        targetPos.set(fx, 33.5, 48.0);
        targetLook.set(fx * 1.06, 0.9, rb.z * 0.4 - 1.5);
      } else if (angleMode === 'behind_goal') {
        // 2. Behind-the-Goal Angle (watching the shot soar into the net)
        targetPos.set(sideSign * 42.5, 6.2, rb.z * 0.35 + 6.5);
        targetLook.set(rb.x * 0.55 + sideSign * 14, Math.max(1.4, rb.y), rb.z * 0.45);
      } else if (angleMode === 'sideline') {
        // 3. Side-Line Cinematic Low Tracking Angle
        targetPos.set(rb.x * 0.85, 5.4, 24.5);
        targetLook.set(rb.x, Math.max(1.2, rb.y), rb.z);
      } else if (angleMode === 'ball_close') {
        // 4. Close-Up Ball Tracking Angle
        targetPos.set(rb.x - sideSign * 8.5, Math.max(3.6, rb.y + 3.2), rb.z + 9.5);
        targetLook.set(rb.x, rb.y, rb.z);
      } else {
        // 5. Scorer Celebration Close-Up Orbit Angle
        const orbit = elapsed * 1.1;
        targetPos.set(rs.x + Math.sin(orbit) * 10.5, 7.2, rs.z + Math.cos(orbit) * 10.5);
        targetLook.set(rs.x, 1.7, rs.z);
      }
      lerpSpeed = 6.0;
    } else if (matchState.phase === 'FULLTIME') {
      targetPos.set(0, 35, 49);
      targetLook.set(0, 1.0, -2);
    } else if (cameraMode === 'dynamic') {
      // Dynamic Pro Close-Track Camera with smooth velocity lead
      const leadX = Math.max(-24, Math.min(24, ball.x * 0.72 + ball.vx * 0.14));
      const leadZ = Math.max(-10, Math.min(10, ball.z * 0.48));
      targetPos.set(leadX, 23.5, 34.5 + leadZ * 0.55);
      targetLook.set(leadX * 1.06, 1.1 + ball.y * 0.22, leadZ * 0.75 - 1.2);
      lerpSpeed = 5.4;
    } else {
      // Classic Tele Broadcast Camera framing BOTH goals, pitch areas, and passing lanes
      const followX = Math.max(-13, Math.min(13, ball.x * 0.42));
      const followZ = Math.max(-6, Math.min(6, ball.z * 0.30));
      const shotZoom = Math.min(5.0, Math.max(0, (ball.y - 1.2) * 1.3));
      targetPos.set(followX, 34.5 - shotZoom * 0.6, 49.5 + followZ * 0.5 - shotZoom);
      targetLook.set(followX * 1.05, 0.8 + ball.y * 0.25, followZ * 0.55 - 1.8);
    }

    const alpha = Math.min(1, dt * lerpSpeed);
    currentPos.lerp(targetPos, alpha);
    currentLook.lerp(targetLook, alpha);

    let sx = 0;
    let sy = 0;
    if (shakeIntensity > 0.01) {
      sx = (Math.sin(elapsed * 57) * 0.6 + Math.cos(elapsed * 83) * 0.4) * shakeIntensity;
      sy = (Math.cos(elapsed * 64) * 0.6 + Math.sin(elapsed * 91) * 0.4) * shakeIntensity;
      shakeIntensity = Math.max(0, shakeIntensity - dt * 2.4);
    }

    camera.position.set(currentPos.x + sx, currentPos.y + sy, currentPos.z);
    camera.lookAt(currentLook.x, currentLook.y, currentLook.z);
  }

  return {
    camera,
    triggerShake,
    toggleCameraMode,
    getCameraMode: () => cameraMode,
    updateBroadcastCamera,
  };
}
