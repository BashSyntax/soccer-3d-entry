import { CLUB_BADGES, NATIONS, PITCH } from './config.js';
import { CELEBRATION_CODE } from './celebrations.js';

export const PREMATCH_STAGES = [
  { id: 'stadium_flyover', start: 0.0, end: 3.0, label: 'STADIUM INTRODUCTION' },
  { id: 'team_lineups', start: 3.0, end: 6.2, label: 'TEAM LINEUPS' },
  { id: 'player_entrance', start: 6.2, end: 9.0, label: 'PLAYER ENTRANCE' },
  { id: 'kickoff_prep', start: 9.0, end: 10.5, label: 'KICKOFF PREPARATION' },
];

export const POSTMATCH_STAGES = [
  { id: 'fulltime_whistle', start: 0.0, end: 1.5, label: 'FULL TIME' },
  { id: 'winner_closeup', start: 1.5, end: 3.3, label: 'PLAYER REACTIONS' },
  { id: 'crowd_salute', start: 3.3, end: 4.8, label: 'MATCH SUMMARY' },
];

const PREMATCH_DURATION = 10.5;
const POSTMATCH_DURATION = 4.8;

// Additional squad names used to display a complete Starting XI graphic alongside the 6 active 3D starters
const EXTRA_XI_HOME = [
  { number: 2, name: 'R. ALMEIDA', role: 'RB', ovr: 82 },
  { number: 3, name: 'C. SATO', role: 'LB', ovr: 81 },
  { number: 6, name: 'M. KONE', role: 'CDM', ovr: 83 },
  { number: 7, name: 'A. COSTA', role: 'LW', ovr: 85 },
  { number: 14, name: 'E. NORD', role: 'CM', ovr: 82 },
];

const EXTRA_XI_AWAY = [
  { number: 2, name: 'L. WEBER', role: 'RB', ovr: 81 },
  { number: 5, name: 'S. BELLINI', role: 'LB', ovr: 82 },
  { number: 8, name: 'P. SILVA', role: 'CDM', ovr: 83 },
  { number: 11, name: 'K. OSEI', role: 'RW', ovr: 84 },
  { number: 16, name: 'D. NOVAK', role: 'CM', ovr: 82 },
];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function buildStartingXI(teamPlayers, teamId) {
  const extras = teamId === 'home' ? EXTRA_XI_HOME : EXTRA_XI_AWAY;
  const activeList = teamPlayers.map((p) => ({
    id: p.id,
    number: p.number,
    name: p.name,
    role: p.role,
    ovr: p.ovr ?? 84,
    isStarter3D: true,
    isStar: false,
  }));
  const full = [
    ...activeList,
    ...extras.map((e, i) => ({
      id: `${teamId}-xi-extra-${i}`,
      number: e.number,
      name: e.name,
      role: e.role,
      ovr: e.ovr,
      isStarter3D: false,
      isStar: false,
    })),
  ].slice(0, 11);

  // Highlight the highest-rated star player on the team
  let starIdx = 0;
  let bestOvr = -1;
  for (let i = 0; i < full.length; i++) {
    if (full[i].ovr > bestOvr) {
      bestOvr = full[i].ovr;
      starIdx = i;
    }
  }
  if (full[starIdx]) full[starIdx].isStar = true;
  return full;
}

