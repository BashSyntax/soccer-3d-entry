import * as THREE from 'three';
import { CLUB_BADGES, DIFFICULTIES, FORMATIONS, INITIAL_BENCH, KIT_PRESETS, MATCH, NATIONS, OPPONENT_CLUBS, PHYSICS, PITCH, TACTIC_OPTIONS, TEAMS } from './config.js';
import { animatePlayerRig, applyClubKitColors, applyPlayerUpgrade, createPlayerRig, createRefereeRig } from './players.js';
import { kickBall, resetBallToCenter, stepBallPhysics } from './ball.js';
import { clampToPitch, findBestPassTarget, movePlayerToward, startTackle, updateTeamTactics } from './tactics.js';
import { createCelebrationSystem } from './celebrations.js';
import { createPresentationDirector } from './presentation.js';
import { createMatchEventBus } from './matchEvents.js';
import { captureOffsideSnapshot, createRefereeDecisionSystem, evaluateOffsideInvolvement, scoreFoulIncident } from './referee.js';
import { chooseAdaptiveMentality, getFormationOffsets } from './footballAI.js';

export function createMatchEngine(scene, stadium, ball, audio, cameraRig, market = null, competitions = null, atmosphere = null, replay = null, eventBus = null) {
  const celebrations = createCelebrationSystem();
  const presentation = createPresentationDirector();
  const events = eventBus ?? createMatchEventBus();
  const players = [];
  for (const teamId of ['home', 'away']) {
    for (const spec of TEAMS[teamId].roster) {
      const player = createPlayerRig(teamId, spec);
      scene.add(player.mesh);
      players.push(player);
    }
  }
  const referee = createRefereeRig();
  scene.add(referee.mesh);
  const offsideLine = new THREE.Mesh(
    new THREE.PlaneGeometry(0.12, PITCH.halfWidth * 2),
    new THREE.MeshBasicMaterial({ color: '#77d7ff', transparent: true, opacity: 0.88, depthWrite: false, side: THREE.DoubleSide }),
  );
  offsideLine.rotation.x = -Math.PI / 2;
  offsideLine.position.y = 0.055;
  offsideLine.visible = false;
  scene.add(offsideLine);
  let offsideLineTimer = 0;

  const bench = INITIAL_BENCH.map((p) => ({ ...p }));

  const state = {
    phase: 'TITLE',
    reviewResumePhase: null,
    varDecision: '',
    pendingGoalDecision: null,
    difficultyId: 'pro',
    refereePersonality: 'balanced',
    formationId: '4-3-3',
    awayFormationId: '4-4-2',
    tactics: {
      pressing: 'balanced',
      passing: 'mixed',
      mentality: 'balanced',
      style: 'balanced',
    },
    homeClub: {
      name: 'SOLARIS FC',
      code: 'SOL',
      nationId: 'eng',
      badgeId: 'star',
      kitId: 'solar-gold',
      pattern: 'sash',
      primaryHex: '#f5b324',
      secondaryHex: '#151c28',
      accentHex: '#ffe27a',
      gkHex: '#25b864',
    },
    opponentClub: OPPONENT_CLUBS[0],
    fixtureLabel: 'EXHIBITION QUICK MATCH',
    half: 1,
    clockSeconds: 0,
    phaseTimer: 0,
    introProgress: 0,
    slowMoTimer: 0,
    score: { home: 0, away: 0 },
    possessionTeam: null,
    counterWindowTeam: null,
    counterWindowTimer: 0,
    controlledId: 'h-fw',
    lastGoalTeam: null,
    lastGoalSide: null,
    lastGoalScorer: '',
    lastGoalScorerId: null,
    lastGoalAssist: '',
    scorePulseTeam: null,
    scorePulseTimer: 0,
    lastRewardText: '',
    lastCompetitionNote: '',
    banner: { visible: false, kicker: '', title: '', sub: '', away: false },
    stats: {
      possessionTicks: { home: 1, away: 1 },
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      passesAttempted: { home: 0, away: 0 },
      interceptions: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      playerStats: {},
      scorers: [],
    },
    stealCooldown: 0,
    enableSaveCinematics: true,
    saveCinematic: {
      active: false,
      timer: 0,
      slowMo: 0,
      gkId: null,
      lastSave: null,
    },
  };
  const officials = createRefereeDecisionSystem({ events, state, players, referee, ball });
  events.on('offside', (evt) => {
    if (!Number.isFinite(evt.lineX)) return;
    offsideLine.position.x = evt.lineX;
    offsideLine.visible = true;
    offsideLineTimer = 2.8;
  });
  events.on('var_review_start', (evt) => {
    replay?.markGoalEvent({ scorerName: `${evt.reviewType.toUpperCase()} REVIEW`, scoringTeam: evt.team ?? 'home' });
    replay?.startReplay(players);
  });

  function getPlayerStat(playerId) {
    if (!playerId) return null;
    if (!state.stats.playerStats[playerId]) {
      state.stats.playerStats[playerId] = {
        goals: 0,
        assists: 0,
        shots: 0,
        shotsOnTarget: 0,
        passes: 0,
        passesCompleted: 0,
        saves: 0,
        tackles: 0,
        fouls: 0,
      };
    }
    return state.stats.playerStats[playerId];
  }

  function getManualTacticsConfig(teamId = 'home') {
    const scoreDiff = state.score[teamId] - state.score[teamId === 'home' ? 'away' : 'home'];
    const secondsRemaining = Math.max(0, MATCH.halfDurationSeconds * 2 - state.clockSeconds);
    const isHome = teamId === 'home';
    const pressingId = isHome ? state.tactics.pressing : (scoreDiff < 0 && secondsRemaining < 42 ? 'high' : (scoreDiff > 0 && secondsRemaining < 22 ? 'low' : 'balanced'));
    const passingId = isHome ? state.tactics.passing : (scoreDiff < 0 && secondsRemaining < 42 ? 'direct' : 'mixed');
    const mentalityBase = isHome ? state.tactics.mentality : (scoreDiff < 0 ? 'attacking' : 'balanced');
    const mentalityId = chooseAdaptiveMentality(mentalityBase, { scoreDiff, secondsRemaining });
    const styleId = isHome ? state.tactics.style : (scoreDiff < 0 && secondsRemaining < 42 ? 'counter' : 'balanced');
    const pr = TACTIC_OPTIONS.pressing.find((o) => o.id === pressingId) ?? TACTIC_OPTIONS.pressing[1];
    const pa = TACTIC_OPTIONS.passing.find((o) => o.id === passingId) ?? TACTIC_OPTIONS.passing[1];
    const me = TACTIC_OPTIONS.mentality.find((o) => o.id === mentalityId) ?? TACTIC_OPTIONS.mentality[1];
    const style = TACTIC_OPTIONS.style.find((o) => o.id === styleId) ?? TACTIC_OPTIONS.style[0];
    return { ...pr, ...pa, ...me, ...style, mentalityId, styleId, scoreDiff, secondsRemaining };
  }

  function setOpponentClub(club) {
    if (!club) return;
    state.opponentClub = club;
    for (const p of players) {
      if (p.teamId === 'away') {
        applyClubKitColors(p, club, 'sash');
      }
    }
  }

  function updateHomeClub(patch) {
    if (patch.name !== undefined) {
      const clean = String(patch.name).trim().toUpperCase().slice(0, 18) || 'SOLARIS FC';
      state.homeClub.name = clean;
      if (!patch.code) {
        const letters = clean.replace(/[^A-Z]/g, '');
        state.homeClub.code = (letters.slice(0, 3) || 'SOL').padEnd(3, 'X');
      }
      competitions?.setHomeClubName(clean);
    }
    if (patch.code !== undefined) {
      state.homeClub.code = String(patch.code).trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3) || 'SOL';
    }
    if (patch.nationId && NATIONS.some((n) => n.id === patch.nationId)) {
      state.homeClub.nationId = patch.nationId;
    }
    if (patch.badgeId && CLUB_BADGES.some((b) => b.id === patch.badgeId)) {
      state.homeClub.badgeId = patch.badgeId;
    }
    if (patch.kitId) {
      const kit = KIT_PRESETS.find((k) => k.id === patch.kitId);
      if (kit) {
        state.homeClub.kitId = kit.id;
        state.homeClub.primaryHex = kit.primaryHex;
        state.homeClub.secondaryHex = kit.secondaryHex;
        state.homeClub.accentHex = kit.accentHex;
      }
    }
    if (patch.pattern) {
      state.homeClub.pattern = patch.pattern;
    }
    for (const p of players) {
      if (p.teamId === 'home') {
        applyClubKitColors(p, state.homeClub, state.homeClub.pattern);
      }
    }
  }

  function swapStarterWithBench(starterId, benchIndex) {
    const starter = players.find((p) => p.id === starterId && p.teamId === 'home');
    const sub = bench[benchIndex];
    if (!starter || !sub) return false;
    if ((starter.role === 'GK') !== (sub.role === 'GK')) return false;

    const outgoing = {
      id: `bench-${starter.number}-${starter.name}`,
      number: starter.number,
      name: starter.name,
      role: starter.role,
      ovr: starter.ovr,
      pace: starter.pace,
      shot: starter.shot,
      pass: starter.pass,
      morale: Math.round(starter.morale),
      stamina: Math.round(starter.stamina),
      skin: '#d89b72',
      hair: '#1a1715',
    };
    applyPlayerUpgrade(starter, sub);
    bench[benchIndex] = outgoing;
    if (state.phase === 'PLAYING' || state.phase === 'KICKOFF') {
      atmosphere?.pushAnnouncement('SUBSTITUTION', `▲ #${sub.number} ${sub.name} IN  •  ▼ #${outgoing.number} ${outgoing.name} OUT`, 3.6);
      audio.playWhistle(false);
    }
    return true;
  }

  function runTeamTalkRecovery() {
    for (const p of players) {
      if (p.teamId === 'home') {
        p.morale = Math.min(100, p.morale + 10);
        p.stamina = Math.min(100, p.stamina + 20);
      }
    }
    for (const b of bench) {
      b.morale = Math.min(100, b.morale + 10);
      b.stamina = 100;
    }
  }

  function returnToMainMenu() {
    state.phase = 'TITLE';
    state.banner.visible = false;
    celebrations.resetAllCelebrations(players);
    placePlayersForKickoff('home');
  }

  function getDifficulty() {
    return DIFFICULTIES[state.difficultyId] ?? DIFFICULTIES.pro;
  }

  function setDifficulty(id) {
    if (DIFFICULTIES[id]) state.difficultyId = id;
  }

  function setRefereePersonality(id) {
    return officials.setPersonality(id);
  }

  function setFormation(id) {
    if (!FORMATIONS[id]) return;
    state.formationId = id;
    applyTeamFormation('home', id);
  }

  function applyTeamFormation(teamId, id) {
    const offsets = getFormationOffsets(id, TEAMS[teamId].attackDir);
    players.filter((p) => p.teamId === teamId).forEach((p, idx) => {
      const offset = offsets[idx];
      if (offset) p.formationTarget = { x: offset[0], z: offset[1] };
    });
  }

  function setTacticOption(category, id) {
    const options = TACTIC_OPTIONS[category];
    if (options?.some((option) => option.id === id)) state.tactics[category] = id;
  }

  function advanceFormationTransitions(dt) {
    const alpha = 1 - Math.exp(-Math.max(0, dt) * 3.5);
    for (const player of players) {
      const target = player.formationTarget;
      if (!target) continue;
      player.anchor.x += (target.x - player.anchor.x) * alpha;
      player.anchor.z += (target.z - player.anchor.z) * alpha;
      if (Math.hypot(target.x - player.anchor.x, target.z - player.anchor.z) < 0.12) {
        player.anchor.x = target.x;
        player.anchor.z = target.z;
        player.formationTarget = null;
      }
    }
  }

  function applySignedPlayer(spec) {
    const target = players.find((p) => p.id === spec.slotId);
    if (target) {
      // Move replaced starter to the reserve bench so the manager can swap anytime!
      bench.unshift({
        id: `bench-${target.number}-${target.name}`,
        number: target.number,
        name: target.name,
        role: target.role,
        ovr: target.ovr,
        pace: target.pace,
        shot: target.shot,
        pass: target.pass,
        morale: Math.round(target.morale),
        stamina: Math.round(target.stamina),
        skin: '#d89b72',
        hair: '#1a1715',
      });
      if (bench.length > 5) bench.pop();
      applyPlayerUpgrade(target, spec);
    }
  }

  function placePlayersForKickoff(kickoffTeam = 'home') {
    celebrations.resetAllCelebrations(players);
    for (const p of players) {
      if (p.sentOff) continue;
      p.x = p.anchor.x;
      p.z = p.anchor.z;
      p.vx = 0;
      p.vz = 0;
      p.facing = p.teamId === 'home' ? Math.PI / 2 : -Math.PI / 2;
      p.stamina = Math.min(100, p.stamina + 28);
      p.kickTimer = 0;
      p.tackleTimer = 0;
      p.diveTimer = 0;
      p.isPressing = false;
    }
    const starter = players.find((p) => p.id === (kickoffTeam === 'home' ? 'h-fw' : 'a-fw') && !p.sentOff);
    if (starter) {
      starter.x = kickoffTeam === 'home' ? -1.2 : 1.2;
      starter.z = 0;
    }
    state.controlledId = 'h-fw';
    resetBallToCenter(ball);
  }

  function positionPlayersForLineup(progress) {
    const t = Math.min(1, Math.max(0, progress));
    const home = players.filter((p) => p.teamId === 'home');
    const away = players.filter((p) => p.teamId === 'away');
    home.forEach((p, idx) => {
      const targetX = -4.2 - idx * 2.1;
      const targetZ = -2.2;
      p.x = targetX;
      p.z = -20 + (targetZ + 20) * t;
      p.vx = 0;
      p.vz = t < 0.95 ? 5.2 : 0;
      p.facing = 0;
    });
    away.forEach((p, idx) => {
      const targetX = 4.2 + idx * 2.1;
      const targetZ = -2.2;
      p.x = targetX;
      p.z = -20 + (targetZ + 20) * t;
      p.vx = 0;
      p.vz = t < 0.95 ? 5.2 : 0;
      p.facing = 0;
    });
    referee.x = 0;
    referee.z = -18 + 15.5 * t;
    referee.facing = 0;
  }

  function skipCinematic() {
    if (state.phase === 'PREMATCH_INTRO') {
      presentation.skipActivePresentation();
      cameraRig.resetReplayCameraState?.();
      state.phase = 'KICKOFF';
      state.phaseTimer = MATCH.kickoffFreezeSeconds;
      placePlayersForKickoff('home');
      state.banner = {
        visible: true,
        kicker: state.fixtureLabel,
        title: 'KICK OFF',
        sub: `${state.homeClub.name} vs ${state.opponentClub.name} • ${getDifficulty().label}`,
        away: false,
      };
      audio.playWhistle(false);
      events.emit('kickoff', { half: state.half });
    } else if (state.phase === 'GOAL_REPLAY') {
      replay?.stopReplay(players, referee, ball);
      cameraRig.resetReplayCameraState?.();
      state.phase = 'KICKOFF';
      state.phaseTimer = MATCH.kickoffFreezeSeconds;
      state.banner.visible = false;
      const concedingTeam = state.lastGoalTeam === 'home' ? 'away' : 'home';
      placePlayersForKickoff(concedingTeam);
      audio.playWhistle(false);
    } else if (state.phase === 'POSTMATCH_CINEMATIC') {
      presentation.skipActivePresentation();
      cameraRig.resetReplayCameraState?.();
      state.phase = 'FULLTIME';
      state.banner.visible = false;
    }
  }

  function startNewMatch(skipIntro = false) {
    officials.reset();
    state.reviewResumePhase = null;
    state.varDecision = '';
    state.pendingGoalDecision = null;
    state.possessionTeam = null;
    state.counterWindowTeam = null;
    state.counterWindowTimer = 0;
    for (const p of players) { p.sentOff = false; p.redCardOrigin = null; }
    applyTeamFormation('home', state.formationId);
    applyTeamFormation('away', state.awayFormationId);
    presentation.beginNewMatchSession();
    celebrations.resetAllCelebrations(players);
    if (competitions) {
      const fixture = competitions.getActiveFixture();
      state.fixtureLabel = fixture.label;
      setOpponentClub(fixture.opponent);
    }
    state.score.home = 0;
    state.score.away = 0;
    state.half = 1;
    state.clockSeconds = 0;
    state.slowMoTimer = 0;
    state.introProgress = 0;
    state.saveCinematic = { active: false, timer: 0, slowMo: 0, gkId: null, lastSave: null };
    state.lastCompetitionNote = '';
    state.stats = {
      possessionTicks: { home: 1, away: 1 },
      shots: { home: 0, away: 0 },
      shotsOnTarget: { home: 0, away: 0 },
      passes: { home: 0, away: 0 },
      passesAttempted: { home: 0, away: 0 },
      interceptions: { home: 0, away: 0 },
      fouls: { home: 0, away: 0 },
      corners: { home: 0, away: 0 },
      saves: { home: 0, away: 0 },
      playerStats: {},
      scorers: [],
    };
    for (const p of players) getPlayerStat(p.id);
    replay?.clear();
    ball.offsideSnapshot = null;
    resetBallToCenter(ball);
    audio.ensureContext();

    if (skipIntro) {
      state.phase = 'KICKOFF';
      state.phaseTimer = MATCH.kickoffFreezeSeconds;
      placePlayersForKickoff('home');
      audio.playWhistle(false);
      return;
    }

    state.phase = 'PREMATCH_INTRO';
    state.phaseTimer = 10.5;
    state.banner.visible = false;
    presentation.startPreMatch(state, players, referee, atmosphere, audio, stadium);
    events.emit('prematch', { home: state.homeClub.name, away: state.opponentClub.name });
  }

  function selectNearestHomePlayer(excludeId = null) {
    let best = null;
    let bestD = Infinity;
    for (const p of players) {
      if (p.teamId !== 'home' || p.role === 'GK' || p.id === excludeId) continue;
      const d = Math.hypot(p.x - ball.x, p.z - ball.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    if (best) state.controlledId = best.id;
  }

  function executePass(passer, target, aimX, aimZ) {
    let dirX = aimX;
    let dirZ = aimZ;
    let dist = 16;

    if (target) {
      // Lead the pass slightly ahead of teammate's velocity so the pass travels cleanly into stride
      const leadX = target.x + target.vx * 0.28;
      const leadZ = target.z + target.vz * 0.28;
      dirX = leadX - passer.x;
      dirZ = leadZ - passer.z;
      dist = Math.hypot(dirX, dirZ);
    }

    const passStyle = getManualTacticsConfig(passer.teamId);
    const speed = Math.max(PHYSICS.passMinSpeed, Math.min(PHYSICS.passMaxSpeed, (14 + dist * 0.72) * (passStyle.passSpeedMult ?? 1)));
    const lift = dist > 22 ? 4.4 : 1.15;
    kickBall(ball, dirX, dirZ, speed, lift, 0, passer.teamId, passer.id);
    ball.offsideSnapshot = captureOffsideSnapshot(passer, players, TEAMS[passer.teamId].attackDir, ball.x);
    passer.kickTimer = 0.28;
    state.stealCooldown = 0.24;
    state.stats.passesAttempted[passer.teamId] += 1;
    const ps = getPlayerStat(passer.id);
    if (ps) ps.passes += 1;
    atmosphere?.spawnTurfSpray(ball.x, ball.z, 5, false);
    audio.playKick(0.42);

    if (passer.teamId === 'home' && target && target.role !== 'GK') {
      state.controlledId = target.id;
    }
  }

  function computeSmartShotTarget(shooter, input) {
    const goalX = PITCH.halfLength;
    const awayGk = players.find((p) => p.id === 'a-gk');
    const openCornerZ = awayGk && awayGk.z >= 0 ? -4.3 : 4.3;
    const userAimZ = Math.abs(input.moveZ) > 0.15
      ? input.moveZ * 4.5
      : Math.max(-4.6, Math.min(4.6, input.pointerWorld.z * 0.42));
    const assist = getDifficulty().shotAssist;
    const targetZ = userAimZ * (1 - assist * 0.55) + openCornerZ * (assist * 0.55);
    return { x: goalX, z: Math.max(-4.6, Math.min(4.6, targetZ)) };
  }

  function executeLoftedCross(passer) {
    const goalX = TEAMS[passer.teamId].attackDir * (PITCH.halfLength - 9.5);
    const targetZ = passer.z > 0 ? -4.2 : 4.2;
    const dx = goalX - passer.x;
    const dz = targetZ - passer.z;
    const spin = passer.z > 0 ? 1.8 : -1.8;
    kickBall(ball, dx, dz, 25, 8.2, spin, passer.teamId, passer.id);
    ball.offsideSnapshot = captureOffsideSnapshot(passer, players, TEAMS[passer.teamId].attackDir, ball.x);
    passer.kickTimer = 0.28;
    state.stealCooldown = 0.26;
    state.stats.passesAttempted[passer.teamId] += 1;
    const ps = getPlayerStat(passer.id);
    if (ps) ps.passes += 1;
    atmosphere?.spawnTurfSpray(ball.x, ball.z, 7, false);
    atmosphere?.pushAnnouncement('WING PLAY', `${passer.name} WHIPS IN A LOFTED CROSS!`, 2.2);
    audio.playKick(0.65);
  }

  function executeRisingShot(shooter, targetX, targetZ, power01) {
    const p = Math.max(0.24, Math.min(1, power01));
    const dx = targetX - shooter.x;
    const dz = targetZ - shooter.z;
    const moraleBoost = 0.96 + ((shooter.morale ?? 88) - 80) * 0.004;
    const shotStatBoost = (0.92 + ((shooter.shot ?? 84) - 80) * 0.011) * moraleBoost;
    const speed = (PHYSICS.shotMinSpeed + (PHYSICS.shotMaxSpeed - PHYSICS.shotMinSpeed) * p) * shotStatBoost;
    const lift = PHYSICS.shotMinLift + (PHYSICS.shotMaxLift - PHYSICS.shotMinLift) * p;
    const spin = (shooter.z > 0 ? -1 : 1) * (1.0 + p * 1.9);

    kickBall(ball, dx, dz, speed, lift, spin, shooter.teamId, shooter.id);
    shooter.kickTimer = 0.28;
    state.stealCooldown = 0.28;
    state.stats.shots[shooter.teamId] += 1;
    const onTarget = Math.abs(targetZ) <= PITCH.goalWidth * 0.5;
    if (onTarget) state.stats.shotsOnTarget[shooter.teamId] += 1;
    const ss = getPlayerStat(shooter.id);
    if (ss) {
      ss.shots += 1;
      if (onTarget) ss.shotsOnTarget += 1;
    }
    stadium.setShotArc(null, 0, 0, 0);
    atmosphere?.spawnTurfSpray(ball.x, ball.z, 12, true);
    audio.playKick(0.75 + p * 0.25);
    cameraRig.triggerShake(0.25 + p * 0.25);
    events.emit('shot', { team: shooter.teamId, playerId: shooter.id, onTarget, power: p });
  }

  function handleGoal(goalSide, scoringTeam, impactY, impactZ) {
    if (state.phase !== 'PLAYING' || replay?.isActive()) return;

    state.score[scoringTeam] += 1;
    state.phase = 'GOAL_CELEBRATION';
    state.phaseTimer = MATCH.goalCelebrationSeconds;
    state.slowMoTimer = 0.65;
    state.lastGoalTeam = scoringTeam;
    state.lastGoalSide = goalSide;

    for (const p of players) {
      if (p.teamId === 'home') {
        p.morale = Math.max(40, Math.min(100, p.morale + (scoringTeam === 'home' ? 4 : -3)));
      }
    }

    const scorer = players.find((p) => p.id === ball.lastTouchPlayerId && p.teamId === scoringTeam)
      ?? players.find((p) => p.teamId === scoringTeam && p.role === 'ST');
    const assistPlayer = (ball.prevTouchTeam === scoringTeam && ball.prevTouchPlayerId && ball.prevTouchPlayerId !== scorer?.id)
      ? players.find((p) => p.id === ball.prevTouchPlayerId && p.teamId === scoringTeam)
      : null;

    const scorerLabel = scorer ? `${scorer.name} #${scorer.number}` : TEAMS[scoringTeam].name;
    const assistLabel = assistPlayer ? `${assistPlayer.name} #${assistPlayer.number}` : '';
    state.lastGoalScorer = scorerLabel;
    state.lastGoalScorerId = scorer?.id ?? null;
    state.lastGoalAssist = assistLabel;
    state.scorePulseTeam = scoringTeam;
    state.scorePulseTimer = 1.2;
    state.stats.scorers.push({ team: scoringTeam, player: scorerLabel, assist: assistLabel });
    const scorerStat = getPlayerStat(scorer?.id);
    if (scorerStat) scorerStat.goals += 1;
    const assistStat = getPlayerStat(assistPlayer?.id);
    if (assistStat) assistStat.assists += 1;

    replay?.markGoalEvent({
      scorerName: scorerLabel,
      scorerId: scorer?.id ?? null,
      assistName: assistLabel,
      scoringTeam,
      goalSide,
    });

    celebrations.startGoalCelebration(players, scorer, scoringTeam, goalSide, {
      duration: MATCH.goalCelebrationSeconds,
    });

    const assistText = assistLabel ? ` • ASSIST: ${assistLabel}` : '';
    state.banner = {
      visible: true,
      kicker: `${scoringTeam === 'home' ? state.homeClub.name : state.opponentClub.name} SCORES!`,
      title: 'GOAL!',
      sub: `${scorerLabel}${assistText} — ${impactY > 1.75 ? 'RISING TOP-CORNER FINISH' : 'CLINICAL STRIKE'}`,
      away: scoringTeam === 'away',
    };

    stadium.triggerGoalCelebration(goalSide, scoringTeam, impactY, impactZ);
    atmosphere?.triggerGoalLightFlash();
    atmosphere?.pushAnnouncement('GOAL ANNOUNCEMENT', `${scorerLabel} SCORES FOR ${scoringTeam === 'home' ? state.homeClub.name : state.opponentClub.name}!`, 3.4);
    cameraRig.triggerShake(0.9);
    audio.playGoalRoar();
    audio.playWhistle(false);

    // Emit 'match_winner' for late go-ahead goals in the 2nd half, else standard 'goal'
    const otherTeam = scoringTeam === 'home' ? 'away' : 'home';
    const isLateWinner = state.half === 2
      && state.clockSeconds >= MATCH.halfDurationSeconds * 1.7
      && state.score[scoringTeam] === state.score[otherTeam] + 1;
    state.pendingGoalDecision = {
      isLateWinner,
      team: scoringTeam,
      goalSide,
      scorerName: scorerLabel,
    };
    state.reviewResumePhase = 'GOAL_CELEBRATION';
    if (officials.requestReview('goal', { team: scoringTeam, scorerId: scorer?.id ?? null, assistId: assistPlayer?.id ?? null })) {
      state.banner.sub = 'GOAL • POSSIBLE OFFSIDE / FOUL';
      state.banner.away = scoringTeam === 'away';
    }
  }

  function stepPossessionAndControls(input, dt) {
    if (state.stealCooldown > 0) state.stealCooldown = Math.max(0, state.stealCooldown - dt);

    const controlled = players.find((p) => p.id === state.controlledId && !p.sentOff) ?? players.find((p) => p.teamId === 'home' && !p.sentOff);
    if (!controlled) return;
    const homeMates = players.filter((p) => p.teamId === 'home' && !p.sentOff);

    // Clear selection & target flags
    for (const p of players) {
      p.isSelected = p.id === controlled.id;
      p.isPassTarget = false;
    }

    // Manual defender switch
    if (input.switchPressed && ball.ownerId !== controlled.id) {
      selectNearestHomePlayer(controlled.id);
    }

    // Move controlled player via WASD / Arrows
    const hasBall = ball.ownerId === controlled.id;
    if (Math.hypot(input.moveX, input.moveZ) > 0.05) {
      movePlayerToward(
        controlled,
        controlled.x + input.moveX * 8,
        controlled.z + input.moveZ * 8,
        dt,
        input.sprint,
        hasBall,
      );
    } else {
      controlled.vx *= 0.8;
      controlled.vz *= 0.8;
      controlled.stamina = Math.min(100, controlled.stamina + PHYSICS.staminaRecoverIdle * dt);
    }

    // Highlight best pass target when in possession
    const aimX = Math.hypot(input.moveX, input.moveZ) > 0.1
      ? input.moveX
      : input.pointerWorld.x - controlled.x;
    const aimZ = Math.hypot(input.moveX, input.moveZ) > 0.1
      ? input.moveZ
      : input.pointerWorld.z - controlled.z;

    const passTarget = hasBall
      ? findBestPassTarget(controlled, homeMates, aimX, aimZ, players.filter((p) => p.teamId === 'away' && !p.sentOff), state.tactics.style)
      : null;
    if (passTarget) passTarget.isPassTarget = true;
    stadium.setPassLane(hasBall ? controlled : null, passTarget);

    // Pass or Switch on LMB / J / Space
    if (input.passPressed) {
      if (hasBall) {
        executePass(controlled, passTarget, aimX, aimZ);
      } else {
        selectNearestHomePlayer(null);
      }
    }

    // Lofted Cross into the box on X
    if (input.crossPressed && hasBall) {
      executeLoftedCross(controlled);
    }

    // Toggle Broadcast / Dynamic Camera on C
    if (input.cameraTogglePressed) {
      const mode = cameraRig.toggleCameraMode();
      atmosphere?.pushAnnouncement('BROADCAST CAM', `CAMERA SWITCHED TO ${mode === 'dynamic' ? 'DYNAMIC PRO' : 'TELE BROADCAST'}`, 2.0);
    }

    // Show 3D parabolic rising-shot preview arc while charging shot
    if (hasBall && input.shotCharging) {
      const aim = computeSmartShotTarget(controlled, input);
      stadium.setShotArc(controlled, aim.x, aim.z, input.shotCharge);
    } else {
      stadium.setShotArc(null, 0, 0, 0);
    }

    // Rising Power Shot on RMB / K release
    if (input.shotReleasedPower > 0 && hasBall) {
      const aim = computeSmartShotTarget(controlled, input);
      executeRisingShot(controlled, aim.x, aim.z, input.shotReleasedPower);
    }

    // Step-Over Skill Feint burst on F while in possession
    if (input.feintPressed && hasBall && controlled.stamina > 14) {
      controlled.stamina = Math.max(0, controlled.stamina - 14);
      controlled.feintTimer = 0.35;
      const fx = Math.hypot(input.moveX, input.moveZ) > 0.1 ? input.moveX : Math.sin(controlled.facing);
      const fz = Math.hypot(input.moveX, input.moveZ) > 0.1 ? input.moveZ : Math.cos(controlled.facing);
      controlled.vx = fx * PHYSICS.sprintSpeed * 1.38;
      controlled.vz = fz * PHYSICS.sprintSpeed * 1.38;
      state.stealCooldown = 0.42;
      audio.playKick(0.28);
    }

    // Press / Tackle lunge on E / L
    if (input.pressPressed && !hasBall && controlled.stamina > 12) {
      startTackle(controlled, 0.28);
      controlled.stamina = Math.max(0, controlled.stamina - 12);
      const dx = ball.x - controlled.x;
      const dz = ball.z - controlled.z;
      const d = Math.hypot(dx, dz) || 1;
      controlled.vx = (dx / d) * PHYSICS.sprintSpeed * 1.2;
      controlled.vz = (dz / d) * PHYSICS.sprintSpeed * 1.2;
      controlled.facing = Math.atan2(dx, dz);
    }

    // Update AI tactics for both teams
    const aiActions = {
      onAIPass: (passer, target) => executePass(passer, target, target.x - passer.x, target.z - passer.z),
      onAIShoot: (shooter, gx, gz) => executeRisingShot(shooter, gx, gz, 0.62),
      onGoalkeeperSave: (gk, saveEvent = null) => {
        gk.kickTimer = saveEvent?.caught ? 0 : 0.24;
        state.stealCooldown = 0.34;
        state.stats.saves[gk.teamId] += 1;
        const gkStat = getPlayerStat(gk.id);
        if (gkStat) gkStat.saves += 1;
        replay?.recordSaveEvent?.(saveEvent);

        // Count deflected corner pressure when a hard shot is parried wide
        if (!saveEvent?.caught && Math.abs(ball.z) > PITCH.goalWidth * 0.28) {
          const attackingTeam = gk.teamId === 'home' ? 'away' : 'home';
          state.stats.corners[attackingTeam] += 1;
        }

        const isSpec = Boolean(saveEvent?.isSpectacular);
        const typeLabel = (saveEvent?.saveType ?? 'dive').replace('_', ' ').toUpperCase();
        if (isSpec) {
          atmosphere?.pushAnnouncement('SPECTACULAR SAVE!', `${gk.name} • ${typeLabel} (${saveEvent.shotSpeed} m/s)!`, 2.8);
          atmosphere?.spawnTurfSpray(gk.x, gk.z, 10, true);
          stadium?.setCrowdExcitement?.(0.92);
          cameraRig.triggerShake(0.32);
          if (state.enableSaveCinematics) {
            state.saveCinematic = {
              active: true,
              timer: 1.25,
              slowMo: 0.58,
              gkId: gk.id,
              lastSave: saveEvent,
            };
          }
        } else {
          atmosphere?.pushAnnouncement(saveEvent?.caught ? 'CLEAN CATCH' : 'BIG SAVE!', `${gk.name} (${typeLabel}) DENIES THE SHOT!`, 2.2);
        }
        audio.playKick(saveEvent?.caught ? 0.42 : (isSpec ? 0.82 : 0.66));
        events.emit(isSpec ? 'spectacular_save' : 'save', {
          team: gk.teamId,
          gkName: gk.name,
          saveType: saveEvent?.saveType,
          shotSpeed: saveEvent?.shotSpeed,
        });
      },
      onGoalkeeperDistribute: (gk) => {
        const clearDir = TEAMS[gk.teamId].attackDir;
        const mates = players.filter((p) => p.teamId === gk.teamId && p.id !== gk.id);
        const openMate = mates.sort((a, b) => (b.x - a.x) * clearDir)[0];
        if (openMate) {
          executePass(gk, openMate, openMate.x - gk.x, openMate.z - gk.z);
        } else {
          kickBall(ball, clearDir, (gk.z > 0 ? -0.35 : 0.35), 24, 5.2, 0, gk.teamId, gk.id);
          gk.kickTimer = 0.26;
          audio.playKick(0.62);
        }
      },
    };

    const diff = getDifficulty();
    const ownerTeam = players.find((p) => p.id === ball.ownerId)?.teamId ?? null;
    if (ownerTeam && state.possessionTeam && ownerTeam !== state.possessionTeam) {
      state.counterWindowTeam = ownerTeam;
      state.counterWindowTimer = 3.8;
      state.possessionTeam = ownerTeam;
    } else {
      state.counterWindowTimer = Math.max(0, state.counterWindowTimer - dt);
      if (ownerTeam) state.possessionTeam = ownerTeam;
    }
    if (state.counterWindowTimer <= 0) state.counterWindowTeam = null;

    const manualTactics = getManualTacticsConfig('home');
    const awayTactics = getManualTacticsConfig('away');
    const matchContext = {
      score: state.score,
      clockSeconds: state.clockSeconds,
      secondsRemaining: Math.max(0, MATCH.halfDurationSeconds * 2 - state.clockSeconds),
      transitionTeam: state.counterWindowTeam,
    };
    const activePlayers = players.filter((p) => !p.sentOff);
    updateTeamTactics(activePlayers, 'home', ball, controlled.id, input.pressingHeld, dt, diff, aiActions, manualTactics, matchContext);
    updateTeamTactics(activePlayers, 'away', ball, null, false, dt, diff, aiActions, awayTactics, matchContext);

    // Ball pickup, dribble, & pressing interception resolution
    if (ball.ownerId) {
      const owner = players.find((p) => p.id === ball.ownerId);
      if (owner) {
        state.stats.possessionTicks[owner.teamId] += 1;
        const holdDist = PHYSICS.playerRadius + PHYSICS.ballRadius + 0.14;
        ball.x = owner.x + Math.sin(owner.facing) * holdDist;
        ball.z = owner.z + Math.cos(owner.facing) * holdDist;
        ball.y = PHYSICS.ballRadius;
        ball.vx = owner.vx;
        ball.vz = owner.vz;
        ball.vy = 0;

        // Check if an opposing presser intercepts the ball
        if (state.stealCooldown <= 0) {
          for (const opp of players) {
            if (opp.teamId === owner.teamId) continue;
            const d = Math.hypot(opp.x - ball.x, opp.z - ball.z);
            const baseReach = opp.teamId === 'away' ? diff.stealReach : 1.24;
            const reach = opp.tackleTimer > 0 ? 1.75 : baseReach;
            if (d < reach) {
              if (ball.lastTouchPlayerId && ball.lastTouchPlayerId !== opp.id) {
                ball.prevTouchTeam = ball.lastTouchTeam;
                ball.prevTouchPlayerId = ball.lastTouchPlayerId;
              }
              ball.ownerId = opp.id;
              ball.lastTouchTeam = opp.teamId;
              ball.lastTouchPlayerId = opp.id;
              state.stealCooldown = 0.48;
              state.stats.interceptions[opp.teamId] += 1;
              const oppStat = getPlayerStat(opp.id);
              if (oppStat) oppStat.tackles += 1;
              audio.playKick(0.32);
              if (opp.teamId === 'home' && opp.role !== 'GK') {
                state.controlledId = opp.id;
              }
              break;
            }
          }
        }
      }
    } else if (ball.y < 1.65 && state.stealCooldown <= 0) {
      // Loose ball pickup
      let closest = null;
      let minDist = 1.38;
      for (const p of players) {
        const d = Math.hypot(p.x - ball.x, p.z - ball.z);
        if (d < minDist) {
          minDist = d;
          closest = p;
        }
      }
      if (closest) {
        const snapshot = ball.offsideSnapshot;
        const offside = snapshot && closest.teamId === snapshot.teamId
          ? evaluateOffsideInvolvement(snapshot, closest, players.filter((p) => p.teamId !== closest.teamId), snapshot.ballProgress, true)
          : { offside: false };
        if (offside.offside) {
          const awardedTeam = closest.teamId === 'home' ? 'away' : 'home';
          events.emit('offside', { team: awardedTeam, playerId: closest.id, reason: offside.reason, lineX: offside.lineX, candidateX: offside.candidateX, ballX: ball.x });
          events.emit('free_kick', { team: awardedTeam, reason: 'offside', playerId: closest.id });
          ball.ownerId = null;
          ball.lastTouchPlayerId = null;
          ball.vx = 0; ball.vy = 0; ball.vz = 0;
          ball.offsideSnapshot = null;
        } else {
        ball.offsideSnapshot = null;
        if (ball.lastTouchPlayerId && ball.lastTouchPlayerId !== closest.id) {
          if (ball.lastTouchTeam === closest.teamId) {
            state.stats.passes[closest.teamId] += 1;
            const passerStat = getPlayerStat(ball.lastTouchPlayerId);
            if (passerStat) passerStat.passesCompleted += 1;
          }
          ball.prevTouchTeam = ball.lastTouchTeam;
          ball.prevTouchPlayerId = ball.lastTouchPlayerId;
        }
        ball.ownerId = closest.id;
        ball.lastTouchTeam = closest.teamId;
        ball.lastTouchPlayerId = closest.id;
        if (closest.teamId === 'home' && closest.role !== 'GK') {
          state.controlledId = closest.id;
        }
        }
      }
    }

    // Physical shoulder-to-shoulder player collision separation & bump reactions
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const a = players[i];
        const b = players[j];
        if (a.sentOff || b.sentOff) continue;
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const dist = Math.hypot(dx, dz);
        const minSep = PHYSICS.playerRadius * 2.05;
        if (dist > 0.001 && dist < minSep) {
          if (a.teamId !== b.teamId) {
            const evaluateContact = (challenger, victim) => {
              if (challenger.tackleTimer <= 0 || ball.ownerId === challenger.id) return null;
              const fromChallengerX = victim.x - challenger.x;
              const fromChallengerZ = victim.z - challenger.z;
              const contactDistance = Math.hypot(fromChallengerX, fromChallengerZ) || 1;
              const nx = fromChallengerX / contactDistance;
              const nz = fromChallengerZ / contactDistance;
              const relVx = challenger.vx - victim.vx;
              const relVz = challenger.vz - victim.vz;
              const closingSpeed = Math.max(0, relVx * nx + relVz * nz);
              const relativeSpeed = Math.hypot(relVx, relVz);
              const tackleSpeed = Math.hypot(challenger.vx, challenger.vz);
              const approach = tackleSpeed > 0.1
                ? Math.max(0, Math.min(1, (challenger.vx * nx + challenger.vz * nz) / tackleSpeed))
                : 0;
              const victimFacingX = Math.sin(victim.facing);
              const victimFacingZ = Math.cos(victim.facing);
              const behindDot = ((challenger.x - victim.x) / contactDistance) * victimFacingX
                + ((challenger.z - victim.z) / contactDistance) * victimFacingZ;
              const rearApproach = Math.max(0, Math.min(1, (-behindDot - 0.25) / 0.75));
              const ballDistance = Math.hypot(challenger.x - ball.x, challenger.z - ball.z);
              const victimHasBall = ball.ownerId === victim.id;
              const ballTouchedFirst = ball.ownerId === challenger.id
                || (ball.lastTouchPlayerId === challenger.id && ballDistance < 1.1);
              const victimAttackDir = TEAMS[victim.teamId].attackDir;
              let nearestOpponent = Infinity;
              for (const opponent of players) {
                if (opponent.teamId === victim.teamId || opponent.sentOff) continue;
                nearestOpponent = Math.min(nearestOpponent, Math.hypot(opponent.x - victim.x, opponent.z - victim.z));
              }
              const contactIntensity = Math.max(closingSpeed, relativeSpeed * 0.42);
              const incidentId = `${challenger.tackleIncidentId ?? `${state.half}:${challenger.id}:fallback`}:${victim.id}`;
              const incident = {
                incidentId,
                actualContact: dist < minSep,
                tackleActive: challenger.tackleTimer > 0,
                tackleSpeed,
                contactIntensity,
                approach,
                rearApproach,
                ballDistance,
                ballTouchedFirst,
                victimHasBall,
                victimImpeded: victimHasBall && closingSpeed > 1.8 && relativeSpeed > 2.2,
                tacticalFoul: victimHasBall && victim.x * victimAttackDir > 8 && nearestOpponent > 3.5,
                attackingOpportunity: victimHasBall && victim.x * victimAttackDir > 7,
                openPossessionAdvantage: victimHasBall && (victim.vx * victimAttackDir > 1.8 || nearestOpponent > 6),
              };
              const evaluation = scoreFoulIncident(incident, officials.personality);
              return { challenger, victim, incident, evaluation };
            };

            const candidates = [evaluateContact(a, b), evaluateContact(b, a)]
              .filter(Boolean)
              .sort((left, right) => right.evaluation.score - left.evaluation.score);
            const chosen = candidates[0];
            if (chosen) {
              const attack = chosen.incident.victimHasBall ? chosen.victim : null;
              officials.processIncident(chosen.challenger, {
                victim: chosen.victim,
                incident: chosen.incident,
                evaluation: chosen.evaluation,
                attack,
                reason: chosen.evaluation.severity === 'serious' ? 'serious foul play' : (chosen.evaluation.severity === 'reckless' ? 'reckless challenge' : 'mistimed challenge'),
              });
            }
          }
          const push = (minSep - dist) * 0.52;
          const nx = dx / dist;
          const nz = dz / dist;
          const ca = clampToPitch(a.x - nx * push, a.z - nz * push, 1.0);
          const cb = clampToPitch(b.x + nx * push, b.z + nz * push, 1.0);
          a.x = ca.x;
          a.z = ca.z;
          b.x = cb.x;
          b.z = cb.z;
          a.vx -= nx * 1.4;
          a.vz -= nz * 1.4;
          b.vx += nx * 1.4;
          b.vz += nz * 1.4;
        }
      }
    }

    // Update 3D Referee position following play from a clean midfield offset
    const refTargetX = Math.max(-24, Math.min(24, ball.x * 0.65));
    const refTargetZ = ball.z >= 0 ? Math.max(-18, ball.z - 10) : Math.min(18, ball.z + 10);
    movePlayerToward(referee, refTargetX, refTargetZ, dt, false, false, 0.72);
    referee.facing = Math.atan2(ball.x - referee.x, ball.z - referee.z);
  }

  function step(dt, input) {
    advanceFormationTransitions(dt);
    if (state.phase === 'TITLE') {
      // Live background exhibition idle animation so title screen is vibrant 3D stadium
      for (const p of players) {
        animatePlayerRig(p, dt, false);
      }
      stepBallPhysics(ball, dt);
      return;
    }

    if (offsideLineTimer > 0) {
      offsideLineTimer = Math.max(0, offsideLineTimer - dt);
      if (offsideLineTimer === 0) offsideLine.visible = false;
    }

    if (state.refereeBannerTimer > 0) {
      state.refereeBannerTimer = Math.max(0, state.refereeBannerTimer - dt);
      if (state.refereeBannerTimer === 0 && ['REFEREE', 'REFEREE WARNING', 'VAR DECISION'].includes(state.banner.kicker)) state.banner.visible = false;
    }

    if (state.phase === 'PREMATCH_INTRO') {
      const done = presentation.stepPreMatch(dt, players, referee, atmosphere);
      state.introProgress = presentation.getProgress();
      for (const p of players) animatePlayerRig(p, dt, false);
      animatePlayerRig(referee, dt, false);
      if (input?.skipPressed || done) {
        skipCinematic();
      }
      return;
    }

    if (state.phase === 'POSTMATCH_CINEMATIC') {
      const done = presentation.stepPostMatch(dt, players);
      for (const p of players) animatePlayerRig(p, dt, false);
      animatePlayerRig(referee, dt, false);
      if (input?.skipPressed || done) {
        skipCinematic();
      }
      return;
    }

    if (state.phase === 'VAR_REVIEW') {
      if (input?.replayCamPressed) replay?.cycleCameraMode();
      if (input?.replayAgainPressed) replay?.replayAgain();
      if (input?.replayPausePressed) replay?.togglePause();
      if (input?.replaySlowMoPressed) replay?.toggleSlowMo();
      const footageDone = replay ? replay.stepReplay(players, referee, ball, dt) : false;
      if (footageDone) replay?.replayAgain();
      const outcome = officials.stepReview(dt);
      if (outcome) {
        replay?.stopReplay(players, referee, ball);
        const labels = { goal: outcome.decision === 'goal_disallowed' ? 'GOAL DISALLOWED' : 'GOAL CONFIRMED', penalty: outcome.decision === 'penalty_overturned' ? 'PENALTY OVERTURNED' : 'PENALTY CONFIRMED', direct_red_card: 'RED CARD CONFIRMED', mistaken_identity: outcome.decision === 'mistaken_identity_corrected' ? 'IDENTITY CORRECTED' : 'IDENTITY CONFIRMED' };
        state.varDecision = outcome.decision === 'no_violation' ? 'NO VIOLATION' : (labels[outcome.type] ?? 'DECISION CONFIRMED');
        if (outcome.type === 'goal' && outcome.decision === 'goal_disallowed') {
          const team = outcome.details.team;
          if (team && state.score[team] > 0) state.score[team] -= 1;
          const scorer = players.find((p) => p.id === outcome.details.scorerId);
          if (scorer) {
            const stats = state.stats.playerStats[scorer.id];
            if (stats?.goals > 0) stats.goals -= 1;
          }
          const assist = players.find((p) => p.id === outcome.details.assistId);
          const assistStats = assist ? state.stats.playerStats[assist.id] : null;
          if (assistStats?.assists > 0) assistStats.assists -= 1;
          const row = state.stats.scorers.at(-1);
          if (row?.team === team) state.stats.scorers.pop();
          state.scorePulseTeam = null;
          state.scorePulseTimer = 0;
          state.pendingGoalDecision = null;
          events.emit('goal_disallowed', { team, scorerId: outcome.details.scorerId, score: { ...state.score } });
          state.phase = 'KICKOFF';
          state.phaseTimer = MATCH.kickoffFreezeSeconds;
          state.banner = { visible: true, kicker: 'VAR DECISION', title: 'GOAL DISALLOWED', sub: 'OFFSIDE / FOUL • RESTART AWARDED', away: team === 'away' };
          placePlayersForKickoff(team === 'home' ? 'away' : 'home');
        } else if (outcome.type === 'goal') {
          const pending = state.pendingGoalDecision;
          if (pending) {
            events.emit(pending.isLateWinner ? 'match_winner' : 'goal', { ...pending, score: { ...state.score } });
            state.pendingGoalDecision = null;
            if (pending.team === 'home') market?.earnReward(1.0, `Goal bonus (${state.lastGoalScorer})`);
          }
        } else if (outcome.type === 'penalty' && outcome.decision === 'penalty_overturned') {
          officials.awardRestart(outcome.details.team === 'home' ? 'away' : 'home', ball.x, ball.z);
          events.emit('penalty_overturned', outcome.details);
        } else if (outcome.type === 'direct_red_card' && outcome.decision === 'no_violation') {
          const player = players.find((p) => p.id === outcome.details.playerId);
          if (player?.sentOff) {
            player.sentOff = false;
            player.x = player.redCardOrigin?.x ?? player.anchor.x;
            player.z = player.redCardOrigin?.z ?? player.anchor.z;
            player.redCardOrigin = null;
            officials.overturnRedCard(player.id);
            events.emit('red_card_overturned', { team: player.teamId, playerId: player.id });
          }
        }
        if (!(outcome.type === 'goal' && outcome.decision === 'goal_disallowed')) {
          state.phase = state.reviewResumePhase ?? 'GOAL_CELEBRATION';
          state.banner = { visible: true, kicker: 'VAR DECISION', title: state.varDecision, sub: outcome.decision === 'no_violation' ? 'NO CLEAR VIOLATION' : 'DECISION STANDS', away: state.lastGoalTeam === 'away' };
          if (outcome.type !== 'goal') state.refereeBannerTimer = 3.0;
        }
      }
      if (!replay?.isActive()) {
        for (const p of players) animatePlayerRig(p, dt, false);
        animatePlayerRig(referee, dt, false);
      }
      return;
    }

    if (state.scorePulseTimer > 0) {
      state.scorePulseTimer = Math.max(0, state.scorePulseTimer - dt);
    }

    if (state.phase === 'GOAL_REPLAY') {
      if (input?.replayCamPressed) replay?.cycleCameraMode();
      if (input?.replayAgainPressed) replay?.replayAgain();
      if (input?.replayPausePressed) replay?.togglePause();
      if (input?.replaySlowMoPressed) replay?.toggleSlowMo();
      const done = replay ? replay.stepReplay(players, referee, ball, dt) : true;
      if (input?.skipPressed || done) {
        skipCinematic();
      }
      return;
    }

    if (state.phase === 'KICKOFF') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.phase = 'PLAYING';
        state.banner.visible = false;
      }
    } else if (state.phase === 'PLAYING') {
      let simDt = dt;
      if (state.saveCinematic?.active) {
        state.saveCinematic.timer = Math.max(0, state.saveCinematic.timer - dt);
        if (state.saveCinematic.slowMo > 0) {
          state.saveCinematic.slowMo = Math.max(0, state.saveCinematic.slowMo - dt);
          simDt = dt * 0.45;
        }
        if (state.saveCinematic.timer <= 0) {
          state.saveCinematic.active = false;
        }
      }

      state.clockSeconds += simDt;
      officials.update(simDt, ball);
      stepPossessionAndControls(input, simDt);
      replay?.recordFrame(players, referee, ball, null);

      if (!ball.ownerId) {
        stepBallPhysics(ball, simDt, {
          onGoal: handleGoal,
          onPostHit: () => {
            audio.playPostClang();
            cameraRig.triggerShake(0.45);
            events.emit('near_miss', { team: ball.lastTouchTeam, reason: 'woodwork' });
          },
        });
      } else {
        // Keep ball mesh synced while dribbling
        ball.mesh.position.set(ball.x, ball.y, ball.z);
        ball.shadow.position.set(ball.x, 0.03, ball.z);
        ball.mesh.rotation.z -= (ball.vx * simDt) / PHYSICS.ballRadius;
        ball.mesh.rotation.x += (ball.vz * simDt) / PHYSICS.ballRadius;
        for (const node of ball.trailNodes) node.mat.opacity *= 0.82;
      }

      // Half-time & Full-time transitions
      if (state.phase === 'PLAYING' && state.half === 1 && state.clockSeconds >= MATCH.halfDurationSeconds) {
        state.phase = 'HALFTIME';
        state.phaseTimer = MATCH.halftimeSeconds;
        state.banner = {
          visible: true,
          kicker: 'HALF TIME',
          title: `${state.score.home} : ${state.score.away}`,
          sub: 'SECOND HALF STARTING SOON',
          away: false,
        };
        audio.playWhistle(true);
        events.emit('halftime', { score: { ...state.score } });
      } else if (state.phase === 'PLAYING' && state.half === 2 && state.clockSeconds >= MATCH.halfDurationSeconds * 2) {
        state.phase = 'POSTMATCH_CINEMATIC';
        state.banner.visible = false;
        if (state.score.home > state.score.away) {
          market?.earnReward(3.5, 'Match Victory Bonus');
          state.lastRewardText = '+$3.5M VICTORY TRANSFER BONUS EARNED';
        } else if (state.score.home === state.score.away) {
          market?.earnReward(1.5, 'Draw Bonus');
          state.lastRewardText = '+$1.5M DRAW TRANSFER BONUS EARNED';
        } else {
          market?.earnReward(0.8, 'Match Appearance Bonus');
          state.lastRewardText = '+$0.8M MATCH BONUS EARNED';
        }
        if (competitions) {
          const res = competitions.recordMatchResult(state.score.home, state.score.away);
          state.lastCompetitionNote = res.summary;
          if (res.extraBonus > 0) {
            market?.earnReward(res.extraBonus, res.summary);
          }
        }
        presentation.startPostMatch(state, players, audio, stadium, atmosphere);
        const outcome = state.score.home > state.score.away ? 'home' : (state.score.away > state.score.home ? 'away' : 'draw');
        events.emit('fulltime', {
          outcome,
          score: { ...state.score },
          summary: `${state.homeClub.code} ${state.score.home} - ${state.score.away} ${state.opponentClub.code}`,
        });
      }
    } else if (state.phase === 'GOAL_CELEBRATION') {
      const simDt = state.slowMoTimer > 0 ? dt * 0.35 : dt;
      if (state.slowMoTimer > 0) state.slowMoTimer = Math.max(0, state.slowMoTimer - dt);
      state.phaseTimer -= dt;
      stepBallPhysics(ball, simDt);
      celebrations.stepCelebration(players, dt, atmosphere);
      replay?.recordFrame(players, referee, ball, state.lastGoalTeam);
      if (state.phaseTimer <= 0) {
        if (replay && replay.startReplay(players)) {
          state.phase = 'GOAL_REPLAY';
          state.banner.visible = false;
        } else {
          state.phase = 'KICKOFF';
          state.phaseTimer = MATCH.kickoffFreezeSeconds;
          state.banner.visible = false;
          const concedingTeam = state.lastGoalTeam === 'home' ? 'away' : 'home';
          placePlayersForKickoff(concedingTeam);
          audio.playWhistle(false);
        }
      }
    } else if (state.phase === 'HALFTIME') {
      state.phaseTimer -= dt;
      if (state.phaseTimer <= 0) {
        state.half = 2;
        state.phase = 'KICKOFF';
        state.phaseTimer = MATCH.kickoffFreezeSeconds;
        state.banner = {
          visible: true,
          kicker: 'SECOND HALF',
          title: 'KICK OFF',
          sub: '45 MINUTES TO DECIDE IT',
          away: false,
        };
        placePlayersForKickoff('away');
        audio.playWhistle(false);
      }
    }

    const celebratingTeam = state.phase === 'GOAL_CELEBRATION' ? state.lastGoalTeam : null;
    for (const p of players) {
      animatePlayerRig(p, dt, p.teamId === celebratingTeam);
    }
    animatePlayerRig(referee, dt, false);
  }

  return {
    state,
    players,
    bench,
    referee,
    celebrations,
    presentation,
    events,
    startNewMatch,
    skipCinematic,
    returnToMainMenu,
    step,
    executePass,
    executeLoftedCross,
    executeRisingShot,
    officials,
    requestVARReview: (type, details = {}) => officials.requestReview(type, details),
    resolveVARReview: (decision) => officials.resolveReview(decision),
    handleGoal,
    placePlayersForKickoff,
    setDifficulty,
    setRefereePersonality,
    setFormation,
    setTacticOption,
    setOpponentClub,
    updateHomeClub,
    swapStarterWithBench,
    runTeamTalkRecovery,
    applySignedPlayer,
  };
}
