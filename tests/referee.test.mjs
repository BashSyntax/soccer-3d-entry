import test from 'node:test';
import assert from 'node:assert/strict';
import { createMatchEventBus } from '../game/src/matchEvents.js';
import { startTackle } from '../game/src/tactics.js';
import {
  captureOffsideSnapshot,
  createRefereeDecisionSystem,
  evaluateOffsideInvolvement,
  REFEREE_PERSONALITIES,
  scoreFoulIncident,
} from '../game/src/referee.js';

function incident(patch = {}) {
  return {
    actualContact: true,
    tackleActive: true,
    tackleSpeed: 8,
    contactIntensity: 6,
    approach: 0.6,
    rearApproach: 0.05,
    ballDistance: 1.6,
    ballTouchedFirst: false,
    victimHasBall: true,
    victimImpeded: false,
    ...patch,
  };
}

function harness() {
  const events = createMatchEventBus(256);
  const home = { id: 'home-1', teamId: 'home', number: 4, name: 'Defender', x: 0, z: 0, vx: 0, vz: 0, role: 'DEF', anchor: { x: 0, z: 0 }, facing: 0 };
  const away = { id: 'away-1', teamId: 'away', number: 9, name: 'Attacker', x: 1, z: 0, vx: 0, vz: 0, role: 'ST', anchor: { x: 1, z: 0 }, facing: 0 };
  const state = {
    phase: 'PLAYING', half: 1, clockSeconds: 8, refereePersonality: 'balanced',
    stats: { fouls: { home: 0, away: 0 }, playerStats: { [home.id]: { fouls: 0 }, [away.id]: { fouls: 0 } } },
  };
  const ball = { x: 1, y: 0.42, z: 0, vx: 0, vy: 0, vz: 0, ownerId: away.id, lastTouchPlayerId: away.id, lastTouchTeam: 'away' };
  const officials = createRefereeDecisionSystem({ events, state, players: [home, away], referee: null, ball });
  return { events, home, away, state, ball, officials };
}

test('shoulder contact, accidental collisions, and a normal standing tackle are no foul', () => {
  assert.equal(scoreFoulIncident(incident({ tackleActive: false })).severity, 'none');
  assert.equal(scoreFoulIncident(incident({ tackleActive: false, contactIntensity: 14, tackleSpeed: 14 })).severity, 'none');
  assert.equal(scoreFoulIncident(incident({ contactIntensity: 2, tackleSpeed: 3, approach: 0.25, ballDistance: 0.8, victimImpeded: false })).severity, 'none');
});

test('a clean tackle that touches the ball first is not penalized', () => {
  const result = scoreFoulIncident(incident({ contactIntensity: 9, tackleSpeed: 12, approach: 1, rearApproach: 0.8, ballTouchedFirst: true, ballDistance: 0.8, victimImpeded: true }));
  assert.equal(result.severity, 'none');
});

test('a clear deliberate trip is whistled without an automatic card', () => {
  const result = scoreFoulIncident(incident({ contactIntensity: 7, tackleSpeed: 8, approach: 0.8, rearApproach: 0.1, ballDistance: 4.5, victimImpeded: true }));
  assert.equal(result.severity, 'minor');
  assert.equal(result.foul, true);
  assert.equal(result.yellowConsideration, false);
});

test('a reckless challenge merits a yellow while serious foul play is the only direct-red path', () => {
  const reckless = scoreFoulIncident(incident({ contactIntensity: 11, tackleSpeed: 13, approach: 0.9, rearApproach: 0.65, ballDistance: 3.2, victimImpeded: true }));
  const serious = scoreFoulIncident(incident({ contactIntensity: 14, tackleSpeed: 15, approach: 1, rearApproach: 1, ballDistance: 4.7, victimImpeded: true }));
  assert.equal(reckless.severity, 'reckless');
  assert.equal(reckless.directRed, false);
  assert.equal(reckless.yellowConsideration, true);
  assert.equal(serious.severity, 'serious');
  assert.equal(serious.directRed, true);
});

