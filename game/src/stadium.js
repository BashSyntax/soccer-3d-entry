import * as THREE from 'three';
import { PITCH } from './config.js';
import { createAdboardTexture, createPitchTexture } from './textures.js';
import { createSeededRng } from './random.js';
import { createCrowdSystem, CROWD_QUALITY } from './crowd.js';

function createSkyDome(vertSrc, fragSrc) {
  const geo = new THREE.SphereGeometry(220, 32, 20);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTopColor: { value: new THREE.Color('#061124') },
      uHorizonColor: { value: new THREE.Color('#132c4f') },
      uGlowColor: { value: new THREE.Color('#3ca2ff') },
    },
    vertexShader: vertSrc,
    fragmentShader: fragSrc,
  });
  return new THREE.Mesh(geo, mat);
}

function createGoalAssembly(side) {
  const group = new THREE.Group();
  const xSign = side === 'left' ? -1 : 1;
  const xLine = xSign * PITCH.halfLength;
  const gw = PITCH.goalWidth;
  const gh = PITCH.goalHeight;
  const gd = PITCH.goalDepth;

  const postMat = new THREE.MeshStandardMaterial({
    color: '#f2f6fa',
    metalness: 0.45,
    roughness: 0.25,
  });

  const postR = 0.11;
  const postGeo = new THREE.CylinderGeometry(postR, postR, gh, 12);
  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(xLine, gh / 2, -gw / 2);
  leftPost.castShadow = true;

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(xLine, gh / 2, gw / 2);
  rightPost.castShadow = true;

  const barGeo = new THREE.CylinderGeometry(postR, postR, gw + postR * 2, 12);
  barGeo.rotateX(Math.PI / 2);
  const crossbar = new THREE.Mesh(barGeo, postMat);
  crossbar.position.set(xLine, gh, 0);
  crossbar.castShadow = true;

  // Back stanchions
  const backX = xLine + xSign * gd;
  const backPostGeo = new THREE.CylinderGeometry(0.07, 0.07, gh * 0.92, 8);
  const backL = new THREE.Mesh(backPostGeo, postMat);
  backL.position.set(backX, gh * 0.46, -gw / 2);
  const backR = new THREE.Mesh(backPostGeo, postMat);
  backR.position.set(backX, gh * 0.46, gw / 2);

  // Translucent deformable back net mesh
  const netMat = new THREE.MeshBasicMaterial({
    color: '#e8f3ff',
    wireframe: true,
    transparent: true,
    opacity: 0.42,
  });
  const backNetGeo = new THREE.PlaneGeometry(gw, gh, 16, 8);
  backNetGeo.rotateY(Math.PI / 2);
  const backNet = new THREE.Mesh(backNetGeo, netMat);
  backNet.position.set(backX, gh / 2, 0);

  const topNetGeo = new THREE.PlaneGeometry(gd, gw, 6, 16);
  topNetGeo.rotateX(Math.PI / 2);
  const topNet = new THREE.Mesh(topNetGeo, netMat);
  topNet.position.set(xLine + xSign * (gd / 2), gh, 0);

  const sideNetGeo = new THREE.PlaneGeometry(gd, gh, 6, 8);
  const sideNetL = new THREE.Mesh(sideNetGeo, netMat);
  sideNetL.position.set(xLine + xSign * (gd / 2), gh / 2, -gw / 2);
  const sideNetR = new THREE.Mesh(sideNetGeo, netMat);
  sideNetR.position.set(xLine + xSign * (gd / 2), gh / 2, gw / 2);

  // Store original net vertex X positions for ripple deformation on goal
  const netBasePos = Float32Array.from(backNetGeo.attributes.position.array);

  group.add(leftPost, rightPost, crossbar, backL, backR, backNet, topNet, sideNetL, sideNetR);

  return {
    group,
    side,
    xSign,
    backNetGeo,
    netBasePos,
    rippleEnergy: 0,
    rippleImpactZ: 0,
    rippleImpactY: gh * 0.5,
  };
}

