// Small, deterministic tactical helpers shared by the match controller and
// focused situation tests. The game's 6v6 roster uses compact projections of
// familiar 11-a-side shapes.
export const FORMATION_SHAPES = {
  '4-3-3': [[-33.2, 0], [-18, -8.5], [-18, 8.5], [-4, 0], [11, -5.4], [11, 5.4]],
  '4-4-2': [[-33.2, 0], [-19, -7.2], [-19, 7.2], [-4, -8.5], [10, 0], [-4, 8.5]],
  '4-2-3-1': [[-33.2, 0], [-19, -7.2], [-19, 7.2], [-7, -5.2], [10, 0], [-7, 5.2]],
  '3-5-2': [[-33.2, 0], [-20, -8.4], [-20, 8.4], [-5, 0], [10, -5.4], [10, 5.4]],
  '5-3-2': [[-33.2, 0], [-20, -9], [-20, 9], [-20, 0], [10, 0], [-6, 0]],
};

export const STYLE_PROFILES = {
  balanced: { forward: 0.56, width: 0.52, shortPass: 0.28, support: 0.42, press: 1.0 },
  possession: { forward: 0.30, width: 0.40, shortPass: 0.88, support: 0.72, press: 0.94 },
  counter: { forward: 1.0, width: 0.58, shortPass: 0.12, support: 0.38, press: 1.10 },
  wide: { forward: 0.65, width: 1.0, shortPass: 0.26, support: 0.5, press: 1.0 },
  central: { forward: 0.62, width: 0.18, shortPass: 0.52, support: 0.72, press: 1.0 },
};

export function getFormationOffsets(id, attackDir = 1) {
  const shape = FORMATION_SHAPES[id] ?? FORMATION_SHAPES['4-3-3'];
  return shape.map(([forwardX, z]) => [forwardX * attackDir, z]);
}

export function chooseAdaptiveMentality(base, { scoreDiff = 0, secondsRemaining = Infinity } = {}) {
  if (secondsRemaining <= 24 && scoreDiff < 0) return 'attacking';
  if (secondsRemaining <= 24 && scoreDiff > 0) return 'defensive';
  return base ?? 'balanced';
}

export function getFatigueSpeedFactor(stamina = 100) {
  const safeStamina = Number.isFinite(stamina) ? Math.max(0, Math.min(100, stamina)) : 100;
  return 0.78 + safeStamina / 100 * 0.22;
}

function distancePointToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lenSq = dx * dx + dz * dz;
  const t = lenSq > 0 ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.z - start.z) * dz) / lenSq)) : 0;
  return Math.hypot(point.x - (start.x + dx * t), point.z - (start.z + dz * t));
}

export function evaluatePassOptions(passer, teammates, opponents, { attackDir = 1, styleId = 'balanced', maxDistance = 42 } = {}) {
  const style = STYLE_PROFILES[styleId] ?? STYLE_PROFILES.balanced;
  const options = [];
  for (const receiver of teammates) {
    if (receiver.id === passer.id || receiver.sentOff) continue;
    const dx = receiver.x - passer.x;
    const dz = receiver.z - passer.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 3 || distance > maxDistance) continue;
    let laneClearance = Infinity;
    let pressure = Infinity;
    for (const opponent of opponents) {
      laneClearance = Math.min(laneClearance, distancePointToSegment(opponent, passer, receiver));
      pressure = Math.min(pressure, Math.hypot(opponent.x - receiver.x, opponent.z - receiver.z));
    }
    let cluster = 0;
    for (const mate of teammates) {
      if (mate.id !== receiver.id && mate.id !== passer.id && Math.hypot(mate.x - receiver.x, mate.z - receiver.z) < 5) cluster += 1;
    }
    const progress = dx * attackDir;
    const space = Number.isFinite(pressure) ? Math.min(pressure, 12) / 12 : 1;
    const lane = Number.isFinite(laneClearance) ? Math.min(laneClearance, 5) / 5 : 1;
    const forwardScore = Math.max(-1, Math.min(1, progress / 18));
    const distanceCost = Math.abs(distance - (styleId === 'possession' ? 10 : 16)) / 24;
    const styleForward = style.forward * forwardScore;
    const styleSpace = styleId === 'counter' ? space * 0.45 : space * 0.8;
    const score = lane * 1.2 + styleSpace + styleForward + style.shortPass * (1 - Math.min(distance / maxDistance, 1)) - distanceCost - cluster * 0.28;
    options.push({ player: receiver, score, distance, progress, space, lane, pressure, cluster });
  }
  return options.sort((a, b) => b.score - a.score);
}

export function decideCarrierAction({ distanceToGoal, lateralDistance, pressure, bestPassScore = -Infinity, stamina = 100, shot = 80, styleId = 'balanced' }) {
  const fatiguePenalty = Math.max(0, 45 - stamina) / 100;
  const shootingWindow = distanceToGoal < (styleId === 'counter' ? 23 : 19) && lateralDistance < 10;
  const shotQuality = (1 - Math.min(distanceToGoal / 34, 1)) * 0.72 + (1 - Math.min(lateralDistance / 18, 1)) * 0.28 + (shot - 80) * 0.006 - fatiguePenalty;
  if (shootingWindow && shotQuality > 0.38 && (pressure > 2.2 || distanceToGoal < 11 || bestPassScore < 0.35)) return 'shoot';
  if (bestPassScore > (pressure < 4 ? 0.05 : 0.35) && (pressure < 6 || stamina < 25 || styleId === 'possession')) return 'pass';
  return 'dribble';
}

export function getSpacingOffset(player, teammates, { radius = 5.5, strength = 2.1 } = {}) {
  let x = 0;
  let z = 0;
  for (const mate of teammates) {
    if (mate.id === player.id) continue;
    const dx = player.x - mate.x;
    const dz = player.z - mate.z;
    const distance = Math.hypot(dx, dz);
    if (distance > 0.1 && distance < radius) {
      const weight = (radius - distance) / radius;
      x += (dx / distance) * weight * strength;
      z += (dz / distance) * weight * strength;
    }
  }
  return { x, z };
}
