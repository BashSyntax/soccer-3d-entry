// Simplified, deterministic match officials. This is an arcade rules model, not
// a claim of professional-grade officiating accuracy.
export const VAR_REVIEW_TYPES = new Set(['goal', 'penalty', 'direct_red_card', 'mistaken_identity']);

export const REFEREE_PERSONALITIES = Object.freeze({
  strict: { foulThreshold: 0.46, recklessThreshold: 0.64, seriousThreshold: 0.89, yellowThreshold: 0.69, redThreshold: 0.97, persistentMinorCount: 3 },
  balanced: { foulThreshold: 0.52, recklessThreshold: 0.70, seriousThreshold: 0.93, yellowThreshold: 0.74, redThreshold: 0.985, persistentMinorCount: 3 },
  lenient: { foulThreshold: 0.61, recklessThreshold: 0.79, seriousThreshold: 0.96, yellowThreshold: 0.83, redThreshold: 0.995, persistentMinorCount: 4 },
});

export const FOUL_SEVERITY_WEIGHTS = Object.freeze({
  contactIntensity: 0.24,
  tackleSpeed: 0.18,
  approach: 0.16,
  rearApproach: 0.14,
  ballOutOfReach: 0.12,
  impediment: 0.16,
});

function clamp01(value) { return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)); }

// Evidence score for one collision incident. Ordinary contact never enters
// the foul pipeline unless there was an active challenge and an actual impact.
export function scoreFoulIncident(incident, personality = 'balanced', weights = FOUL_SEVERITY_WEIGHTS) {
  const tuning = REFEREE_PERSONALITIES[personality] ?? REFEREE_PERSONALITIES.balanced;
  const score = {
    contactIntensity: clamp01((incident.contactIntensity ?? 0) / 12),
    tackleSpeed: clamp01((incident.tackleSpeed ?? 0) / 15),
    approach: clamp01(incident.approach ?? 0),
    rearApproach: clamp01(incident.rearApproach ?? 0),
    ballOutOfReach: clamp01(((incident.ballDistance ?? 0) - 1.25) / 3.5),
    impediment: incident.victimImpeded ? 1 : 0,
  };
  let value = Object.keys(FOUL_SEVERITY_WEIGHTS).reduce((sum, key) => sum + score[key] * (weights[key] ?? 0), 0);
  if (incident.ballTouchedFirst) value -= 0.52;
  value = clamp01(value);
  let severity = 'none';
  if (incident.actualContact && incident.tackleActive && (incident.victimHasBall || incident.ballDistance <= 3.6)) {
    if (value >= tuning.seriousThreshold) severity = 'serious';
    else if (value >= tuning.recklessThreshold) severity = 'reckless';
    else if (value >= tuning.foulThreshold) severity = 'minor';
  }
  const directRed = severity === 'serious'
    && value >= tuning.redThreshold
    && (incident.tackleSpeed ?? 0) >= 12
    && (incident.rearApproach ?? 0) >= 0.72
    && (incident.contactIntensity ?? 0) >= 10;
  return {
    score: value,
    severity,
    foul: severity !== 'none',
    directRed,
    yellowConsideration: severity === 'reckless' || severity === 'serious' || Boolean(incident.tacticalFoul),
    factors: score,
  };
}

export function captureOffsideSnapshot(passer, players, attackDir, playedBallX = passer.x) {
  const opponents = players
    .filter((p) => p.teamId !== passer.teamId && !p.sentOff)
    .map((p) => p.x * attackDir)
    .sort((a, b) => b - a);
  return {
    teamId: passer.teamId,
    passerId: passer.id,
    ballProgress: playedBallX * attackDir,
    secondLastOpponent: opponents[1] ?? Infinity,
    candidates: players
      .filter((p) => p.teamId === passer.teamId && p.id !== passer.id && p.role !== 'GK')
      .map((p) => ({ id: p.id, progress: p.x * attackDir, z: p.z })),
  };
}

