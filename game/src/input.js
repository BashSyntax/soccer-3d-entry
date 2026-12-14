import * as THREE from 'three';

export function createInputController(canvas, camera) {
  const keys = new Set();
  const raycaster = new THREE.Raycaster();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const mouseNdc = new THREE.Vector2(0, 0);
  const pointerWorld = new THREE.Vector3(0, 0, 0);

  let passQueued = false;
  let crossQueued = false;
  let pressQueued = false;
  let switchQueued = false;
  let feintQueued = false;
  let cameraToggleQueued = false;
  let replayCamQueued = false;
  let replayAgainQueued = false;
  let replayPauseQueued = false;
  let replaySlowMoQueued = false;
  let skipQueued = false;
  let shotCharging = false;
  let shotCharge = 0;
  let shotReleasedPower = 0;

  function clearHeldInput() {
    keys.clear();
    shotCharging = false;
    shotCharge = 0;
    shotReleasedPower = 0;
  }

  window.addEventListener('keydown', (e) => {
    const code = e.code;
    keys.add(code);
    if (code === 'KeyJ' || code === 'Space') {
      passQueued = true;
      skipQueued = true;
    }
    if (code === 'KeyX') {
      crossQueued = true;
    }
    if (code === 'KeyC') {
      cameraToggleQueued = true;
    }
    if (code === 'KeyV') {
      replayCamQueued = true;
    }
    if (code === 'KeyR') {
      replayAgainQueued = true;
    }
    if (code === 'KeyP') {
      replayPauseQueued = true;
    }
    if (code === 'KeyM') {
      replaySlowMoQueued = true;
    }
    if (code === 'Enter' || code === 'Escape') {
      skipQueued = true;
    }
    if (code === 'KeyK') {
      shotCharging = true;
    }
    if (code === 'KeyE' || code === 'KeyL') {
      pressQueued = true;
    }
    if (code === 'KeyQ') {
      switchQueued = true;
    }
    if (code === 'KeyF') {
      feintQueued = true;
    }
  });

  window.addEventListener('keyup', (e) => {
    const code = e.code;
    keys.delete(code);
    if (code === 'KeyK' && shotCharging) {
      shotCharging = false;
      shotReleasedPower = Math.max(0.22, shotCharge);
      shotCharge = 0;
    }
  });

  // Browsers may not deliver keyup/mouseup when focus moves to another tab or
  // the OS. Clear held input to avoid a stuck sprint, movement, or shot charge.
  window.addEventListener('blur', clearHeldInput);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearHeldInput();
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouseNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouseNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
  });

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 0) {
      passQueued = true;
    } else if (e.button === 2) {
      shotCharging = true;
    }
  });

  canvas.addEventListener('mouseup', (e) => {
    if (e.button === 2 && shotCharging) {
      shotCharging = false;
      shotReleasedPower = Math.max(0.24, shotCharge);
      shotCharge = 0;
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  function sample(dt) {
    raycaster.setFromCamera(mouseNdc, camera);
    raycaster.ray.intersectPlane(groundPlane, pointerWorld);

    let moveX = 0;
    let moveZ = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) moveZ -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) moveZ += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) moveX -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) moveX += 1;
    const len = Math.hypot(moveX, moveZ);
    if (len > 1) {
      moveX /= len;
      moveZ /= len;
    }

    if (shotCharging) {
      shotCharge = Math.min(1, shotCharge + dt * 1.45);
    }

    const out = {
      moveX,
      moveZ,
      sprint: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      pressingHeld: keys.has('KeyE') || keys.has('KeyL'),
      passPressed: passQueued,
      crossPressed: crossQueued,
      pressPressed: pressQueued,
      switchPressed: switchQueued,
      feintPressed: feintQueued,
      cameraTogglePressed: cameraToggleQueued,
      replayCamPressed: replayCamQueued,
      replayAgainPressed: replayAgainQueued,
      replayPausePressed: replayPauseQueued,
      replaySlowMoPressed: replaySlowMoQueued,
      skipPressed: skipQueued,
      shotCharging,
      shotCharge,
      shotReleasedPower,
      pointerWorld: { x: pointerWorld.x, z: pointerWorld.z },
    };

    passQueued = false;
    crossQueued = false;
    pressQueued = false;
    switchQueued = false;
    feintQueued = false;
    cameraToggleQueued = false;
    replayCamQueued = false;
    replayAgainQueued = false;
    replayPauseQueued = false;
    replaySlowMoQueued = false;
    skipQueued = false;
    shotReleasedPower = 0;
    return out;
  }

  return { sample };
}