export function computePlayerRatings(players, stats, score) {
  const pStats = stats.playerStats ?? {};
  const winner = score.home > score.away ? 'home' : (score.away > score.home ? 'away' : 'draw');

  const ratings = players.map((p) => {
    const s = pStats[p.id] ?? {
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
    let rating = 6.4;
    rating += s.goals * 1.15;
    rating += s.assists * 0.7;
    rating += s.saves * 0.55;
    rating += s.shotsOnTarget * 0.2;
    rating += Math.min(0.8, s.passesCompleted * 0.06);
    rating += Math.min(0.7, s.tackles * 0.22);
    rating -= s.fouls * 0.25;
    if (winner === p.teamId) rating += 0.35;
    else if (winner !== 'draw') rating -= 0.15;
    rating = Math.round(clamp(rating, 5.2, 10.0) * 10) / 10;

    return {
      id: p.id,
      teamId: p.teamId,
      number: p.number,
      name: p.name,
      role: p.role,
      goals: s.goals,
      assists: s.assists,
      saves: s.saves,
      shotsOnTarget: s.shotsOnTarget,
      passesCompleted: s.passesCompleted,
      rating,
    };
  });

  ratings.sort((a, b) => b.rating - a.rating || b.goals - a.goals || b.assists - a.assists);
  const motm = ratings[0] ?? null;
  return { ratings, motm };
}

export function createPresentationDirector() {
  let matchSessionId = 0;
  let preMatchRunForSession = -1;
  let postMatchRunForSession = -1;

  let activeMode = 'none'; // 'none' | 'prematch' | 'postmatch'
  let elapsed = 0;
  let duration = 0;
  let stageId = 'none';
  let lastStageId = 'none';

  let preMatchData = null;
  let postMatchData = null;
  let featuredPlayerId = null;

  function beginNewMatchSession() {
    matchSessionId += 1;
    activeMode = 'none';
    elapsed = 0;
    duration = 0;
    stageId = 'none';
    lastStageId = 'none';
    preMatchData = null;
    postMatchData = null;
    featuredPlayerId = null;
  }

  function startPreMatch(matchState, players, referee, atmosphere = null, audio = null, stadium = null) {
    // Prevent pre-match presentation from starting twice for the same match
    if (preMatchRunForSession === matchSessionId) return false;
    preMatchRunForSession = matchSessionId;

    activeMode = 'prematch';
    elapsed = 0;
    duration = PREMATCH_DURATION;
    stageId = PREMATCH_STAGES[0].id;
    lastStageId = stageId;

    const homePlayers = players.filter((p) => p.teamId === 'home');
    const awayPlayers = players.filter((p) => p.teamId === 'away');
    const homeBadge = CLUB_BADGES.find((b) => b.id === matchState.homeClub.badgeId) ?? CLUB_BADGES[0];
    const homeNation = NATIONS.find((n) => n.id === matchState.homeClub.nationId) ?? NATIONS[0];

    preMatchData = {
      fixtureLabel: matchState.fixtureLabel,
      stadiumName: 'STRIKER DOME ARENA',
      weatherLabel: atmosphere?.getCurrentWeather?.()?.label ?? 'NIGHT FLOODLIGHTS',
      home: {
        name: matchState.homeClub.name,
        code: matchState.homeClub.code,
        badgeGlyph: homeBadge.glyph,
        nation: homeNation.name,
        primaryHex: matchState.homeClub.primaryHex,
        accentHex: matchState.homeClub.accentHex,
        xi: buildStartingXI(homePlayers, 'home'),
      },
      away: {
        name: matchState.opponentClub.name,
        code: matchState.opponentClub.code,
        badgeGlyph: '❖',
        primaryHex: matchState.opponentClub.primaryHex,
        accentHex: matchState.opponentClub.accentHex,
        xi: buildStartingXI(awayPlayers, 'away'),
      },
    };

    // Place players inside the north tunnel ready to walk out
    positionTunnelEntrance(players, referee, 0);
    stadium?.setCrowdExcitement?.(0.82);
    audio?.playStadiumIntroSwell?.();
    atmosphere?.pushAnnouncement(
      'MATCHDAY LIVE',
      `WELCOME TO STRIKER DOME • ${matchState.homeClub.name} vs ${matchState.opponentClub.name}`,
      3.4,
    );
    return true;
  }

  function positionTunnelEntrance(players, referee, progress01) {
    const t = clamp(progress01, 0, 1);
    const home = players.filter((p) => p.teamId === 'home');
    const away = players.filter((p) => p.teamId === 'away');

    // Stage A (0..0.55): emerge from north tunnel (z = -24 -> z = -8) in two columns
    // Stage B (0.55..1.0): fan out smoothly into official midfield lineup (z = -2.2)
    home.forEach((p, idx) => {
      const lineupX = -3.4 - idx * 2.1;
      const lineupZ = -2.2;
      if (t < 0.55) {
        const u = clamp((t - idx * 0.04) / 0.35, 0, 1);
        p.x = -1.6;
        p.z = -24.5 + u * 16.5;
        p.vx = 0;
        p.vz = u < 1 ? 5.2 : 0;
        p.facing = 0;
      } else {
        const u = clamp((t - 0.55) / 0.45, 0, 1);
        const eased = u * u * (3 - 2 * u);
        p.x = -1.6 + (lineupX + 1.6) * eased;
        p.z = -8.0 + (lineupZ + 8.0) * eased;
        p.vx = u < 0.96 ? (lineupX + 1.6) * 0.9 : 0;
        p.vz = u < 0.96 ? 3.2 : 0;
        p.facing = u < 0.85 ? Math.atan2(lineupX - p.x, lineupZ - p.z) : 0;
      }
    });

    away.forEach((p, idx) => {
      const lineupX = 3.4 + idx * 2.1;
      const lineupZ = -2.2;
      if (t < 0.55) {
        const u = clamp((t - idx * 0.04) / 0.35, 0, 1);
        p.x = 1.6;
        p.z = -24.5 + u * 16.5;
        p.vx = 0;
        p.vz = u < 1 ? 5.2 : 0;
        p.facing = 0;
      } else {
        const u = clamp((t - 0.55) / 0.45, 0, 1);
        const eased = u * u * (3 - 2 * u);
        p.x = 1.6 + (lineupX - 1.6) * eased;
        p.z = -8.0 + (lineupZ + 8.0) * eased;
        p.vx = u < 0.96 ? (lineupX - 1.6) * 0.9 : 0;
        p.vz = u < 0.96 ? 3.2 : 0;
        p.facing = u < 0.85 ? Math.atan2(lineupX - p.x, lineupZ - p.z) : 0;
      }
    });

    if (referee) {
      referee.x = 0;
      referee.z = -22 + t * 18.8;
      referee.vx = 0;
      referee.vz = t < 0.94 ? 4.4 : 0;
      referee.facing = 0;
    }
  }

  function positionKickoffPrep(players, referee, progress01) {
    const t = clamp(progress01, 0, 1);
    const eased = t * t * (3 - 2 * t);
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      const targetX = p.id === 'h-fw' ? -1.2 : p.anchor.x;
      const targetZ = p.id === 'h-fw' ? 0 : p.anchor.z;
      p.x += (targetX - p.x) * Math.min(1, eased * 0.22 + 0.08);
      p.z += (targetZ - p.z) * Math.min(1, eased * 0.22 + 0.08);
      const dx = targetX - p.x;
      const dz = targetZ - p.z;
      const d = Math.hypot(dx, dz);
      p.vx = d > 0.35 ? (dx / d) * 6.5 : 0;
      p.vz = d > 0.35 ? (dz / d) * 6.5 : 0;
      p.facing = d > 0.45 ? Math.atan2(dx, dz) : (p.teamId === 'home' ? Math.PI / 2 : -Math.PI / 2);
    }
    if (referee) {
      referee.x += (0 - referee.x) * 0.14;
      referee.z += (-7.5 - referee.z) * 0.14;
      referee.vx = 0;
      referee.vz = 0;
      referee.facing = 0;
    }
  }

  function stepPreMatch(dt, players, referee, atmosphere = null) {
    if (activeMode !== 'prematch') return true;
    elapsed += dt;

    let currentStage = PREMATCH_STAGES[PREMATCH_STAGES.length - 1];
    for (let i = 0; i < PREMATCH_STAGES.length; i++) {
      if (elapsed >= PREMATCH_STAGES[i].start && elapsed < PREMATCH_STAGES[i].end) {
        currentStage = PREMATCH_STAGES[i];
        break;
      }
    }
    stageId = currentStage.id;

    if (stageId !== lastStageId) {
      lastStageId = stageId;
      if (stageId === 'player_entrance') {
        atmosphere?.pushAnnouncement('PLAYERS WALK OUT', 'TEAMS ARE ENTERING STRIKER DOME PITCH!', 2.6);
      } else if (stageId === 'kickoff_prep') {
        atmosphere?.pushAnnouncement('REFEREE READY', 'PLAYERS TAKING KICKOFF POSITIONS', 2.0);
      }
    }

    if (stageId === 'player_entrance') {
      const p = (elapsed - currentStage.start) / (currentStage.end - currentStage.start);
      positionTunnelEntrance(players, referee, p);
    } else if (stageId === 'kickoff_prep') {
      const p = (elapsed - currentStage.start) / (currentStage.end - currentStage.start);
      positionKickoffPrep(players, referee, p);
    } else {
      // Keep players staged cleanly during stadium flyover & lineup graphic
      positionTunnelEntrance(players, referee, 0);
    }

    if (elapsed >= duration) {
      activeMode = 'none';
      stageId = 'none';
      return true;
    }
    return false;
  }

  function startPostMatch(matchState, players, audio = null, stadium = null, atmosphere = null) {
    // Prevent post-match presentation from starting twice for the same match
    if (postMatchRunForSession === matchSessionId) return false;
    postMatchRunForSession = matchSessionId;

    activeMode = 'postmatch';
    elapsed = 0;
    duration = POSTMATCH_DURATION;
    stageId = POSTMATCH_STAGES[0].id;
    lastStageId = stageId;

    const { ratings, motm } = computePlayerRatings(players, matchState.stats, matchState.score);
    const homeScore = matchState.score.home;
    const awayScore = matchState.score.away;
    const outcome = homeScore > awayScore ? 'home' : (awayScore > homeScore ? 'away' : 'draw');

    featuredPlayerId = motm?.id ?? 'h-fw';

    // Apply outcome-driven player reactions without modifying match results
    const winStyles = ['arms_raised', 'fist_pump', 'signature', 'point_sky'];
    for (let i = 0; i < players.length; i++) {
      const p = players[i];
      p.vx = 0;
      p.vz = 0;
      if (!p.celebration) {
        p.celebration = { active: false, id: 'none', code: 0, role: 'none', phase: 'none', time: 0, blend: 0 };
      }
      if (outcome === 'draw') {
        p.celebration.active = true;
        p.celebration.id = 'calm';
        p.celebration.code = CELEBRATION_CODE.calm;
        p.celebration.role = 'teammate';
        p.celebration.phase = 'synced';
        p.celebration.time = 0;
        p.celebration.blend = 0;
      } else if (p.teamId === outcome) {
        const style = p.id === featuredPlayerId ? (p.celebrationId || 'signature') : winStyles[i % winStyles.length];
        p.celebration.active = true;
        p.celebration.id = style;
        p.celebration.code = CELEBRATION_CODE[style] ?? CELEBRATION_CODE.arms_raised;
        p.celebration.role = 'teammate';
        p.celebration.phase = 'synced';
        p.celebration.time = 0;
        p.celebration.blend = 0;
      } else {
        p.celebration.active = true;
        p.celebration.id = 'disappointed';
        p.celebration.code = CELEBRATION_CODE.disappointed;
        p.celebration.role = 'conceding';
        p.celebration.phase = 'disappointed';
        p.celebration.time = 0;
        p.celebration.blend = 0;
      }
    }

    const stats = matchState.stats;
    const totPoss = Math.max(1, stats.possessionTicks.home + stats.possessionTicks.away);
    const homePoss = Math.round((stats.possessionTicks.home / totPoss) * 100);
    const homePassAtt = Math.max(stats.passes.home, stats.passesAttempted?.home ?? stats.passes.home);
    const awayPassAtt = Math.max(stats.passes.away, stats.passesAttempted?.away ?? stats.passes.away);
    const homePassAcc = homePassAtt > 0 ? Math.min(100, Math.round((stats.passes.home / homePassAtt) * 100)) : 0;
    const awayPassAcc = awayPassAtt > 0 ? Math.min(100, Math.round((stats.passes.away / awayPassAtt) * 100)) : 0;

    postMatchData = {
      outcome,
      score: { home: homeScore, away: awayScore },
      statsSummary: {
        possession: { home: homePoss, away: 100 - homePoss },
        shots: { home: stats.shots.home, away: stats.shots.away },
        shotsOnTarget: { home: stats.shotsOnTarget?.home ?? stats.shots.home, away: stats.shotsOnTarget?.away ?? stats.shots.away },
        passAccuracy: { home: homePassAcc, away: awayPassAcc },
        fouls: { home: stats.fouls?.home ?? 0, away: stats.fouls?.away ?? 0 },
        corners: { home: stats.corners?.home ?? 0, away: stats.corners?.away ?? 0 },
        saves: { home: stats.saves?.home ?? 0, away: stats.saves?.away ?? 0 },
      },
      ratings,
      motm,
    };

    audio?.playFinalWhistle?.();
    if (outcome === 'home') {
      stadium?.setCrowdExcitement?.(1.0);
      audio?.playGoalRoar?.();
    } else {
      stadium?.setCrowdExcitement?.(0.65);
    }
    atmosphere?.pushAnnouncement(
      'FULL TIME',
      outcome === 'draw'
        ? `ALL SQUARE AT STRIKER DOME (${homeScore} - ${awayScore})`
        : `${outcome === 'home' ? matchState.homeClub.name : matchState.opponentClub.name} WINS ${homeScore} - ${awayScore}!`,
      3.8,
    );
    return true;
  }

  function stepPostMatch(dt, players) {
    if (activeMode !== 'postmatch') return true;
    elapsed += dt;

    let currentStage = POSTMATCH_STAGES[POSTMATCH_STAGES.length - 1];
    for (let i = 0; i < POSTMATCH_STAGES.length; i++) {
      if (elapsed >= POSTMATCH_STAGES[i].start && elapsed < POSTMATCH_STAGES[i].end) {
        currentStage = POSTMATCH_STAGES[i];
        break;
      }
    }
    stageId = currentStage.id;

    // Advance smooth celebration / disappointment blend for all players
    for (let i = 0; i < players.length; i++) {
      const cs = players[i].celebration;
      if (cs?.active) {
        cs.time += dt;
        cs.blend = clamp(cs.blend + dt * 2.8, 0, 1);
      }
    }

    if (elapsed >= duration) {
      activeMode = 'none';
      stageId = 'none';
      return true;
    }
    return false;
  }

  function skipActivePresentation() {
    const prev = activeMode;
    activeMode = 'none';
    stageId = 'none';
    return prev;
  }

  function getStageProgress() {
    const list = activeMode === 'prematch' ? PREMATCH_STAGES : (activeMode === 'postmatch' ? POSTMATCH_STAGES : null);
    if (!list) return 0;
    const st = list.find((s) => s.id === stageId);
    if (!st) return 0;
    return clamp((elapsed - st.start) / Math.max(0.01, st.end - st.start), 0, 1);
  }

  return {
    beginNewMatchSession,
    startPreMatch,
    stepPreMatch,
    startPostMatch,
    stepPostMatch,
    skipActivePresentation,
    isActive: () => activeMode !== 'none',
    getMode: () => activeMode,
    getStageId: () => stageId,
    getStageProgress,
    getProgress: () => (duration > 0 ? clamp(elapsed / duration, 0, 1) : 0),
    getPreMatchData: () => preMatchData,
    getPostMatchData: () => postMatchData,
    getFeaturedPlayerId: () => featuredPlayerId,
  };
}
