import { OPPONENT_CLUBS } from './config.js';
import { createSeededRng } from './random.js';

export function createCompetitionManager() {
  const rng = createSeededRng(20261210);

  const cupRounds = [
    { roundName: 'QUARTERFINAL', opponentId: 'aurora', reward: 3.0 },
    { roundName: 'SEMIFINAL', opponentId: 'valkyrie', reward: 4.5 },
    { roundName: 'GRAND FINAL', opponentId: 'apex', reward: 8.0 },
  ];

  const leagueTable = [
    { id: 'solaris', name: 'SOLARIS FC', mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
    { id: 'aurora', name: 'AURORA UTD', mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
    { id: 'valkyrie', name: 'VALKYRIE SC', mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
    { id: 'titan', name: 'TITAN FC', mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
    { id: 'apex', name: 'APEX ATHLETIC', mp: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 },
  ];

  const leagueSchedule = ['aurora', 'valkyrie', 'titan', 'apex'];

  const state = {
    mode: 'quick', // 'quick' | 'cup' | 'league'
    selectedOpponentId: 'aurora',
    cupStage: 0,
    cupTrophies: 0,
    cupStatus: 'ACTIVE',
    leagueMatchday: 0,
    leagueTitles: 0,
    table: leagueTable,
  };

  function getClubById(id) {
    return OPPONENT_CLUBS.find((c) => c.id === id) ?? OPPONENT_CLUBS[0];
  }

  function getActiveFixture() {
    if (state.mode === 'cup') {
      const round = cupRounds[Math.min(state.cupStage, cupRounds.length - 1)];
      return {
        mode: 'cup',
        label: `STRIKER CUP • ${round.roundName}`,
        opponent: getClubById(round.opponentId),
        bonusReward: round.reward,
      };
    }
    if (state.mode === 'league') {
      const oppId = leagueSchedule[state.leagueMatchday % leagueSchedule.length];
      return {
        mode: 'league',
        label: `PREMIER LEAGUE • MATCHDAY ${state.leagueMatchday + 1}/${leagueSchedule.length}`,
        opponent: getClubById(oppId),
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
      if (homeGoals >= awayGoals) {
        extraBonus = fixture.bonusReward;
        if (state.cupStage >= cupRounds.length - 1) {
          state.cupTrophies += 1;
          state.cupStage = 0;
          summary = `CHAMPIONS! STRIKER CUP WON (+$${extraBonus.toFixed(1)}M)`;
        } else {
          state.cupStage += 1;
          summary = `ADVANCED TO ${cupRounds[state.cupStage].roundName} (+$${extraBonus.toFixed(1)}M)`;
        }
      } else {
        state.cupStage = 0;
        summary = 'ELIMINATED FROM CUP — NEW BRACKET READY';
      }
    } else if (fixture.mode === 'league') {
      applyTableRow('solaris', homeGoals, awayGoals);
      applyTableRow(fixture.opponent.id, awayGoals, homeGoals);

      // Simulate other league clubs cleanly on the same matchday
      const others = state.table.filter((r) => r.id !== 'solaris' && r.id !== fixture.opponent.id);
      if (others.length >= 2) {
        const g1 = rng.int(0, 3);
        const g2 = rng.int(0, 3);
        applyTableRow(others[0].id, g1, g2);
        applyTableRow(others[1].id, g2, g1);
      }
      sortLeagueTable();

      state.leagueMatchday += 1;
      if (homeGoals > awayGoals) extraBonus = fixture.bonusReward;
      if (state.leagueMatchday >= leagueSchedule.length) {
        const rank = state.table.findIndex((r) => r.id === 'solaris') + 1;
        if (rank === 1) {
          state.leagueTitles += 1;
          extraBonus += 6.0;
          summary = `LEAGUE CHAMPIONS (#1)! +$${extraBonus.toFixed(1)}M PRIZE`;
        } else {
          summary = `SEASON COMPLETE — FINISHED #${rank} IN TABLE`;
        }
        state.leagueMatchday = 0;
        for (const r of state.table) {
          r.mp = 0; r.w = 0; r.d = 0; r.l = 0; r.gf = 0; r.ga = 0; r.pts = 0;
        }
      } else {
        summary = `LEAGUE MATCHDAY RECORDED (${homeGoals > awayGoals ? '+3 PTS' : homeGoals === awayGoals ? '+1 PT' : '0 PTS'})`;
      }
    }

    return { summary, extraBonus };
  }

  return {
    state,
    cupRounds,
    getActiveFixture,
    recordMatchResult,
    setMode(mode) { state.mode = mode; },
    setOpponent(id) { state.selectedOpponentId = id; },
  };
}
