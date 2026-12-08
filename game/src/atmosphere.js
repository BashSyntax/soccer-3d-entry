import * as THREE from 'three';
import { createSeededRng } from './random.js';

export const WEATHER_PRESETS = {
  night: {
    id: 'night',
    label: 'NIGHT FLOODLIGHTS',
    skyTop: '#061124',
    skyHorizon: '#132c4f',
    skyGlow: '#3ca2ff',
    fogColor: '#0c1e34',
    fogDensity: 0.0044,
    keyColor: '#fff6e5',
    keyIntensity: 1.65,
    hemiSky: '#c4e0ff',
    hemiGround: '#163d24',
    hemiIntensity: 0.92,
    rain: false,
    turfDragBonus: 1.0,
  },
  sunset: {
    id: 'sunset',
    label: 'GOLDEN SUNSET',
    skyTop: '#1b1d4a',
    skyHorizon: '#c95c38',
    skyGlow: '#ffae42',
    fogColor: '#2d2336',
    fogDensity: 0.0038,
    keyColor: '#ffd49b',
    keyIntensity: 1.85,
    hemiSky: '#ffcaa0',
    hemiGround: '#243a20',
    hemiIntensity: 0.98,
    rain: false,
    turfDragBonus: 1.0,
  },
  rain: {
    id: 'rain',
    label: 'STORMY RAIN',
    skyTop: '#0b1520',
    skyHorizon: '#1c2f40',
    skyGlow: '#6aa4c8',
    fogColor: '#132230',
    fogDensity: 0.0068,
    keyColor: '#dbeeff',
    keyIntensity: 1.35,
    hemiSky: '#98b8d0',
    hemiGround: '#113022',
    hemiIntensity: 0.85,
    rain: true,
    turfDragBonus: 1.006,
  },
};

