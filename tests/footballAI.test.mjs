import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chooseAdaptiveMentality,
  decideCarrierAction,
  evaluatePassOptions,
  getFatigueSpeedFactor,
  getFormationOffsets,
  getSpacingOffset,
  STYLE_PROFILES,
} from '../game/src/footballAI.js';

test('all requested shapes yield six compact slots and mirror for the away side', () => {
  for (const formation of ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2']) {
    const home = getFormationOffsets(formation, 1);
    const away = getFormationOffsets(formation, -1);
    assert.equal(home.length, 6, formation);
    assert.deepEqual(away.map(([x, z]) => [x, z]), home.map(([x, z]) => [-x, z]), formation);
  }
});

test('pass evaluation avoids a closed lane and crowded receiver', () => {
  const passer = { id: 'p', x: 0, z: 0 };
  const teammates = [
    passer,
    { id: 'trapped', x: 14, z: 0 },
    { id: 'open', x: 10, z: 11 },
    { id: 'crowd', x: 12, z: 1 },
  ];
  const opponents = [{ id: 'marker', x: 7, z: 0 }, { id: 'second', x: 12, z: 2 }];
  const options = evaluatePassOptions(passer, teammates, opponents, { attackDir: 1, styleId: 'balanced' });
  assert.equal(options[0].player.id, 'open');
  assert.ok(options.find((option) => option.player.id === 'open').lane > 0.4);
});

test('possession play favors a close option while counter play values forward progress', () => {
  const passer = { id: 'p', x: 0, z: 0 };
  const teammates = [passer, { id: 'short', x: 7, z: 1 }, { id: 'runner', x: 24, z: -2 }];
  const possession = evaluatePassOptions(passer, teammates, [], { attackDir: 1, styleId: 'possession' });
  const counter = evaluatePassOptions(passer, teammates, [], { attackDir: 1, styleId: 'counter' });
  assert.equal(possession[0].player.id, 'short');
  assert.equal(counter[0].player.id, 'runner');
});

test('carrier shoots in a clear close chance, but passes when pressed and a safe outlet exists', () => {
  assert.equal(decideCarrierAction({ distanceToGoal: 8, lateralDistance: 2, pressure: 7, bestPassScore: 0.1, stamina: 80, shot: 90 }), 'shoot');
  assert.equal(decideCarrierAction({ distanceToGoal: 25, lateralDistance: 5, pressure: 2, bestPassScore: 0.8, stamina: 80, styleId: 'possession' }), 'pass');
  assert.equal(decideCarrierAction({ distanceToGoal: 28, lateralDistance: 14, pressure: 9, bestPassScore: -1, stamina: 70 }), 'dribble');
});

test('late score context changes mentality without changing early-match intent', () => {
  assert.equal(chooseAdaptiveMentality('balanced', { scoreDiff: -1, secondsRemaining: 18 }), 'attacking');
  assert.equal(chooseAdaptiveMentality('balanced', { scoreDiff: 1, secondsRemaining: 18 }), 'defensive');
  assert.equal(chooseAdaptiveMentality('possession', { scoreDiff: -1, secondsRemaining: 60 }), 'possession');
  assert.ok(STYLE_PROFILES.wide.width > STYLE_PROFILES.central.width);
});

test('fatigue slows sprint pace and support spacing separates close teammates', () => {
  assert.ok(getFatigueSpeedFactor(15) < getFatigueSpeedFactor(100));
  const offset = getSpacingOffset({ id: 'a', x: 0, z: 0 }, [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 2, z: 0 }]);
  assert.ok(offset.x < 0);
});