export function evaluateOffsideInvolvement(snapshot, receiver, defenders, ballProgress = snapshot?.ballProgress, activeInvolvement = false) {
  if (!snapshot || !receiver || receiver.teamId !== snapshot.teamId) return { offside: false, reason: 'no attacking involvement' };
  if (!activeInvolvement) return { offside: false, reason: 'offside position only' };
  const candidate = snapshot.candidates.find((p) => p.id === receiver.id);
  if (!candidate || candidate.progress <= Math.max(snapshot.secondLastOpponent, ballProgress) + 0.12) {
    return { offside: false, reason: 'onside at the pass' };
  }
  // Involvement is limited to the player who receives/touches the pass. Merely
  // standing in an offside position is not penalized by this model.
  const challenged = defenders.some((d) => Math.hypot(d.x - receiver.x, d.z - receiver.z) < 2.6);
  const lineProgress = Math.max(snapshot.secondLastOpponent, ballProgress);
  const attackDir = snapshot.teamId === 'home' ? 1 : -1;
  return { offside: true, reason: challenged ? 'interfered with an opponent' : 'played the ball', playerId: receiver.id, lineX: lineProgress * attackDir, candidateX: candidate.progress * attackDir };
}

export function createRefereeDecisionSystem({ events, state, players, referee, ball }) {
  const cautions = new Map();
  const processedIncidents = new Set();
  const reviewDecisions = new Set();
  const incidentRecords = new Map();
  const maxIncidentRecords = 4096;
  const incidentRecordTtl = 90;
  let fallbackIncidentSequence = 0;
  let debugLogging = false;
  let personality = REFEREE_PERSONALITIES[state.refereePersonality] ? state.refereePersonality : 'balanced';
  let advantage = null;
  let pendingReview = null;
  let resolvedReview = null;

  function awardRestart(teamId, x, z, penalty = false) {
    if (!ball) return null;
    const attackDir = teamId === 'home' ? 1 : -1;
    const spotX = penalty ? attackDir * 25 : Math.max(-34, Math.min(34, x));
    const spotZ = penalty ? 0 : Math.max(-21, Math.min(21, z));
    const taker = players
      .filter((p) => p.teamId === teamId && !p.sentOff && p.role !== 'GK')
      .sort((a, b) => Math.hypot(a.x - spotX, a.z - spotZ) - Math.hypot(b.x - spotX, b.z - spotZ))[0];
    if (taker) {
      taker.x = spotX - attackDir * 1.15;
      taker.z = spotZ;
      taker.vx = 0;
      taker.vz = 0;
      taker.facing = attackDir > 0 ? Math.PI / 2 : -Math.PI / 2;
      if (teamId === 'home') state.controlledId = taker.id;
    }
    ball.x = spotX;
    ball.y = 0.42;
    ball.z = spotZ;
    ball.vx = 0; ball.vy = 0; ball.vz = 0;
    ball.ownerId = taker?.id ?? null;
    ball.lastTouchTeam = teamId;
    ball.lastTouchPlayerId = taker?.id ?? null;
    ball.offsideSnapshot = null;
    state.stealCooldown = 1.1;
    return taker;
  }

  function disciplineRecord(playerId) {
    if (!cautions.has(playerId)) {
      cautions.set(playerId, {
        yellowCards: 0,
        redCardStatus: false,
        pendingDisciplinaryIncident: null,
        processedDisciplinaryIncidents: new Set(),
        minorIncidents: [],
        history: [],
        totalFouls: 0,
      });
    }
    return cautions.get(playerId);
  }

  function incidentRecord(incidentId, player, incident) {
    let record = incidentRecords.get(incidentId);
    if (!record) {
      record = {
        incidentId,
        playerId: player?.id ?? null,
        incidentType: incident.incidentType ?? (incident.tackleActive ? 'tackle' : 'challenge'),
        detectionCallbacks: 0,
        foulEvents: 0,
        cardEvaluations: 0,
        foulDecision: 'PENDING',
        disciplinaryDecision: 'PENDING',
        duplicateCallbacks: 0,
        status: 'RECEIVED',
        lastSeen: state.clockSeconds,
      };
      incidentRecords.set(incidentId, record);
    }
    record.detectionCallbacks += 1;
    record.lastSeen = state.clockSeconds;
    return record;
  }

  function logIncident(record, duplicate = false) {
    if (!debugLogging) return;
    console.debug('[REFEREE]', {
      incidentId: record.incidentId,
      playerId: record.playerId,
      incidentType: record.incidentType,
      detectionCallbacks: record.detectionCallbacks,
      foulEvents: record.foulEvents,
      cardEvaluations: record.cardEvaluations,
      foulDecision: record.foulDecision,
      disciplinaryDecision: duplicate ? 'DUPLICATE INCIDENT IGNORED' : record.disciplinaryDecision,
      status: duplicate ? 'DUPLICATE_IGNORED' : record.status,
    });
  }

  function cleanIncidentRecords() {
    const now = state.clockSeconds;
    for (const [id, record] of incidentRecords) {
      if (now - record.lastSeen > incidentRecordTtl && record.status !== 'PROCESSING') incidentRecords.delete(id);
    }
    if (incidentRecords.size > maxIncidentRecords) {
      const oldest = [...incidentRecords.values()]
        .filter((record) => record.status !== 'PROCESSING')
        .sort((a, b) => a.lastSeen - b.lastSeen);
      for (let i = 0; i < oldest.length && incidentRecords.size > maxIncidentRecords; i += 1) {
        incidentRecords.delete(oldest[i].incidentId);
      }
    }
  }

  function processIncident(player, { victim = null, incident = {}, evaluation = null, attack = null, reason = 'challenge' } = {}) {
    const now = state.clockSeconds;
    const pairKey = [player?.id ?? 'unknown', victim?.id ?? 'unknown'].sort().join(':');
    const incidentId = incident.incidentId ?? `${state.half}:${pairKey}:unkeyed:${++fallbackIncidentSequence}`;
    const audit = incidentRecord(incidentId, player, incident);
    if (processedIncidents.has(incidentId)) {
      audit.duplicateCallbacks += 1;
      logIncident(audit, true);
      return { duplicate: true, incidentId };
    }

    // JavaScript event callbacks are synchronous, but reserve identity before
    // scoring or emitting events so re-entrant listeners cannot process it.
    processedIncidents.add(incidentId);
    audit.status = 'INCIDENT_RECEIVED';
    if (incident.source === 'replay') {
      audit.status = 'PROCESSED';
      audit.foulDecision = 'REPLAY_IGNORED';
      audit.disciplinaryDecision = 'NO_CARD';
      logIncident(audit);
      return { ignored: true, replay: true, incidentId };
    }
    if (!player || player.sentOff) {
      audit.status = 'PROCESSED';
      audit.foulDecision = 'IGNORED_SENT_OFF';
      audit.disciplinaryDecision = 'NO_CARD';
      logIncident(audit);
      return { ignored: true, sentOff: Boolean(player?.sentOff), incidentId };
    }

    audit.status = 'INCIDENT_VALIDATED';
    const scored = evaluation ?? scoreFoulIncident(incident, personality);
    audit.status = 'FOUL_CLASSIFIED';
    if (!scored.foul) {
      audit.status = 'PROCESSED';
      audit.foulDecision = 'NO_FOUL';
      audit.disciplinaryDecision = 'NO_CARD';
      logIncident(audit);
      return { ...scored, ignored: true, incidentId };
    }

    const tuning = REFEREE_PERSONALITIES[personality];
    const record = disciplineRecord(player.id);
    record.minorIncidents = record.minorIncidents.filter((time) => now - time <= 60);
    record.history = record.history.filter((entry) => now - entry.time <= 60);
    record.pendingDisciplinaryIncident = incidentId;
    record.history.push({ time: now, severity: scored.severity, incidentId });
    record.totalFouls += 1;
    if (scored.severity === 'minor') record.minorIncidents.push(now);
    const minorCount = record.minorIncidents.length;
    const persistent = scored.severity === 'minor'
      && minorCount >= tuning.persistentMinorCount
      && minorCount % tuning.persistentMinorCount === 0;
    const warningDue = scored.severity === 'minor'
      && minorCount >= tuning.persistentMinorCount - 1
      && minorCount % tuning.persistentMinorCount === tuning.persistentMinorCount - 1;
    const tacticalYellow = Boolean(incident.tacticalFoul) && scored.score >= tuning.foulThreshold;
    const cardEligible = scored.directRed
      || (scored.yellowConsideration && scored.score >= tuning.yellowThreshold)
      || tacticalYellow
      || persistent;
    const cardEvaluationAttempted = scored.directRed
      || scored.yellowConsideration
      || Boolean(incident.tacticalFoul)
      || persistent
      || (scored.severity === 'minor' && minorCount >= tuning.persistentMinorCount - 1);
    if (cardEvaluationAttempted) audit.cardEvaluations += 1;
    if (cardEvaluationAttempted) audit.status = 'DISCIPLINE_EVALUATED';
    const yellow = !scored.directRed && cardEligible;
    const secondYellow = yellow && record.yellowCards >= 1 && !record.redCardStatus;
    const red = scored.directRed || secondYellow;
    if (yellow) record.yellowCards += 1;
    if (red) {
      record.redCardStatus = true;
      player.redCardOrigin = { x: player.x, z: player.z };
      player.sentOff = true;
      player.x = 100; player.z = 100; player.vx = 0; player.vz = 0;
    }
    record.processedDisciplinaryIncidents.add(incidentId);
    record.pendingDisciplinaryIncident = null;
    audit.foulEvents = 1;
    audit.foulDecision = `FOUL_${scored.severity.toUpperCase()}`;
    audit.disciplinaryDecision = red ? (scored.directRed ? 'DIRECT_RED' : 'SECOND_YELLOW_RED') : (yellow ? 'YELLOW' : 'NO_CARD');
    audit.status = 'DECISION_COMMITTED';
    state.stats.fouls[player.teamId] += 1;
    const stats = state.stats.playerStats[player.id];
    if (stats) stats.fouls += 1;
    if (warningDue) events.emit('referee_warning', { team: player.teamId, playerId: player.id, reason: 'persistent infringement', incidentId });
    const promisingAttack = Boolean(attack && incident.victimHasBall && (incident.attackingOpportunity || incident.openPossessionAdvantage));
    events.emit('foul', {
      team: player.teamId,
      playerId: player.id,
      victimId: victim?.id ?? null,
      reason,
      severity: scored.severity,
      severityScore: scored.score,
      dangerous: scored.severity === 'serious' || scored.directRed,
      incidentId,
      advantage: promisingAttack,
    });
    if (yellow) events.emit('yellow_card', { team: player.teamId, playerId: player.id, reason, incidentId, persistent, secondYellow });
    if (red) events.emit('red_card', { team: player.teamId, playerId: player.id, reason, direct: scored.directRed, secondYellow, incidentId });
    if (yellow || red) {
      state.refereeBannerTimer = 2.6;
      state.banner = {
        visible: true,
        kicker: 'REFEREE',
        title: red ? 'RED CARD' : 'YELLOW CARD',
        sub: `#${player.number ?? ''} ${player.name ?? 'PLAYER'} • ${reason.toUpperCase()}`,
        away: player.teamId === 'away',
      };
    }
    if (promisingAttack) {
      const attackDir = attack.teamId === 'home' ? 1 : -1;
      const inPenaltyArea = attack.x * attackDir > 27 && Math.abs(attack.z) < 10;
      if (inPenaltyArea) {
        awardRestart(attack.teamId, attack.x, attack.z, true);
        events.emit('penalty', { team: attack.teamId, playerId: attack.id, foulerId: player.id });
        requestReview('penalty', { team: attack.teamId, playerId: attack.id, foulerId: player.id });
      } else {
        advantage = { teamId: attack.teamId, playerId: player.id, incidentId, expiresAt: state.clockSeconds + 1.6 };
        events.emit('advantage', { team: attack.teamId, foulerId: player.id, incidentId });
      }
    } else {
      const awardedTeam = player.teamId === 'home' ? 'away' : 'home';
      awardRestart(awardedTeam, victim?.x ?? player.x, victim?.z ?? player.z);
      events.emit('free_kick', { team: awardedTeam, playerId: player.id, incidentId });
    }
    if (scored.directRed) requestReview('direct_red_card', { team: player.teamId, playerId: player.id, incidentId });
    if (warningDue && !yellow && !red) {
      state.refereeBannerTimer = 2.2;
      state.banner = { visible: true, kicker: 'REFEREE WARNING', title: 'WATCH YOUR CHALLENGES', sub: `#${player.number ?? ''} ${player.name ?? 'PLAYER'} • PERSISTENT INFRINGEMENT`, away: player.teamId === 'away' };
    }
    audit.status = 'PROCESSED';
    logIncident(audit);
    return { ...scored, yellow, red, secondYellow, advantage: promisingAttack, incidentId };
  }

  function setPersonality(id) {
    if (!REFEREE_PERSONALITIES[id]) return false;
    personality = id;
    state.refereePersonality = id;
    events.emit('referee_personality', { personality: id });
    return true;
  }

  function update(dt, ball) {
    for (const [playerId, record] of cautions) {
      record.minorIncidents = record.minorIncidents.filter((time) => state.clockSeconds - time <= 60);
      record.history = record.history.filter((entry) => state.clockSeconds - entry.time <= 60);
      if (record.minorIncidents.length === 0 && record.yellowCards === 0) cautions.delete(playerId);
    }
    cleanIncidentRecords();
    if (advantage) {
      const ownerTeam = players.find((p) => p.id === ball.ownerId)?.teamId ?? null;
      const expired = state.clockSeconds >= advantage.expiresAt;
      if (ownerTeam === advantage.teamId && expired) {
        events.emit('advantage_ended', { team: advantage.teamId, foulPlayerId: advantage.playerId, successful: true, incidentId: advantage.incidentId });
        advantage = null;
      } else if ((ownerTeam && ownerTeam !== advantage.teamId) || (expired && !ownerTeam)) {
        events.emit('advantage_ended', { team: advantage.teamId, foulPlayerId: advantage.playerId, successful: false, incidentId: advantage.incidentId });
        const fouler = players.find((p) => p.id === advantage.playerId);
        awardRestart(advantage.teamId, fouler?.x ?? ball.x, fouler?.z ?? ball.z);
        events.emit('free_kick', { team: advantage.teamId, playerId: advantage.playerId, incidentId: advantage.incidentId });
        advantage = null;
      }
    }
    if (referee && state.phase === 'PLAYING') {
      const targetX = Math.max(-24, Math.min(24, ball.x * 0.65));
      const targetZ = ball.z >= 0 ? Math.max(-18, ball.z - 10) : Math.min(18, ball.z + 10);
      referee.targetX = targetX;
      referee.targetZ = targetZ;
    }
  }

  function requestReview(type, details = {}) {
    if (!VAR_REVIEW_TYPES.has(type) || pendingReview) return false;
    const id = `${state.half}:${Math.floor(state.clockSeconds * 10)}:${type}:${details.playerId ?? details.team ?? ''}`;
    if (reviewDecisions.has(id)) return false;
    reviewDecisions.add(id);
    pendingReview = { id, type, details, elapsed: 0, duration: 2.4 };
    state.reviewResumePhase = state.reviewResumePhase ?? state.phase;
    state.phase = 'VAR_REVIEW';
    state.phaseTimer = 2.4;
    state.varDecision = `CHECKING ${type.replaceAll('_', ' ').toUpperCase()}`;
    state.banner = { visible: true, kicker: 'VAR REVIEW', title: state.varDecision, sub: 'REFEREE REVIEW IN PROGRESS', away: false };
    events.emit('var_review_start', { reviewType: type, ...details });
    return true;
  }

  function stepReview(dt) {
    if (!pendingReview) return null;
    if (resolvedReview) {
      const result = resolvedReview;
      resolvedReview = null;
      pendingReview = null;
      return result;
    }
    pendingReview.elapsed += dt;
    if (pendingReview.elapsed < pendingReview.duration) return null;
    const result = { ...pendingReview, decision: pendingReview.details.reviewOutcome ?? 'confirmed' };
    pendingReview = null;
    events.emit('var_review_end', { reviewType: result.type, decision: result.decision, ...result.details });
    return result;
  }

  function resolveReview(decision = 'confirmed') {
    if (!pendingReview) return null;
    const allowed = new Set(['confirmed', 'goal_disallowed', 'penalty_overturned', 'red_card_confirmed', 'no_violation', 'mistaken_identity_corrected']);
    const result = { ...pendingReview, decision: allowed.has(decision) ? decision : 'confirmed' };
    events.emit('var_review_end', { reviewType: result.type, decision: result.decision, ...result.details });
    resolvedReview = result;
    return result;
  }

  function setDebugLogging(enabled) {
    debugLogging = Boolean(enabled);
    return debugLogging;
  }

  function getIncidentDiagnostics() {
    return [...incidentRecords.values()].map((record) => ({ ...record }));
  }

  function overturnRedCard(playerId) {
    const record = disciplineRecord(playerId);
    record.redCardStatus = false;
    record.yellowCards = 0;
    return true;
  }

  function reset() {
    cautions.clear();
    processedIncidents.clear();
    reviewDecisions.clear();
    incidentRecords.clear();
    fallbackIncidentSequence = 0;
    advantage = null;
    pendingReview = null;
    resolvedReview = null;
  }
  return {
    processIncident,
    setPersonality,
    setDebugLogging,
    getIncidentDiagnostics,
    update,
    requestReview,
    stepReview,
    resolveReview,
    awardRestart,
    overturnRedCard,
    reset,
    get personality() { return personality; },
    get pendingReview() { return pendingReview; },
    get cautions() { return cautions; },
  };
}