export function createAtmosphereSystem(scene, lights, skyDome) {
  const rng = createSeededRng(20261211);
  let currentWeatherId = 'night';
  let flashEnergy = 0;

  // 3D Instanced Raindrop Streaks (active during STORMY RAIN weather)
  const rainCount = 420;
  const rainGeo = new THREE.BoxGeometry(0.035, 1.35, 0.035);
  const rainMat = new THREE.MeshBasicMaterial({
    color: '#b8dcff',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const rainMesh = new THREE.InstancedMesh(rainGeo, rainMat, rainCount);
  rainMesh.visible = false;
  scene.add(rainMesh);

  const drops = Array.from({ length: rainCount }, () => ({
    x: rng.range(-46, 46),
    y: rng.range(1, 32),
    z: rng.range(-32, 32),
    speed: rng.range(26, 36),
  }));

  // 3D Turf Kick-Spray / Tackle Dust Particles
  const sprayCount = 48;
  const sprayGeo = new THREE.SphereGeometry(0.11, 5, 5);
  const sprayMat = new THREE.MeshBasicMaterial({ color: '#6ee08e', transparent: true, opacity: 0.72 });
  const sprayMesh = new THREE.InstancedMesh(sprayGeo, sprayMat, sprayCount);
  scene.add(sprayMesh);

  const sprays = Array.from({ length: sprayCount }, () => ({
    x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, life: 0,
  }));
  let sprayCursor = 0;

  // Stadium PA Announcement & Event Toast Queue
  const toasts = [];
  const dummy = new THREE.Object3D();

  function setWeather(weatherId) {
    const w = WEATHER_PRESETS[weatherId] ?? WEATHER_PRESETS.night;
    currentWeatherId = w.id;

    if (scene.fog) {
      scene.fog.color.set(w.fogColor);
      scene.fog.density = w.fogDensity;
    }
    if (lights.keyLight) {
      lights.keyLight.color.set(w.keyColor);
      lights.keyLight.intensity = w.keyIntensity;
    }
    if (lights.hemiLight) {
      lights.hemiLight.color.set(w.hemiSky);
      lights.hemiLight.groundColor.set(w.hemiGround);
      lights.hemiLight.intensity = w.hemiIntensity;
    }
    if (skyDome?.material?.uniforms) {
      skyDome.material.uniforms.uTopColor.value.set(w.skyTop);
      skyDome.material.uniforms.uHorizonColor.value.set(w.skyHorizon);
      skyDome.material.uniforms.uGlowColor.value.set(w.skyGlow);
    }
    rainMesh.visible = w.rain;
  }

  function spawnTurfSpray(x, z, count = 8, isPowerShot = false) {
    sprayMat.color.set(isPowerShot ? '#ffe484' : '#6ee08e');
    for (let i = 0; i < count; i++) {
      const p = sprays[sprayCursor];
      sprayCursor = (sprayCursor + 1) % sprayCount;
      const a = rng.range(0, Math.PI * 2);
      const spd = rng.range(2.2, isPowerShot ? 8.5 : 5.2);
      p.x = x;
      p.y = 0.14;
      p.z = z;
      p.vx = Math.cos(a) * spd;
      p.vy = rng.range(2.4, 5.8);
      p.vz = Math.sin(a) * spd;
      p.life = rng.range(0.32, 0.58);
    }
  }

  function triggerGoalLightFlash() {
    flashEnergy = 1.0;
  }

  function pushAnnouncement(kicker, message, duration = 3.2) {
    toasts.unshift({ kicker, message, timeLeft: duration });
    if (toasts.length > 3) toasts.pop();
  }

  function updateAtmosphere(dt) {
    const w = WEATHER_PRESETS[currentWeatherId] ?? WEATHER_PRESETS.night;

    // Dynamic stadium floodlight flash on goal
    if (flashEnergy > 0.01 && lights.keyLight) {
      flashEnergy = Math.max(0, flashEnergy - dt * 1.4);
      const pulse = Math.sin(flashEnergy * Math.PI * 6) * 0.45 * flashEnergy;
      lights.keyLight.intensity = w.keyIntensity + Math.max(0, pulse);
    }

    // Animate 3D Rain streaks
    if (rainMesh.visible) {
      for (let i = 0; i < rainCount; i++) {
        const d = drops[i];
        d.y -= d.speed * dt;
        d.x -= 2.4 * dt;
        if (d.y < 0.2) {
          d.y = 30;
          d.x = rng.range(-46, 46);
          d.z = rng.range(-32, 32);
        }
        dummy.position.set(d.x, d.y, d.z);
        dummy.rotation.set(0, 0, 0.09);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        rainMesh.setMatrixAt(i, dummy.matrix);
      }
      rainMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate turf kick/tackle spray particles
    for (let i = 0; i < sprayCount; i++) {
      const p = sprays[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= 14 * dt;
        p.x += p.vx * dt;
        p.y = Math.max(0.06, p.y + p.vy * dt);
        p.z += p.vz * dt;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(Math.max(0.01, p.life * 2.1));
      } else {
        dummy.position.set(0, -20, 0);
        dummy.scale.setScalar(0.001);
      }
      dummy.updateMatrix();
      sprayMesh.setMatrixAt(i, dummy.matrix);
    }
    sprayMesh.instanceMatrix.needsUpdate = true;

    // Tick announcements
    for (let i = toasts.length - 1; i >= 0; i--) {
      toasts[i].timeLeft -= dt;
      if (toasts[i].timeLeft <= 0) toasts.splice(i, 1);
    }
  }

  return {
    setWeather,
    getWeatherId: () => currentWeatherId,
    getCurrentWeather: () => WEATHER_PRESETS[currentWeatherId] ?? WEATHER_PRESETS.night,
    spawnTurfSpray,
    triggerGoalLightFlash,
    pushAnnouncement,
    getActiveAnnouncement: () => toasts[0] ?? null,
    updateAtmosphere,
  };
}