test('strict, balanced, and lenient thresholds are distinct and keep balanced default', () => {
  const borderline = incident({ contactIntensity: 6, tackleSpeed: 8, approach: 0.6, rearApproach: 0.1, ballDistance: 1.25, victimImpeded: true });
  assert.equal(scoreFoulIncident(borderline, 'strict').foul, true);
  assert.equal(scoreFoulIncident(borderline, 'balanced').foul, false);
  assert.equal(scoreFoulIncident(borderline, 'lenient').foul, false);
  assert.ok(REFEREE_PERSONALITIES.balanced.seriousThreshold > REFEREE_PERSONALITIES.strict.seriousThreshold);
  assert.equal(harness().officials.personality, 'balanced');
});

const minorEvaluation = { severity: 'minor', score: 0.58, foul: true, directRed: false, yellowConsideration: false };
const recklessIncident = incident({ contactIntensity: 11, tackleSpeed: 13, approach: 0.9, rearApproach: 0.65, ballDistance: 3.2, victimImpeded: true });
const seriousIncident = incident({ contactIntensity: 14, tackleSpeed: 15, approach: 1, rearApproach: 1, ballDistance: 4.7, victimImpeded: true });

test('TEST A: one clean tackle detected ten times produces no foul or card', () => {
  const { events, home, away, officials } = harness();
  const clean = scoreFoulIncident(incident({ tackleActive: false }));
  for (let i = 0; i < 10; i += 1) {
    officials.processIncident(home, { victim: away, incident: { incidentId: 'tackle-clean-1', incidentType: 'tackle' }, evaluation: clean });
  }
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 0);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card' || event.type === 'red_card').length, 0);
  assert.equal(officials.getIncidentDiagnostics()[0].detectionCallbacks, 10);
});

test('TEST B: ten callbacks for one minor foul create one foul and no card', () => {
  const { events, home, away, officials } = harness();
  const args = { victim: away, incident: { incidentId: 'minor-repeat-1', incidentType: 'tackle' }, evaluation: minorEvaluation };
  officials.setDebugLogging(true);
  const debugRows = [];
  const originalDebug = console.debug;
  console.debug = (...values) => debugRows.push(values);
  try {
    for (let i = 0; i < 10; i += 1) officials.processIncident(home, args);
  } finally {
    console.debug = originalDebug;
    officials.setDebugLogging(false);
  }
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card' || event.type === 'red_card').length, 0);
  const diag = officials.getIncidentDiagnostics()[0];
  assert.equal(diag.detectionCallbacks, 10);
  assert.equal(diag.foulEvents, 1);
  assert.equal(diag.cardEvaluations, 0);
  assert.ok(debugRows.some((row) => JSON.stringify(row).includes('DUPLICATE INCIDENT IGNORED')));
});

test('TEST C: repeated reckless callbacks produce at most one yellow', () => {
  const { events, home, away, officials } = harness();
  const evaluation = scoreFoulIncident(recklessIncident);
  for (let i = 0; i < 10; i += 1) officials.processIncident(home, { victim: away, incident: { ...recklessIncident, incidentId: 'reckless-repeat-1' }, evaluation });
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 0);
});

test('TEST D: repeated serious foul callbacks produce one direct-red dismissal', () => {
  const { events, home, away, officials } = harness();
  const evaluation = scoreFoulIncident(seriousIncident);
  for (let i = 0; i < 10; i += 1) officials.processIncident(home, { victim: away, incident: { ...seriousIncident, incidentId: 'serious-repeat-1' }, evaluation });
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 1);
  assert.equal(home.sentOff, true);
  assert.equal(officials.cautions.get(home.id).redCardStatus, true);
});

test('TEST E: two distinct minor fouls are normally card-free', () => {
  const { events, home, away, state, officials } = harness();
  for (let i = 0; i < 2; i += 1) {
    officials.processIncident(home, { victim: away, incident: { incidentId: `minor-distinct-${i}` }, evaluation: minorEvaluation });
    state.clockSeconds += 1;
  }
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 2);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 0);
  assert.equal(officials.cautions.get(home.id).minorIncidents.length, 2);
});

