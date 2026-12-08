import { CUP_PRESETS, LEAGUE_PRESETS, OPPONENT_CLUBS } from './config.js';
import { createSeededRng } from './random.js';

export function createCompetitionManager() {
  const rng = createSeededRng(20261210);

  const state = {
    mode: 'quick', // 'quick' | 'cup' | 'league'
    selectedOpponentId: 'aurora',
    selectedLeagueId: 'england',
    selectedCupId: 'champions',
    homeClubName: 'SOLARIS FC',
    cupStage: 0,
    cupTrophies: 0,
    leagueMatchday: 0,
    leagueTitles: 0,
    table: [],
  };

  function getSelectedLeague() {
    return LEAGUE_PRESETS.find((l) => l.id === state.selectedLeagueId) ?? LEAGUE_PRESETS[0];
  }

  function getSelectedCup() {
    return CUP_PRESETS.find((c) => c.id === state.selectedCupId) ?? CUP_PRESETS[0];
  }

  function rebuildLeagueTable() {
    const league = getSelectedLeague();
    state.leagueMatchday = 0;
    state.table = [
      { id: 'home', name: state.homeClubName, mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
      ...league.clubs.map((c) => ({
        id: c.id,
        name: c.name,
        mp: 0,
        w: 0,
        d: 0,
        l: 0,
        gf: 0,
        ga: 0,
        pts: 0,
      })),
    ];
  }

  rebuildLeagueTable();

  function setHomeClubName(name) {
    state.homeClubName = name;
    const row = state.table.find((r) => r.id === 'home');
    if (row) row.name = name;
  }

  function setLeague(leagueId) {
    if (LEAGUE_PRESETS.some((l) => l.id === leagueId)) {
      state.selectedLeagueId = leagueId;
      rebuildLeagueTable();
    }
  }

  function setCup(cupId) {
    if (CUP_PRESETS.some((c) => c.id === cupId)) {
      state.selectedCupId = cupId;
      state.cupStage = 0;
    }
  }

  function getClubById(id) {
    for (const c of OPPONENT_CLUBS) if (c.id === id) return c;
    for (const l of LEAGUE_PRESETS) {
      const found = l.clubs.find((c) => c.id === id);
      if (found) return found;
    }
    return OPPONENT_CLUBS[0];
  }

  function getActiveFixture() {
    if (state.mode === 'cup') {
      const cup = getSelectedCup();
      const round = cup.rounds[Math.min(state.cupStage, cup.rounds.length - 1)];
      return {
        mode: 'cup',
        label: `${cup.name} • ${round.roundName}`,
        opponent: round.club,
        bonusReward: round.reward,
      };
    }
    if (state.mode === 'league') {
      const league = getSelectedLeague();
      const opp = league.clubs[state.leagueMatchday % league.clubs.length];
      return {
        mode: 'league',
        label: `${league.name} • MATCHDAY ${state.leagueMatchday + 1}/${league.clubs.length}`,
        opponent: opp,
        bonusReward: 2.5,
      };
    }
    const opp = getClubById(state.selectedOpponentId);
    return {
      mode: 'quick',
      label: 'EXHIBITION QUICK MATCH',
      opponent: opp,
      bonusReward: 0,
    };
  }

  function applyTableRow(clubId, gf, ga) {
    const row = state.table.find((r) => r.id === clubId);
    if (!row) return;
    row.mp += 1;
    row.gf += gf;
    row.ga += ga;
    if (gf > ga) {
      row.w += 1;
      row.pts += 3;
    } else if (gf === ga) {
      row.d += 1;
      row.pts += 1;
    } else {
      row.l += 1;
    }
  }

  function sortLeagueTable() {
    state.table.sort((a, b) => (b.pts - a.pts) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf));
  }

  function recordMatchResult(homeGoals, awayGoals) {
    const fixture = getActiveFixture();
    let summary = '';
    let extraBonus = 0;

    if (fixture.mode === 'cup') {
      const cup = getSelectedCup();
      if (homeGoals >= awayGoals) {
        extraBonus = fixture.bonusReward;
        if (state.cupStage >= cup.rounds.length - 1) {
          state.cupTrophies += 1;
          state.cupStage = 0;
          summary = `CHAMPIONS! ${cup.name} WON (+$${extraBonus.toFixed(1)}M)`;
        } else {
          state.cupStage += 1;
          summary = `ADVANCED TO ${cup.rounds[state.cupStage].roundName} (+$${extraBonus.toFixed(1)}M)`;
        }
      } else {
        state.cupStage = 0;
        summary = `ELIMINATED FROM ${cup.name} — NEW BRACKET READY`;
      }
    } else if (fixture.mode === 'league') {
      const league = getSelectedLeague();
      applyTableRow('home', homeGoals, awayGoals);
      applyTableRow(fixture.opponent.id, awayGoals, homeGoals);

      const others = state.table.filter((r) => r.id !== 'home' && r.id !== fixture.opponent.id);
      if (others.length >= 2) {
        const g1 = rng.int(0, 3);
        const g2 = rng.int(0, 3);
        applyTableRow(others[0].id, g1, g2);
        applyTableRow(others[1].id, g2, g1);
      }
      sortLeagueTable();

      state.leagueMatchday += 1;
      if (homeGoals > awayGoals) extraBonus = fixture.bonusReward;
      if (state.leagueMatchday >= league.clubs.length) {
        const rank = state.table.findIndex((r) => r.id === 'home') + 1;
        if (rank === 1) {
          state.leagueTitles += 1;
          extraBonus += 6.5;
          summary = `${league.name} CHAMPIONS (#1)! +$${extraBonus.toFixed(1)}M`;
        } else {
          summary = `SEASON COMPLETE — FINISHED #${rank} IN ${league.name}`;
        }
        rebuildLeagueTable();
      } else {
        summary = `${league.name}: ${homeGoals > awayGoals ? '+3 PTS' : homeGoals === awayGoals ? '+1 PT' : '0 PTS'}`;
      }
    }

    return { summary, extraBonus };
  }

  return {
    state,
    getSelectedLeague,
    getSelectedCup,
    getActiveFixture,
    recordMatchResult,
    setHomeClubName,
    setLeague,
    setCup,
    setMode(mode) { state.mode = mode; },
    setOpponent(id) { state.selectedOpponentId = id; },
  };
}
