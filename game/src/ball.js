import * as THREE from 'three';
import { PHYSICS, PITCH } from './config.js';
import { createBallTexture } from './textures.js';

export function createBall(scene) {
  const radius = PHYSICS.ballRadius;
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 22, 18),
    new THREE.MeshStandardMaterial({
      map: createBallTexture(),
      roughness: 0.32,
      metalness: 0.08,
    }),
  );
  mesh.castShadow = true;
  scene.add(mesh);

  // Ground shadow that scales & softens with ball altitude
  const shadowGeo = new THREE.CircleGeometry(radius * 1.15, 18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: '#020c05',
    transparent: true,
    opacity: 0.44,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.position.y = 0.03;
  scene.add(shadow);

  // Luminous speed trail spheres so the ball reads unmistakably at speed
  const trailLength = 16;
  const trailNodes = [];
  const trailGeo = new THREE.SphereGeometry(radius * 0.56, 8, 8);
  for (let i = 0; i < trailLength; i++) {
    const t = 1 - i / trailLength;
    const mat = new THREE.MeshBasicMaterial({
      color: i < 5 ? '#ffe885' : '#6be8ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const node = new THREE.Mesh(trailGeo, mat);
    node.scale.setScalar(0.28 + t * 0.65);
    scene.add(node);
    trailNodes.push({ mesh: node, mat, x: 0, y: radius, z: 0 });
  }

  return {
    x: 0,
    y: radius,
    z: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    spinY: 0,
    ownerId: null,
    lastTouchTeam: 'home',
    lastTouchPlayerId: 'h-fw',
    prevTouchTeam: null,
    prevTouchPlayerId: null,
    trailColor: '#ffca3a',
    trailNodes,
    mesh,
    shadow,
  };
}

export function resetBallToCenter(ball) {
  ball.x = 0;
  ball.y = PHYSICS.ballRadius;
  ball.z = 0;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.spinY = 0;
  ball.ownerId = null;
  for (const node of ball.trailNodes) {
    node.x = 0;
    node.y = PHYSICS.ballRadius;
    node.z = 0;
    node.mat.opacity = 0;
  }
}

export function kickBall(ball, dirX, dirZ, speed, liftY, spinY, teamId, playerId) {
  const len = Math.hypot(dirX, dirZ) || 1;
  ball.vx = (dirX / len) * speed;
  ball.vz = (dirZ / len) * speed;
  ball.vy = liftY;
  ball.spinY = spinY;
  ball.ownerId = null;
  if (ball.lastTouchPlayerId && ball.lastTouchPlayerId !== playerId) {
    ball.prevTouchTeam = ball.lastTouchTeam;
    ball.prevTouchPlayerId = ball.lastTouchPlayerId;
  }
  ball.lastTouchTeam = teamId;
  ball.lastTouchPlayerId = playerId;
  ball.trailColor = teamId === 'home' ? '#ffd34e' : '#4ce8ff';
}

export function stepBallPhysics(ball, dt, callbacks = {}) {
  const r = PHYSICS.ballRadius;

  // Apply Magnus curve when airborne or struck hard
  const horizSpeed = Math.hypot(ball.vx, ball.vz);
  if (Math.abs(ball.spinY) > 0.01 && horizSpeed > 4) {
    const nx = -ball.vz / horizSpeed;
    const nz = ball.vx / horizSpeed;
    ball.vx += nx * ball.spinY * dt * 6.5;
    ball.vz += nz * ball.spinY * dt * 6.5;
    ball.spinY *= 0.985;
  }

  // Integrate kinematics
  ball.vy -= PHYSICS.gravity * dt;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;

  // Ground bounce & turf drag
  if (ball.y <= r) {
    ball.y = r;
    if (ball.vy < -2.4) {
      ball.vy = -ball.vy * PHYSICS.ballBounce;
    } else {
      ball.vy = 0;
    }
    const drag = Math.pow(PHYSICS.ballGroundDrag, dt * 60);
    ball.vx *= drag;
    ball.vz *= drag;
  } else {
    const airDrag = Math.pow(PHYSICS.ballAirDrag, dt * 60);
    ball.vx *= airDrag;
    ball.vz *= airDrag;
  }

  // Goal detection & goalpost collisions
  const inGoalMouthZ = Math.abs(ball.z) < PITCH.goalWidth / 2 - r * 0.45;
  const underCrossbar = ball.y < PITCH.goalHeight - r * 0.35;

  // Check crossbar / post hit near goal lines
  if (Math.abs(Math.abs(ball.x) - PITCH.halfLength) < r + 0.25) {
    const nearPostZ = Math.abs(Math.abs(ball.z) - PITCH.goalWidth / 2) < r + 0.22;
    const nearBarY = Math.abs(ball.y - PITCH.goalHeight) < r + 0.22 && Math.abs(ball.z) <= PITCH.goalWidth / 2 + 0.2;
    if ((nearPostZ && ball.y <= PITCH.goalHeight + 0.2) || nearBarY) {
      ball.vx = -ball.vx * 0.72;
      ball.vz += (ball.z >= 0 ? 1 : -1) * 2.2;
      if (nearBarY) ball.vy = Math.abs(ball.vy) * 0.65 + 2.5;
      callbacks.onPostHit?.();
    }
  }

  // Goal scored when ball crosses the line inside the frame
  if (inGoalMouthZ && underCrossbar) {
    if (ball.x > PITCH.halfLength + r * 0.45) {
      callbacks.onGoal?.('right', 'home', ball.y, ball.z);
    } else if (ball.x < -PITCH.halfLength - r * 0.45) {
      callbacks.onGoal?.('left', 'away', ball.y, ball.z);
    }
  }

  // Keep ball within stadium touchlines / endlines (outside goal mouth)
  const maxZ = PITCH.halfWidth - r;
  if (ball.z > maxZ) {
    ball.z = maxZ;
    ball.vz = -Math.abs(ball.vz) * 0.72;
  } else if (ball.z < -maxZ) {
    ball.z = -maxZ;
    ball.vz = Math.abs(ball.vz) * 0.72;
  }

  if (!inGoalMouthZ || !underCrossbar) {
    const maxX = PITCH.halfLength - r;
    if (ball.x > maxX) {
      ball.x = maxX;
      ball.vx = -Math.abs(ball.vx) * 0.72;
    } else if (ball.x < -maxX) {
      ball.x = -maxX;
      ball.vx = Math.abs(ball.vx) * 0.72;
    }
  } else {
    // Clamp inside back of goal net
    const maxNetX = PITCH.halfLength + PITCH.goalDepth - r;
    if (ball.x > maxNetX) {
      ball.x = maxNetX;
      ball.vx = -Math.abs(ball.vx) * 0.25;
      ball.vz *= 0.5;
    } else if (ball.x < -maxNetX) {
      ball.x = -maxNetX;
      ball.vx = Math.abs(ball.vx) * 0.25;
      ball.vz *= 0.5;
    }
  }

  // Sync 3D mesh, spin rotation, ground shadow, and speed trail
  ball.mesh.position.set(ball.x, ball.y, ball.z);
  ball.mesh.rotation.z -= (ball.vx * dt) / r;
  ball.mesh.rotation.x += (ball.vz * dt) / r;

  ball.shadow.position.set(ball.x, 0.03, ball.z);
  const heightFactor = Math.max(0.42, 1 - (ball.y - r) * 0.08);
  ball.shadow.scale.setScalar(heightFactor);
  ball.shadow.material.opacity = 0.44 * heightFactor;

  // Shift luminous trail history
  const totalSpeed = Math.hypot(ball.vx, ball.vy, ball.vz);
  const trailStrength = Math.max(0, Math.min(1, (totalSpeed - 12) / 18));
  for (let i = ball.trailNodes.length - 1; i > 0; i--) {
    ball.trailNodes[i].x = ball.trailNodes[i - 1].x;
    ball.trailNodes[i].y = ball.trailNodes[i - 1].y;
    ball.trailNodes[i].z = ball.trailNodes[i - 1].z;
  }
  ball.trailNodes[0].x = ball.x;
  ball.trailNodes[0].y = ball.y;
  ball.trailNodes[0].z = ball.z;

  const col = new THREE.Color(ball.trailColor);
  for (let i = 0; i < ball.trailNodes.length; i++) {
    const node = ball.trailNodes[i];
    const fade = 1 - i / ball.trailNodes.length;
    node.mesh.position.set(node.x, node.y, node.z);
    node.mat.color.copy(col);
    node.mat.opacity = trailStrength * fade * 0.55;
  }
}