test('TEST F: distinct reckless fouls receive persistent discipline only per eligible incident', () => {
  const { events, home, away, state, officials } = harness();
  const evaluation = scoreFoulIncident(recklessIncident);
  const first = officials.processIncident(home, { victim: away, incident: { ...recklessIncident, incidentId: 'reckless-distinct-1' }, evaluation });
  state.clockSeconds += 1;
  const second = officials.processIncident(home, { victim: away, incident: { ...recklessIncident, incidentId: 'reckless-distinct-2' }, evaluation });
  assert.equal(first.yellow, true);
  assert.equal(second.secondYellow, true);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 2);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 1);
});

test('TEST G: a new yellow-card offence after a first caution is second yellow', () => {
  const { events, home, away, state, officials } = harness();
  const first = officials.processIncident(home, {
    victim: away,
    incident: { incidentId: 'first-caution', tacticalFoul: true },
    evaluation: { ...minorEvaluation, yellowConsideration: true },
  });
  state.clockSeconds += 1;
  const second = officials.processIncident(home, {
    victim: away,
    incident: { ...recklessIncident, incidentId: 'new-yellow-offence' },
    evaluation: scoreFoulIncident(recklessIncident),
  });
  assert.equal(first.yellow, true);
  assert.equal(second.secondYellow, true);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 1);
});

test('TEST H: dismissed player and duplicate callbacks cannot issue another dismissal', () => {
  const { events, home, away, state, officials } = harness();
  officials.processIncident(home, { victim: away, incident: { ...seriousIncident, incidentId: 'dismissal-once' }, evaluation: scoreFoulIncident(seriousIncident) });
  state.clockSeconds += 2;
  const later = officials.processIncident(home, { victim: away, incident: { ...seriousIncident, incidentId: 'new-after-dismissal' }, evaluation: scoreFoulIncident(seriousIncident) });
  officials.processIncident(home, { victim: away, incident: { ...seriousIncident, incidentId: 'dismissal-once' }, evaluation: scoreFoulIncident(seriousIncident) });
  assert.equal(later.ignored, true);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 1);
});

test('TEST I: replaying a processed incident cannot create live referee events', () => {
  const { events, home, away, officials } = harness();
  officials.processIncident(home, { victim: away, incident: { incidentId: 'live-then-replay' }, evaluation: minorEvaluation });
  const replayResult = officials.processIncident(home, { victim: away, incident: { incidentId: 'live-then-replay', source: 'replay' }, evaluation: minorEvaluation });
  assert.equal(replayResult.duplicate, true);
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card' || event.type === 'red_card').length, 0);
});

test('TEST J: card notification re-entry cannot issue a second disciplinary event', () => {
  const { events, home, away, officials } = harness();
  const args = { victim: away, incident: { ...recklessIncident, incidentId: 'notification-reentry' }, evaluation: scoreFoulIncident(recklessIncident) };
  events.on('yellow_card', () => officials.processIncident(home, args));
  officials.processIncident(home, args);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 1);
  assert.equal(officials.getIncidentDiagnostics().find((row) => row.incidentId === 'notification-reentry').status, 'PROCESSED');
});

test('tackle identity stays stable across detection callbacks and changes only for a new tackle', () => {
  const player = { id: 'home-tackler' };
  const first = startTackle(player, 0.28);
  assert.equal(player.tackleIncidentId, first);
  assert.equal(player.tackleIncidentId, first);
  const second = startTackle(player, 0.28);
  assert.notEqual(second, first);
  assert.equal(player.tackleSequence, 2);
});

test('expired diagnostic records are cleaned without forgetting processed incident IDs', () => {
  const { events, home, away, state, ball, officials } = harness();
  officials.processIncident(home, { victim: away, incident: { incidentId: 'retained-dedupe-id' }, evaluation: minorEvaluation });
  state.clockSeconds += 91;
  officials.update(0, ball);
  assert.equal(officials.getIncidentDiagnostics().some((row) => row.incidentId === 'retained-dedupe-id'), false);
  assert.equal(officials.processIncident(home, { victim: away, incident: { incidentId: 'retained-dedupe-id' }, evaluation: minorEvaluation }).duplicate, true);
  assert.equal(events.getLog().filter((event) => event.type === 'foul').length, 1);
});

