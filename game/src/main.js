import * as THREE from 'three';
import { PHYSICS } from './config.js';
import { buildStadium } from './stadium.js';
import { createBall } from './ball.js';
import { createBroadcastCamera } from './camera.js';
import { createMatchAudio } from './audio.js';
import { createInputController } from './input.js';
import { createMatchEngine } from './match.js';
import { createHudController } from './hud.js';

async function loadShaderText(path) {
  const res = await fetch(path);
  return res.text();
}

async function bootstrapStrikerDome() {
  const canvas = document.getElementById('stadium-canvas');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#0c1e34', 0.0046);

  // Stadium floodlights & atmospheric fill lighting
  const hemiLight = new THREE.HemisphereLight('#c4e0ff', '#163d24', 0.92);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff6e5', 1.65);
  keyLight.position.set(28, 46, 30);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -46;
  keyLight.shadow.camera.right = 46;
  keyLight.shadow.camera.top = 36;
  keyLight.shadow.camera.bottom = -36;
  keyLight.shadow.camera.near = 10;
  keyLight.shadow.camera.far = 120;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight('#84c8ff', 0.55);
  rimLight.position.set(-34, 28, -28);
  scene.add(rimLight);

  const [vert, frag] = await Promise.all([
    loadShaderText('./src/shaders/atmosphere.vert'),
    loadShaderText('./src/shaders/atmosphere.frag'),
  ]);

  const stadium = buildStadium(scene, { vert, frag });
  const ball = createBall(scene);
  const cameraRig = createBroadcastCamera(window.innerWidth / window.innerHeight);
  const audio = createMatchAudio();
  const inputController = createInputController(canvas, cameraRig.camera);
  const match = createMatchEngine(scene, stadium, ball, audio, cameraRig);
  const hud = createHudController();

  // Wire UI buttons
  document.getElementById('btn-kickoff')?.addEventListener('click', () => {
    match.startNewMatch();
  });
  document.getElementById('btn-rematch')?.addEventListener('click', () => {
    match.startNewMatch();
  });
  const soundBtn = document.getElementById('btn-sound');
  soundBtn?.addEventListener('click', () => {
    audio.setEnabled(!audio.isEnabled());
    soundBtn.textContent = `AUDIO: ${audio.isEnabled() ? 'ON' : 'OFF'}`;
  });

  window.addEventListener('resize', () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    cameraRig.camera.aspect = w / h;
    cameraRig.camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });

  // Expose clean debug / playtest handle for live verification
  window.__STRIKER_DOME__ = {
    match,
    ball,
    stadium,
    cameraRig,
    hud,
    renderer,
    scene,
  };

  let lastTime = performance.now();
  let accumulator = 0;
  let elapsed = 0;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    accumulator += dt;

    let latestInput = null;
    while (accumulator >= PHYSICS.fixedDt) {
      latestInput = inputController.sample(PHYSICS.fixedDt);
      elapsed += PHYSICS.fixedDt;
      match.step(PHYSICS.fixedDt, latestInput);
      stadium.updateStadium(PHYSICS.fixedDt, elapsed);
      cameraRig.updateBroadcastCamera(PHYSICS.fixedDt, elapsed, match.state, ball);
      accumulator -= PHYSICS.fixedDt;
    }

    hud.updateHud(match.state, match.players, ball, latestInput);
    renderer.render(scene, cameraRig.camera);
  }

  requestAnimationFrame(frame);
}

bootstrapStrikerDome();
