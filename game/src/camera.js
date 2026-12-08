import * as THREE from 'three';

export function createBroadcastCamera(aspect) {
  const camera = new THREE.PerspectiveCamera(42, aspect, 0.5, 360);
  camera.position.set(0, 34, 44);
  camera.lookAt(0, 0, 0);

  const currentPos = new THREE.Vector3(0, 34, 44);
  const currentLook = new THREE.Vector3(0, 0, 0);
  const targetPos = new THREE.Vector3();
  const targetLook = new THREE.Vector3();
  let shakeIntensity = 0;

  function triggerShake(amount) {
    shakeIntensity = Math.max(shakeIntensity, amount);
  }

  function updateBroadcastCamera(dt, elapsed, matchState, ball) {
    if (matchState.phase === 'TITLE') {
      // Sweeping cinematic stadium showcase framing both goals and active pitch
      const angle = elapsed * 0.16;
      targetPos.set(Math.sin(angle) * 16, 31, 45 + Math.cos(angle) * 4);
      targetLook.set(0, 1.2, -1);
    } else if (matchState.phase === 'GOAL_CELEBRATION') {
      const goalX = matchState.lastGoalSide === 'right' ? 32 : -32;
      targetPos.set(goalX * 0.65, 16.5, 23);
      targetLook.set(goalX, 2.2, ball.z * 0.35);
    } else if (matchState.phase === 'FULLTIME') {
      targetPos.set(0, 35, 48);
      targetLook.set(0, 1.0, -2);
    } else {
      // Classic broadcast tele camera: wide enough to frame BOTH goals, pitch areas, and passing lanes
      const followX = Math.max(-13, Math.min(13, ball.x * 0.42));
      const followZ = Math.max(-6, Math.min(6, ball.z * 0.30));
      const shotZoom = Math.min(5.0, Math.max(0, (ball.y - 1.2) * 1.3));
      targetPos.set(followX, 34.5 - shotZoom * 0.6, 49.5 + followZ * 0.5 - shotZoom);
      targetLook.set(followX * 1.05, 0.8 + ball.y * 0.25, followZ * 0.55 - 1.8);
    }

    const lerpRate = Math.min(1, dt * 4.5);
    currentPos.lerp(targetPos, lerpRate);
    currentLook.lerp(targetLook, lerpRate);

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
    updateBroadcastCamera,
  };
}
