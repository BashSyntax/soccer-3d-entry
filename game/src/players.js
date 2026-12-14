import * as THREE from 'three';
import { TEAMS } from './config.js';
import { createJerseyTexture } from './textures.js';
import { applyBlendedCelebrationPose } from './celebrations.js';
import { applyGoalkeeperSavePose } from './goalkeeper.js';

export function createPlayerRig(teamId, spec) {
  const team = TEAMS[teamId];
  const isGK = spec.role === 'GK';
  const kitPrimary = isGK ? team.gkHex : team.primaryHex;
  const kitSecondary = team.secondaryHex;

  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const skinMat = new THREE.MeshStandardMaterial({ color: spec.skin, roughness: 0.62 });
  const hairMat = new THREE.MeshStandardMaterial({ color: spec.hair, roughness: 0.78 });
  const jerseyMat = new THREE.MeshStandardMaterial({
    map: createJerseyTexture(kitPrimary, kitSecondary, team.accentHex, spec.number),
    roughness: 0.55,
    metalness: 0.06,
  });
  const shortsMat = new THREE.MeshStandardMaterial({ color: kitSecondary, roughness: 0.65 });
  const sockMat = new THREE.MeshStandardMaterial({ color: kitPrimary, roughness: 0.6 });
  const bootMat = new THREE.MeshStandardMaterial({ color: '#11161e', roughness: 0.38, metalness: 0.25 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: '#f5fbff', roughness: 0.45 });

  // Torso
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.88, 0.44), jerseyMat);
  torso.position.y = 1.42;
  torso.castShadow = true;
  body.add(torso);

  // Shorts / Pelvis
  const shorts = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.36, 0.42), shortsMat);
  shorts.position.y = 0.88;
  shorts.castShadow = true;
  body.add(shorts);

  // Head + Hair + Headband accent
  const headGroup = new THREE.Group();
  headGroup.position.y = 2.12;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.27, 14, 12), skinMat);
  head.castShadow = true;
  headGroup.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.285, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat,
  );
  hair.position.y = 0.04;
  headGroup.add(hair);

  if (spec.number === 10 || spec.number === 7) {
    const band = new THREE.Mesh(
      new THREE.TorusGeometry(0.265, 0.028, 6, 18),
      new THREE.MeshBasicMaterial({ color: team.accentHex }),
    );
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.07;
    headGroup.add(band);
  }
  body.add(headGroup);

  // Articulated Arms
  function makeArm(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.48, 1.76, 0);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.34, 8), jerseyMat);
    sleeve.position.y = -0.15;
    sleeve.castShadow = true;
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.075, 0.38, 8), skinMat);
    forearm.position.y = -0.46;
    const hand = new THREE.Mesh(new THREE.SphereGeometry(isGK ? 0.11 : 0.08, 8, 8), isGK ? gloveMat : skinMat);
    hand.position.y = -0.68;
    pivot.add(sleeve, forearm, hand);
    return pivot;
  }

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Articulated Legs
  function makeLeg(side) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.2, 0.78, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.38, 8), shortsMat);
    thigh.position.y = -0.18;
    thigh.castShadow = true;
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.085, 0.38, 8), sockMat);
    shin.position.y = -0.52;
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.32), bootMat);
    boot.position.set(0, -0.74, 0.06);
    boot.castShadow = true;
    pivot.add(thigh, shin, boot);
    return pivot;
  }

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  body.add(leftLeg, rightLeg);

  // Ground Selection Ring (Active player)
  const selectRingGeo = new THREE.RingGeometry(0.78, 1.0, 28);
  selectRingGeo.rotateX(-Math.PI / 2);
  const selectRingMat = new THREE.MeshBasicMaterial({
    color: teamId === 'home' ? '#ffca3a' : '#29d3f2',
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  const selectRing = new THREE.Mesh(selectRingGeo, selectRingMat);
  selectRing.position.y = 0.04;
  selectRing.visible = false;
  root.add(selectRing);

  // Diegetic 3D Stamina Arc (sits right outside active player ring)
  const staminaGeo = new THREE.RingGeometry(1.06, 1.24, 28, 1, 0, Math.PI * 1.4);
  staminaGeo.rotateX(-Math.PI / 2);
  const staminaMat = new THREE.MeshBasicMaterial({
    color: '#4ef597',
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
  });
  const staminaArc = new THREE.Mesh(staminaGeo, staminaMat);
  staminaArc.position.y = 0.042;
  staminaArc.visible = false;
  root.add(staminaArc);

  // Pressing Halo Ring (visible when defender actively presses)
  const pressRingGeo = new THREE.RingGeometry(0.86, 1.08, 24);
  pressRingGeo.rotateX(-Math.PI / 2);
  const pressRingMat = new THREE.MeshBasicMaterial({
    color: '#ff5d5d',
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
  });
  const pressRing = new THREE.Mesh(pressRingGeo, pressRingMat);
  pressRing.position.y = 0.038;
  pressRing.visible = false;
  root.add(pressRing);

  // Pass Target Reticle Ring (Aimed teammate)
  const targetRingGeo = new THREE.RingGeometry(0.68, 0.92, 24);
  targetRingGeo.rotateX(-Math.PI / 2);
  const targetRingMat = new THREE.MeshBasicMaterial({
    color: '#5ef2a8',
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  const targetRing = new THREE.Mesh(targetRingGeo, targetRingMat);
  targetRing.position.y = 0.045;
  targetRing.visible = false;
  root.add(targetRing);

  // Soft Ground Shadow Blob
  const shadowGeo = new THREE.CircleGeometry(0.68, 16);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#031209',
    transparent: true,
    opacity: 0.36,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.025;
  root.add(shadow);

  return {
    id: spec.id,
    teamId,
    number: spec.number,
    name: spec.name,
    role: spec.role,
    ovr: spec.ovr ?? 84,
    pace: spec.pace ?? 84,
    shot: spec.shot ?? 82,
    pass: spec.pass ?? 82,
    morale: spec.morale ?? 88,
    anchor: { x: spec.anchor[0], z: spec.anchor[1] },
    x: spec.anchor[0],
    z: spec.anchor[1],
    vx: 0,
    vz: 0,
    facing: teamId === 'home' ? Math.PI / 2 : -Math.PI / 2,
    displayFacing: teamId === 'home' ? Math.PI / 2 : -Math.PI / 2,
    stamina: spec.stamina ?? 100,
    kickTimer: 0,
    tackleTimer: 0,
    feintTimer: 0,
    diveTimer: 0,
    diveDuration: 0.65,
    diveDir: 0,
    saveType: 'dive_right',
    saveCode: 0,
    saveCooldown: 0,
    saveCatchHold: 0,
    gkReactTimer: 0,
    runCycle: 0,
    celebrationId: spec.celebrationId ?? 'knee_slide',
    celebration: {
      active: false,
      id: 'none',
      code: 0,
      role: 'none',
      phase: 'none',
      time: 0,
      blend: 0,
    },
    isSelected: false,
    isPassTarget: false,
    isPressing: false,
    mesh: root,
    parts: { body, headGroup, torso, jerseyMat, leftArm, rightArm, leftLeg, rightLeg, selectRing, staminaArc, pressRing, targetRing },
  };
}

export function applyPlayerUpgrade(player, spec) {
  if (spec.role) player.role = spec.role;
  const team = TEAMS[player.teamId];
  const isGK = player.role === 'GK';
  player.number = spec.number;
  player.name = spec.name;
  player.ovr = spec.ovr;
  player.pace = spec.pace;
  player.shot = spec.shot;
  player.pass = spec.pass;
  player.morale = spec.morale ?? player.morale;
  player.stamina = spec.stamina ?? 100;
  if (spec.celebrationId) player.celebrationId = spec.celebrationId;

  const newTex = createJerseyTexture(
    isGK ? team.gkHex : team.primaryHex,
    team.secondaryHex,
    team.accentHex,
    spec.number,
  );
  player.parts.jerseyMat.map?.dispose?.();
  player.parts.jerseyMat.map = newTex;
  player.parts.jerseyMat.needsUpdate = true;
}

export function applyClubKitColors(player, club, pattern = 'sash') {
  const isGK = player.role === 'GK';
  const newTex = createJerseyTexture(
    isGK ? (club.gkHex ?? '#25b864') : club.primaryHex,
    club.secondaryHex,
    club.accentHex,
    player.number,
    pattern,
  );
  player.parts.jerseyMat.map?.dispose?.();
  player.parts.jerseyMat.map = newTex;
  player.parts.jerseyMat.needsUpdate = true;
}

function lerpAngle(current, target, alpha) {
  let diff = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return current + diff * alpha;
}

export function createRefereeRig() {
  const refSpec = {
    id: 'ref-1',
    number: '',
    name: 'REFEREE',
    role: 'REF',
    anchor: [0, -11],
    skin: '#d9a480',
    hair: '#201e1c',
  };
  const ref = createPlayerRig('home', refSpec);
  applyClubKitColors(ref, {
    primaryHex: '#181e27',
    secondaryHex: '#0d1117',
    accentHex: '#a3e635',
    gkHex: '#181e27',
  }, 'hoop');
  ref.parts.selectRing.visible = false;
  ref.parts.staminaArc.visible = false;
  ref.parts.pressRing.visible = false;
  ref.parts.targetRing.visible = false;
  return ref;
}

export function animatePlayerRig(player, dt, celebrating = false) {
  const speed = Math.hypot(player.vx, player.vz);
  const { body, headGroup, leftArm, rightArm, leftLeg, rightLeg, selectRing, staminaArc, pressRing, targetRing } = player.parts;

  player.displayFacing = lerpAngle(player.displayFacing ?? player.facing, player.facing, Math.min(1, dt * 13));
  player.mesh.position.set(player.x, 0, player.z);
  player.mesh.rotation.y = player.displayFacing;

  selectRing.visible = player.isSelected;
  staminaArc.visible = player.isSelected;
  if (player.isSelected) {
    const ratio = Math.max(0.08, player.stamina / 100);
    staminaArc.scale.set(ratio * 0.25 + 0.75, 1, ratio * 0.25 + 0.75);
    staminaArc.material.color.set(ratio > 0.45 ? '#4ef597' : (ratio > 0.2 ? '#ffca3a' : '#ff5a5a'));
  }
  pressRing.visible = player.isPressing && !player.isSelected;
  targetRing.visible = player.isPassTarget && !player.isSelected;

  if (player.kickTimer > 0) player.kickTimer = Math.max(0, player.kickTimer - dt);
  if (player.tackleTimer > 0) player.tackleTimer = Math.max(0, player.tackleTimer - dt);
  if (player.diveTimer > 0) player.diveTimer = Math.max(0, player.diveTimer - dt);

  // Advance locomotion cycle whenever moving so run-in -> celebration blends smoothly
  if (speed > 0.35) {
    player.runCycle += dt * (4.5 + speed * 0.72);
  }

  // Smooth Celebration / Conceding Reaction Animation State Machine
  const cs = player.celebration;
  if (cs?.active && cs.id !== 'none') {
    if (cs.blend < 0.99 && speed > 0.35) {
      // Base running stride underneath while blending into celebration
      const sw = Math.sin(player.runCycle) * Math.min(1.05, speed * 0.085);
      const damp = Math.min(1, dt * 12);
      leftLeg.rotation.x += (sw - leftLeg.rotation.x) * damp;
      rightLeg.rotation.x += (-sw - rightLeg.rotation.x) * damp;
      leftArm.rotation.x += (-sw * 0.85 - leftArm.rotation.x) * damp;
      rightArm.rotation.x += (sw * 0.85 - rightArm.rotation.x) * damp;
      body.position.y += (Math.abs(Math.cos(player.runCycle)) * 0.09 - body.position.y) * damp;
    }
    if (cs.blend > 0.01) {
      applyBlendedCelebrationPose(player, cs.id, cs.time, cs.blend, dt, false);
    }
    return;
  }

  if (celebrating) {
    player.runCycle += dt * 11;
    applyBlendedCelebrationPose(player, player.celebrationId ?? 'arms_raised', player.runCycle * 0.12, 1, dt, false);
    return;
  }

  if (player.diveTimer > 0) {
    const dur = Math.max(0.15, player.diveDuration ?? 0.65);
    const progress = 1 - Math.max(0, Math.min(1, player.diveTimer / dur));
    const sType = player.saveType ?? (player.diveDir < 0 ? 'dive_left' : 'dive_right');
    applyGoalkeeperSavePose(player, sType, progress, player.diveDir || 1, dt, false);
    return;
  }

  // Smooth damping back to neutral locomotion pose (prevents abrupt snaps after celebration)
  const damp = Math.min(1, dt * 12);
  body.rotation.z *= 0.82;
  leftArm.rotation.z *= 0.82;
  rightArm.rotation.z *= 0.82;
  leftLeg.rotation.z *= 0.82;
  rightLeg.rotation.z *= 0.82;
  if (headGroup) {
    headGroup.rotation.x *= 0.82;
    headGroup.rotation.y *= 0.82;
  }

  if (speed > 0.35) {
    const swing = Math.sin(player.runCycle) * Math.min(1.05, speed * 0.085);
    leftLeg.rotation.x += (swing - leftLeg.rotation.x) * damp;
    rightLeg.rotation.x += (-swing - rightLeg.rotation.x) * damp;
    leftArm.rotation.x += (-swing * 0.85 - leftArm.rotation.x) * damp;
    rightArm.rotation.x += (swing * 0.85 - rightArm.rotation.x) * damp;
    body.position.y += (Math.abs(Math.cos(player.runCycle)) * 0.09 - body.position.y) * damp;
    body.rotation.x += (Math.min(0.2, speed * 0.014) - body.rotation.x) * damp;
  } else {
    leftLeg.rotation.x *= 0.82;
    rightLeg.rotation.x *= 0.82;
    leftArm.rotation.x *= 0.82;
    rightArm.rotation.x *= 0.82;
    body.position.y *= 0.82;
    body.rotation.x *= 0.82;
  }

  if (player.kickTimer > 0) {
    const k = Math.sin((player.kickTimer / 0.28) * Math.PI);
    rightLeg.rotation.x = -k * 1.35;
    leftArm.rotation.x = k * 0.7;
  }
}