function createFloodlightTower(x, z) {
  const tower = new THREE.Group();
  tower.position.set(x, 0, z);

  const poleMat = new THREE.MeshStandardMaterial({ color: '#2b394a', metalness: 0.65, roughness: 0.4 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, 26, 10), poleMat);
  pole.position.y = 13;
  tower.add(pole);

  const headGroup = new THREE.Group();
  headGroup.position.y = 26;
  headGroup.lookAt(0, 0, 0);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 0.5), poleMat);
  headGroup.add(frame);

  const lampMat = new THREE.MeshBasicMaterial({ color: '#fff8e2' });
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.6), lampMat);
  lamp.position.z = 0.28;
  headGroup.add(lamp);

  // Soft volumetric light cone
  const coneGeo = new THREE.ConeGeometry(16, 36, 16, 1, true);
  coneGeo.translate(0, -18, 0);
  coneGeo.rotateX(-Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: '#d8ecff',
    transparent: true,
    opacity: 0.045,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const cone = new THREE.Mesh(coneGeo, coneMat);
  cone.position.z = 0.5;
  headGroup.add(cone);

  tower.add(headGroup);
  return { tower, lampMat, coneMat };
}

function createJumbotronCanvas() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return { canvas, ctx, texture };
}

export function buildStadium(scene, shaders) {
  const rng = createSeededRng(20261208);

  let skyDome = null;
  if (shaders?.vert && shaders?.frag) {
    skyDome = createSkyDome(shaders.vert, shaders.frag);
    scene.add(skyDome);
  }

  // Outer stadium dark-emerald turf apron
  const apronGeo = new THREE.PlaneGeometry(130, 96);
  apronGeo.rotateX(-Math.PI / 2);
  const apronMat = new THREE.MeshStandardMaterial({ color: '#114424', roughness: 0.92, metalness: 0.02 });
  const apron = new THREE.Mesh(apronGeo, apronMat);
  apron.position.y = -0.04;
  apron.receiveShadow = true;
  scene.add(apron);

  // Regulation grass pitch with crisp white markings
  const padX = (96 / (2048 - 192)) * PITCH.length;
  const padZ = (82 / (1310 - 164)) * PITCH.width;
  const pitchGeo = new THREE.PlaneGeometry(PITCH.length + padX * 2, PITCH.width + padZ * 2);
  pitchGeo.rotateX(-Math.PI / 2);
  const pitchMat = new THREE.MeshStandardMaterial({
    map: createPitchTexture(),
    roughness: 0.86,
    metalness: 0.02,
  });
  const pitchMesh = new THREE.Mesh(pitchGeo, pitchMat);
  pitchMesh.receiveShadow = true;
  scene.add(pitchMesh);

  // Perimeter LED adboards (animated scroll + event-driven emissive pulse)
  const adTexture = createAdboardTexture();
  const adMat = new THREE.MeshStandardMaterial({
    map: adTexture,
    roughness: 0.38,
    metalness: 0.1,
    emissive: new THREE.Color('#22384c'),
    emissiveIntensity: 0.5,
  });

  const northBoard = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 10, 1.35, 0.35), adMat);
  northBoard.position.set(0, 0.68, -PITCH.halfWidth - 4.4);
  scene.add(northBoard);

  const southBoard = northBoard.clone();
  southBoard.position.z = PITCH.halfWidth + 4.4;
  scene.add(southBoard);

  const westBoard = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.35, PITCH.width + 6), adMat);
  westBoard.position.set(-PITCH.halfLength - 5.2, 0.68, 0);
  scene.add(westBoard);

  const eastBoard = westBoard.clone();
  eastBoard.position.x = PITCH.halfLength + 5.2;
  scene.add(eastBoard);

  // Two detailed 3D goals with deformable nets
  const leftGoal = createGoalAssembly('left');
  const rightGoal = createGoalAssembly('right');
  scene.add(leftGoal.group, rightGoal.group);

  // Corner flags
  const flags = [];
  const flagCorners = [
    [-PITCH.halfLength, -PITCH.halfWidth],
    [PITCH.halfLength, -PITCH.halfWidth],
    [-PITCH.halfLength, PITCH.halfWidth],
    [PITCH.halfLength, PITCH.halfWidth],
  ];
  const flagPoleMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.4 });
  const flagClothMat = new THREE.MeshStandardMaterial({ color: '#ffca3a', side: THREE.DoubleSide, roughness: 0.6 });
  for (const [fx, fz] of flagCorners) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.7, 6), flagPoleMat);
    pole.position.set(fx, 0.85, fz);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(0.65, 0.42), flagClothMat);
    cloth.position.set(fx + 0.32, 1.48, fz);
    scene.add(pole, cloth);
    flags.push(cloth);
  }

  // Tiered 3D stadium stands
  const standMat = new THREE.MeshStandardMaterial({ color: '#1b2838', roughness: 0.85, metalness: 0.1 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#27384d', roughness: 0.6, metalness: 0.35 });
  const tiers = 5;

  for (let t = 0; t < tiers; t++) {
    const h = 1.45;
    const y = 0.72 + t * 1.25;
    const step = t * 1.85;

    // North stand (top of broadcast camera view — most prominent!)
    const nTier = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 14, h, 2.0), standMat);
    nTier.position.set(0, y, -PITCH.halfWidth - 7.0 - step);
    nTier.receiveShadow = true;
    scene.add(nTier);

    // West & East stands behind each goal
    const wTier = new THREE.Mesh(new THREE.BoxGeometry(2.0, h, PITCH.width + 10), standMat);
    wTier.position.set(-PITCH.halfLength - 7.8 - step, y, 0);
    scene.add(wTier);

    const eTier = new THREE.Mesh(new THREE.BoxGeometry(2.0, h, PITCH.width + 10), standMat);
    eTier.position.set(PITCH.halfLength + 7.8 + step, y, 0);
    scene.add(eTier);
  }

  // Stadium canopy roofs over North, West, and East stands
  const northRoof = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length + 18, 0.6, 11), roofMat);
  northRoof.position.set(0, 12.2, -PITCH.halfWidth - 13.5);
  northRoof.rotation.x = 0.14;
  scene.add(northRoof);

  // Tactile 3D Pass Lane Indicator Line (visible when player has a pass target)
  const passLineGeo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0, 0.08, 0),
  ]);
  const passLineMat = new THREE.LineBasicMaterial({
    color: '#5ef2a8',
    transparent: true,
    opacity: 0.78,
  });
  const passLine = new THREE.Line(passLineGeo, passLineMat);
  passLine.visible = false;
  scene.add(passLine);

  // 3D Parabolic Rising-Shot Aim Preview Arc (visible while charging shot)
  const shotArcPoints = Array.from({ length: 16 }, () => new THREE.Vector3(0, 0.1, 0));
  const shotArcGeo = new THREE.BufferGeometry().setFromPoints(shotArcPoints);
  const shotArcMat = new THREE.LineBasicMaterial({
    color: '#ffca3a',
    transparent: true,
    opacity: 0.92,
  });
  const shotArcLine = new THREE.Line(shotArcGeo, shotArcMat);
  shotArcLine.visible = false;
  scene.add(shotArcLine);

  // Team technical dugouts on the north touchline
  const dugoutMat = new THREE.MeshStandardMaterial({ color: '#1b2b3d', roughness: 0.5, metalness: 0.3 });
  for (const dx of [-13, 13]) {
    const shelter = new THREE.Mesh(new THREE.BoxGeometry(7.5, 2.2, 2.2), dugoutMat);
    shelter.position.set(dx, 1.1, -PITCH.halfWidth - 2.6);
    scene.add(shelter);
  }

  // Stadium fascia banners along North, West, and East stands (dynamically team-colored)
  const homeBannerMat = new THREE.MeshStandardMaterial({
    color: '#f5b324',
    emissive: '#3a2805',
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });
  const awayBannerMat = new THREE.MeshStandardMaterial({
    color: '#29d3f2',
    emissive: '#083242',
    emissiveIntensity: 0.45,
    roughness: 0.5,
  });

  const northHomeBanner = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length * 0.48, 0.72, 0.25), homeBannerMat);
  northHomeBanner.position.set(-PITCH.halfLength * 0.5, 7.6, -PITCH.halfWidth - 6.1);
  scene.add(northHomeBanner);

  const northAwayBanner = new THREE.Mesh(new THREE.BoxGeometry(PITCH.length * 0.48, 0.72, 0.25), awayBannerMat);
  northAwayBanner.position.set(PITCH.halfLength * 0.5, 7.6, -PITCH.halfWidth - 6.1);
  scene.add(northAwayBanner);

  const westBanner = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.72, PITCH.width + 6), homeBannerMat);
  westBanner.position.set(-PITCH.halfLength - 6.9, 7.6, 0);
  scene.add(westBanner);

  const eastBanner = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.72, PITCH.width + 6), awayBannerMat);
  eastBanner.position.set(PITCH.halfLength + 6.9, 7.6, 0);
  scene.add(eastBanner);

  // Instanced fluttering team flags along stadium canopy & concourse (1 draw call!)
  const roofFlagCount = 24;
  const roofFlagGeo = new THREE.PlaneGeometry(1.4, 0.85);
  roofFlagGeo.translate(0.7, 0, 0);
  const roofFlagMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const roofFlagsMesh = new THREE.InstancedMesh(roofFlagGeo, roofFlagMat, roofFlagCount);
  const roofFlagSlots = [];
  const roofDummy = new THREE.Object3D();
  for (let i = 0; i < roofFlagCount; i++) {
    const frac = i / (roofFlagCount - 1);
    const fx = -PITCH.halfLength - 6 + frac * (PITCH.length + 12);
    const fz = -PITCH.halfWidth - 8.4;
    const isHome = i < roofFlagCount / 2;
    roofFlagSlots.push({ x: fx, y: 12.6, z: fz, phase: i * 0.55, isHome });
    roofFlagsMesh.setColorAt(i, new THREE.Color(isHome ? '#f5b324' : '#29d3f2'));
  }
  if (roofFlagsMesh.instanceColor) roofFlagsMesh.instanceColor.needsUpdate = true;
  scene.add(roofFlagsMesh);

  // Two animated 3D Stadium Jumbotron Video Screens (West & East ends, shared CanvasTexture)
  const jumbotron = createJumbotronCanvas();
  const screenMat = new THREE.MeshBasicMaterial({
    map: jumbotron?.texture ?? null,
    color: jumbotron ? '#ffffff' : '#10243d',
  });
  const screenFrameMat = new THREE.MeshStandardMaterial({ color: '#111b28', roughness: 0.4, metalness: 0.5 });
  for (const side of [-1, 1]) {
    const jGroup = new THREE.Group();
    jGroup.position.set(side * (PITCH.halfLength + 17.5), 14.5, 0);
    jGroup.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(16.8, 6.8, 0.7), screenFrameMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(15.6, 5.8), screenMat);
    face.position.z = 0.38;
    jGroup.add(frame, face);
    scene.add(jGroup);
  }

  // Optimized LOD Instanced Crowd System (MultiMeshInstance3D equivalent in Three.js)
  const crowd = createCrowdSystem(scene, { rng });

  // Four dynamic floodlight towers
  const floodlights = [
    createFloodlightTower(-PITCH.halfLength - 13, -PITCH.halfWidth - 13),
    createFloodlightTower(PITCH.halfLength + 13, -PITCH.halfWidth - 13),
    createFloodlightTower(-PITCH.halfLength - 13, PITCH.halfWidth + 13),
    createFloodlightTower(PITCH.halfLength + 13, PITCH.halfWidth + 13),
  ];
  for (const fl of floodlights) scene.add(fl.tower);

  // Goal celebration confetti particles
  const confettiCount = 180;
  const confettiGeo = new THREE.PlaneGeometry(0.36, 0.22);
  const confettiMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  const confettiMesh = new THREE.InstancedMesh(confettiGeo, confettiMat, confettiCount);
  confettiMesh.visible = false;
  scene.add(confettiMesh);

  const confettiParticles = Array.from({ length: confettiCount }, () => ({
    x: 0, y: -10, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, life: 0,
  }));
  const dummy = new THREE.Object3D();

  // Dynamic stadium LED / Jumbotron / Light-show state
  let ledFlashTimer = 0;
  let ledFlashColor = new THREE.Color('#ffca3a');
  let lightShowTimer = 0;
  let screenAccum = 0;
  let screenBannerText = '';
  let screenBannerSub = '';
  let screenBannerTimer = 0;
  let screenBannerAccent = '#ffca3a';
  let lastHomeHex = '#f5b324';
  let lastAwayHex = '#29d3f2';

  function setClubColors(homeHex, awayHex) {
    if (!homeHex || !awayHex) return;
    if (homeHex === lastHomeHex && awayHex === lastAwayHex) return;
    lastHomeHex = homeHex;
    lastAwayHex = awayHex;
    homeBannerMat.color.set(homeHex);
    awayBannerMat.color.set(awayHex);
    crowd.setTeams(homeHex, awayHex);
    for (let i = 0; i < roofFlagCount; i++) {
      roofFlagsMesh.setColorAt(i, new THREE.Color(roofFlagSlots[i].isHome ? homeHex : awayHex));
    }
    if (roofFlagsMesh.instanceColor) roofFlagsMesh.instanceColor.needsUpdate = true;
  }

  function triggerStadiumEvent(type, payload = {}) {
    crowd.react(type, payload);
    if (type === 'goal' || type === 'match_winner') {
      ledFlashTimer = type === 'match_winner' ? 4.5 : 3.2;
      lightShowTimer = type === 'match_winner' ? 5.0 : 3.6;
      const col = payload.team === 'away' ? lastAwayHex : lastHomeHex;
      ledFlashColor.set(col);
      screenBannerText = type === 'match_winner' ? 'MATCH WINNER!' : 'GOAL!';
      screenBannerSub = payload.scorerName || (payload.team === 'away' ? 'AWAY GOAL' : 'HOME GOAL');
      screenBannerAccent = col;
      screenBannerTimer = 4.2;
    } else if (type === 'spectacular_save') {
      ledFlashTimer = 2.0;
      ledFlashColor.set('#42e8ff');
      screenBannerText = 'SPECTACULAR SAVE!';
      screenBannerSub = payload.gkName || 'WORLD CLASS STOP';
      screenBannerAccent = '#42e8ff';
      screenBannerTimer = 2.8;
    } else if (type === 'penalty') {
      ledFlashTimer = 2.4;
      ledFlashColor.set('#ffca3a');
      screenBannerText = 'PENALTY!';
      screenBannerSub = 'SPOT KICK AWARDED';
      screenBannerAccent = '#ffca3a';
      screenBannerTimer = 3.2;
    } else if (type === 'red_card') {
      ledFlashTimer = 2.4;
      ledFlashColor.set('#ff3b4e');
      screenBannerText = 'RED CARD!';
      screenBannerSub = 'PLAYER SENT OFF';
      screenBannerAccent = '#ff3b4e';
      screenBannerTimer = 3.2;
    } else if (type === 'fulltime') {
      lightShowTimer = 4.0;
      screenBannerText = 'FULL TIME';
      screenBannerSub = payload.summary || 'STRIKER DOME';
      screenBannerAccent = '#ffca3a';
      screenBannerTimer = 6.0;
    }
  }

  function redrawJumbotron(ctxInfo, elapsed) {
    if (!jumbotron) return;
    const { ctx, canvas, texture } = jumbotron;
    const w = canvas.width;
    const h = canvas.height;

    ctx.fillStyle = '#081322';
    ctx.fillRect(0, 0, w, h);

    // Animated accent scanline bar
    const barColor = screenBannerTimer > 0 ? screenBannerAccent : '#ffca3a';
    ctx.fillStyle = barColor;
    ctx.fillRect(0, 0, w, 8);
    ctx.fillRect(0, h - 8, w, 8);

    if (screenBannerTimer > 0) {
      const pulse = 0.22 + Math.abs(Math.sin(elapsed * 7)) * 0.22;
      ctx.fillStyle = barColor;
      ctx.globalAlpha = pulse;
      ctx.fillRect(0, 8, w, h - 16);
      ctx.globalAlpha = 1;

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 54px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(screenBannerText, w / 2, h * 0.44);

      ctx.fillStyle = '#ffe891';
      ctx.font = '800 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(screenBannerSub.slice(0, 28), w / 2, h * 0.74);
    } else {
      const hCode = ctxInfo?.homeCode ?? 'SOL';
      const aCode = ctxInfo?.awayCode ?? 'AUR';
      const hScore = ctxInfo?.scoreHome ?? 0;
      const aScore = ctxInfo?.scoreAway ?? 0;
      const clock = ctxInfo?.clockText ?? '00:00';

      ctx.fillStyle = lastHomeHex;
      ctx.fillRect(22, 26, 12, h - 52);
      ctx.fillStyle = lastAwayHex;
      ctx.fillRect(w - 34, 26, 12, h - 52);

      ctx.fillStyle = '#dcebfa';
      ctx.font = '900 32px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(hCode, 110, h * 0.48);
      ctx.fillText(aCode, w - 110, h * 0.48);

      ctx.fillStyle = '#ffca3a';
      ctx.font = '900 62px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`${hScore} : ${aScore}`, w / 2, h * 0.46);

      ctx.fillStyle = '#7cd8ff';
      ctx.font = '800 22px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText(`STRIKER DOME LIVE  •  ${clock}`, w / 2, h * 0.8);
    }
    texture.needsUpdate = true;
  }

  function triggerGoalCelebration(goalSide, teamId, impactY, impactZ) {
    triggerStadiumEvent('goal', { team: teamId });

    const targetGoal = goalSide === 'left' ? leftGoal : rightGoal;
    targetGoal.rippleEnergy = 1.0;
    targetGoal.rippleImpactY = impactY;
    targetGoal.rippleImpactZ = impactZ;

    const originX = goalSide === 'left' ? -PITCH.halfLength + 2 : PITCH.halfLength - 2;
    const teamColors = teamId === 'home'
      ? [new THREE.Color(lastHomeHex), new THREE.Color('#fff1b3'), new THREE.Color('#ff7b24')]
      : [new THREE.Color(lastAwayHex), new THREE.Color('#b8f7ff'), new THREE.Color('#3b82f6')];

    confettiMesh.visible = true;
    for (let i = 0; i < confettiCount; i++) {
      const p = confettiParticles[i];
      const angle = rng.range(0, Math.PI * 2);
      const speed = rng.range(3.5, 13.5);
      p.x = originX + rng.range(-4, 4);
      p.y = rng.range(1.2, 4.0);
      p.z = rng.range(-8, 8);
      p.vx = Math.cos(angle) * speed;
      p.vy = rng.range(8, 17);
      p.vz = Math.sin(angle) * speed;
      p.rx = rng.range(0, Math.PI);
      p.ry = rng.range(0, Math.PI);
      p.life = rng.range(2.2, 3.6);
      confettiMesh.setColorAt(i, teamColors[i % teamColors.length]);
    }
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  }

  function updateStadium(dt, elapsed, ctx = {}) {
    // 1. Update optimized LOD Instanced Crowd
    crowd.update(dt, elapsed, ctx);

    const q = CROWD_QUALITY[crowd.getSettings().quality] ?? CROWD_QUALITY.high;

    // 2. Animated Perimeter LED Advertising Boards
    if (adTexture) {
      const scrollSpeed = ledFlashTimer > 0 ? 0.42 : 0.085;
      adTexture.offset.x = (adTexture.offset.x + dt * scrollSpeed) % 1;
    }
    if (ledFlashTimer > 0) {
      ledFlashTimer = Math.max(0, ledFlashTimer - dt);
      const pulse = 0.5 + 0.5 * Math.sin(elapsed * 14);
      adMat.emissive.copy(ledFlashColor);
      adMat.emissiveIntensity = 0.55 + pulse * 0.95;
    } else {
      adMat.emissive.set('#22384c');
      adMat.emissiveIntensity = 0.45 + crowd.getIntensity() * 0.25;
    }

    // 3. Dynamic Night-Match Floodlight Show
    if (lightShowTimer > 0 && q.lightShow) {
      lightShowTimer = Math.max(0, lightShowTimer - dt);
      for (let i = 0; i < floodlights.length; i++) {
        const strobe = 0.5 + 0.5 * Math.sin(elapsed * 11 + i * 1.5);
        floodlights[i].coneMat.opacity = 0.04 + strobe * 0.075;
      }
    } else {
      const baseCone = 0.042 + crowd.getIntensity() * 0.018;
      for (let i = 0; i < floodlights.length; i++) {
        floodlights[i].coneMat.opacity = baseCone;
      }
    }

    // 4. Fluttering Roof Team Flags (single InstancedMesh)
    const wind = 3.8 + crowd.getIntensity() * 4.5;
    for (let i = 0; i < roofFlagCount; i++) {
      const s = roofFlagSlots[i];
      roofDummy.position.set(s.x, s.y, s.z);
      roofDummy.rotation.set(0, Math.sin(elapsed * wind + s.phase) * 0.42, 0);
      roofDummy.scale.set(1, 1, 1);
      roofDummy.updateMatrix();
      roofFlagsMesh.setMatrixAt(i, roofDummy.matrix);
    }
    roofFlagsMesh.instanceMatrix.needsUpdate = true;

    // 5. Throttled Animated Stadium Jumbotron Video Screens
    if (screenBannerTimer > 0) screenBannerTimer = Math.max(0, screenBannerTimer - dt);
    screenAccum += dt;
    const screenInterval = 1 / Math.max(1, q.screenHz);
    if (screenAccum >= screenInterval) {
      screenAccum = 0;
      redrawJumbotron(ctx, elapsed);
    }

    // Deform goal nets on impact
    for (const goal of [leftGoal, rightGoal]) {
      if (goal.rippleEnergy > 0.005) {
        goal.rippleEnergy = Math.max(0, goal.rippleEnergy - dt * 0.85);
        const pos = goal.backNetGeo.attributes.position;
        const base = goal.netBasePos;
        for (let i = 0; i < pos.count; i++) {
          const bx = base[i * 3];
          const by = base[i * 3 + 1];
          const bz = base[i * 3 + 2];
          const dist = Math.hypot(bz - goal.rippleImpactZ, by - (goal.rippleImpactY - PITCH.goalHeight / 2));
          const wave = Math.sin(elapsed * 22 - dist * 1.4) * Math.exp(-dist * 0.28) * goal.rippleEnergy * 0.95;
          pos.setXYZ(i, bx + goal.xSign * (Math.abs(wave) + 0.35 * goal.rippleEnergy * Math.exp(-dist * 0.35)), by, bz);
        }
        pos.needsUpdate = true;
      }
    }

    // Flutter corner flags
    flags.forEach((cloth, idx) => {
      cloth.rotation.y = Math.sin(elapsed * 5.2 + idx * 1.1) * 0.28;
    });

    // Update celebration confetti
    if (confettiMesh.visible) {
      let anyAlive = false;
      for (let i = 0; i < confettiCount; i++) {
        const p = confettiParticles[i];
        if (p.life > 0) {
          anyAlive = true;
          p.life -= dt;
          p.vy -= 11.5 * dt;
          p.x += p.vx * dt;
          p.y = Math.max(0.08, p.y + p.vy * dt);
          p.z += p.vz * dt;
          p.vx *= 0.985;
          p.vz *= 0.985;
          p.rx += 5.0 * dt;
          p.ry += 6.2 * dt;
          dummy.position.set(p.x, p.y, p.z);
          dummy.rotation.set(p.rx, p.ry, 0);
          dummy.scale.setScalar(Math.min(1, p.life));
        } else {
          dummy.position.set(0, -20, 0);
          dummy.scale.setScalar(0.001);
        }
        dummy.updateMatrix();
        confettiMesh.setMatrixAt(i, dummy.matrix);
      }
      confettiMesh.instanceMatrix.needsUpdate = true;
      if (!anyAlive) confettiMesh.visible = false;
    }
  }

  function setPassLane(fromPlayer, toPlayer) {
    if (!fromPlayer || !toPlayer) {
      passLine.visible = false;
      return;
    }
    const pos = passLineGeo.attributes.position;
    pos.setXYZ(0, fromPlayer.x, 0.09, fromPlayer.z);
    pos.setXYZ(1, toPlayer.x, 0.09, toPlayer.z);
    pos.needsUpdate = true;
    passLine.visible = true;
  }

  function setShotArc(shooter, targetX, targetZ, power01) {
    if (!shooter || power01 <= 0.02) {
      shotArcLine.visible = false;
      return;
    }
    const pos = shotArcGeo.attributes.position;
    const peakH = 1.2 + power01 * 2.1;
    for (let i = 0; i < 16; i++) {
      const t = i / 15;
      const x = shooter.x + (targetX - shooter.x) * t;
      const z = shooter.z + (targetZ - shooter.z) * t;
      const y = 0.42 + Math.sin(t * Math.PI * 0.85) * peakH;
      pos.setXYZ(i, x, y, z);
    }
    pos.needsUpdate = true;
    shotArcLine.visible = true;
  }

  function setCrowdExcitement(level) {
    crowd.react('excite', { level });
  }

  function setCrowdQuality(id) {
    return crowd.setQuality(id);
  }

  function setCrowdDensity(fraction) {
    return crowd.setDensity(fraction);
  }

  return {
    skyDome,
    crowd,
    updateStadium,
    triggerGoalCelebration,
    triggerStadiumEvent,
    setClubColors,
    setCrowdExcitement,
    setCrowdQuality,
    setCrowdDensity,
    setPassLane,
    setShotArc,
  };
}