test('persistent minor infringement cautions at the threshold, not on every later minor foul', () => {
  const { events, home, away, state, officials } = harness();
  for (let index = 0; index < 4; index += 1) {
    const result = officials.processIncident(home, { victim: away, incident: { incidentId: `persistent-minor-${index}` }, evaluation: minorEvaluation });
    if (index === 2) assert.equal(result.yellow, true);
    if (index === 3) assert.equal(result.yellow, false);
    state.clockSeconds += 1;
  }
  assert.equal(events.getLog().filter((event) => event.type === 'referee_warning').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 1);
  assert.equal(events.getLog().filter((event) => event.type === 'red_card').length, 0);
});

test('a tactical foul stopping a promising attack is cautioned based on incident context', () => {
  const { events, home, away, officials } = harness();
  const scored = { severity: 'minor', score: 0.56, foul: true, directRed: false, yellowConsideration: true };
  const result = officials.processIncident(home, {
    victim: away,
    attack: away,
    incident: { incidentId: 'tactical-foul', victimHasBall: true, attackingOpportunity: true, tacticalFoul: true },
    evaluation: scored,
  });
  assert.equal(result.yellow, true);
  assert.equal(events.getLog().filter((event) => event.type === 'yellow_card').length, 1);
});

test('advantage continues when possession remains and returns to the foul if possession is lost', () => {
  const continuing = harness();
  continuing.officials.processIncident(continuing.home, {
    victim: continuing.away,
    attack: continuing.away,
    incident: { incidentId: 'advantage-success', victimHasBall: true, openPossessionAdvantage: true },
    evaluation: { severity: 'minor', score: 0.56, foul: true, directRed: false, yellowConsideration: false },
  });
  continuing.state.clockSeconds = 10;
  continuing.officials.update(0, continuing.ball);
  assert.equal(continuing.events.getLog().find((event) => event.type === 'advantage_ended')?.successful, true);
  assert.equal(continuing.events.getLog().some((event) => event.type === 'free_kick'), false);

  const failed = harness();
  failed.officials.processIncident(failed.home, {
    victim: failed.away,
    attack: failed.away,
    incident: { incidentId: 'advantage-failed', victimHasBall: true, openPossessionAdvantage: true },
    evaluation: { severity: 'minor', score: 0.56, foul: true, directRed: false, yellowConsideration: false },
  });
  failed.ball.ownerId = failed.home.id;
  failed.officials.update(0, failed.ball);
  assert.equal(failed.events.getLog().find((event) => event.type === 'advantage_ended')?.successful, false);
  assert.equal(failed.events.getLog().filter((event) => event.type === 'free_kick').length, 1);
});

test('offside position alone is ignored until the player becomes involved', () => {
  const passer = { id: 'passer', teamId: 'home', x: 0, z: 0 };
  const receiver = { id: 'runner', teamId: 'home', x: 18, z: 0 };
  const defenders = [
    { id: 'd1', teamId: 'away', x: 16, z: 0 },
    { id: 'd2', teamId: 'away', x: 10, z: 5 },
  ];
  const snapshot = captureOffsideSnapshot(passer, [passer, receiver, ...defenders], 1, 0);
  const standing = evaluateOffsideInvolvement(snapshot, receiver, []);
  assert.equal(standing.offside, false);
  const involved = evaluateOffsideInvolvement(snapshot, receiver, [defenders[0]], snapshot.ballProgress, true);
  assert.equal(involved.offside, true);
  assert.equal(involved.reason, 'interfered with an opponent');
});

test('VAR freezes the match clock, resolves once, and preserves the review decision', () => {
  const { events, state, officials } = harness();
  const clockBeforeReview = state.clockSeconds;
  assert.equal(officials.requestReview('goal', { team: 'home', scorerId: 'home-1' }), true);
  assert.equal(state.phase, 'VAR_REVIEW');
  assert.equal(officials.requestReview('goal', { team: 'home', scorerId: 'home-1' }), false);
  assert.equal(state.clockSeconds, clockBeforeReview);
  assert.equal(officials.resolveReview('goal_disallowed').decision, 'goal_disallowed');
  assert.equal(officials.stepReview(0.1).decision, 'goal_disallowed');
  assert.equal(officials.stepReview(3), null);
  assert.equal(events.getLog().filter((event) => event.type === 'var_review_start').length, 1);
});
