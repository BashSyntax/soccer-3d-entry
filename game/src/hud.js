import * as THREE from 'three';
import { CLUB_BADGES, MATCH, NATIONS, PITCH } from './config.js';

export function createHudController() {
  const el = {
    matchHudLayer: document.getElementById('match-hud-layer'),
    scoreHome: document.getElementById('score-home'),
    scoreAway: document.getElementById('score-away'),
    homeTag: document.getElementById('home-tag'),
    homeFull: document.getElementById('home-full'),
    homeSwatch: document.getElementById('home-swatch'),
    homeBadgeHud: document.getElementById('home-badge-hud'),
    awayTag: document.getElementById('away-tag'),
    awayFull: document.getElementById('away-full'),
    awaySwatch: document.getElementById('away-swatch'),
    ftHomeName: document.getElementById('ft-home-name'),
    fixtureHomeName: document.getElementById('fixture-home-name'),
    menuClubBadge: document.getElementById('menu-club-badge'),
    menuClubTitle: document.getElementById('menu-club-title'),
    clubPreviewName: document.getElementById('club-preview-name'),
    clubPreviewNation: document.getElementById('club-preview-nation'),
    clubPreviewBadge: document.getElementById('club-preview-badge'),
    clubPreviewJersey: document.getElementById('club-preview-jersey'),
    cupHeading: document.getElementById('cup-heading'),
    leagueHeading: document.getElementById('league-heading'),
    matchHalf: document.getElementById('match-half'),
    matchClock: document.getElementById('match-clock'),
    eventBanner: document.getElementById('event-banner'),
    eventKicker: document.getElementById('event-kicker'),
    eventTitle: document.getElementById('event-title'),
    eventSub: document.getElementById('event-sub'),
    activeJersey: document.getElementById('active-jersey'),
    activeName: document.getElementById('active-name'),
    activeRole: document.getElementById('active-role'),
    pressBadge: document.getElementById('press-badge'),
    staminaFill: document.getElementById('stamina-fill'),
    powerFill: document.getElementById('power-fill'),
    titleOverlay: document.getElementById('title-overlay'),
    fulltimeOverlay: document.getElementById('fulltime-overlay'),
    ftModeKicker: document.getElementById('ft-mode-kicker'),
    ftHeadline: document.getElementById('ft-headline'),
    ftAwayName: document.getElementById('ft-away-name'),
    ftScore: document.getElementById('ft-score'),
    statPossHome: document.getElementById('stat-poss-home'),
    statPossAway: document.getElementById('stat-poss-away'),
    statShotsHome: document.getElementById('stat-shots-home'),
    statShotsAway: document.getElementById('stat-shots-away'),
    statSotHome: document.getElementById('stat-sot-home'),
    statSotAway: document.getElementById('stat-sot-away'),
    statPassHome: document.getElementById('stat-pass-home'),
    statPassAway: document.getElementById('stat-pass-away'),
    statFoulsHome: document.getElementById('stat-fouls-home'),
    statFoulsAway: document.getElementById('stat-fouls-away'),
    statCornersHome: document.getElementById('stat-corners-home'),
    statCornersAway: document.getElementById('stat-corners-away'),
    statSavesHome: document.getElementById('stat-saves-home'),
    statSavesAway: document.getElementById('stat-saves-away'),
    ftRatingsBody: document.getElementById('ft-ratings-body'),
    ftMotm: document.getElementById('ft-motm'),
    ftReward: document.getElementById('ft-reward'),
    scoreboardBar: document.getElementById('scoreboard-bar'),
    clubBar: document.getElementById('club-bar'),
    presentationOverlay: document.getElementById('presentation-overlay'),
    presStadiumCard: document.getElementById('pres-stadium-card'),
    presFixtureKicker: document.getElementById('pres-fixture-kicker'),
    presStadiumTitle: document.getElementById('pres-stadium-title'),
    presHomePill: document.getElementById('pres-home-pill'),
    presAwayPill: document.getElementById('pres-away-pill'),
    presLineupCard: document.getElementById('pres-lineup-card'),
    presHomeHeader: document.getElementById('pres-home-header'),
    presAwayHeader: document.getElementById('pres-away-header'),
    presHomeXi: document.getElementById('pres-home-xi'),
    presAwayXi: document.getElementById('pres-away-xi'),
    presStageLabel: document.getElementById('pres-stage-label'),
    hudDiffBadge: document.getElementById('hud-diff-badge'),
    hudBudget: document.getElementById('hud-budget'),
    menuBudgetVal: document.getElementById('menu-budget-val'),
    menuTrophiesVal: document.getElementById('menu-trophies-val'),
    fixtureModeLabel: document.getElementById('fixture-mode-label'),
    fixtureHomeTactic: document.getElementById('fixture-home-tactic'),
    fixtureOppName: document.getElementById('fixture-opp-name'),
    fixtureOppRating: document.getElementById('fixture-opp-rating'),
    hubTransferList: document.getElementById('hub-transfer-list'),
    hubAucOvr: document.getElementById('hub-auc-ovr'),
    hubAucRole: document.getElementById('hub-auc-role'),
    hubAucTimer: document.getElementById('hub-auc-timer'),
    hubAucName: document.getElementById('hub-auc-name'),
    hubAucTrait: document.getElementById('hub-auc-trait'),
    hubAucStats: document.getElementById('hub-auc-stats'),
    hubAucBid: document.getElementById('hub-auc-bid'),
    hubAucBidder: document.getElementById('hub-auc-bidder'),
    hubMarketLog: document.getElementById('hub-market-log'),
    starterList: document.getElementById('starter-list'),
    benchList: document.getElementById('bench-list'),
    cupBracketList: document.getElementById('cup-bracket-list'),
    leagueTableBody: document.getElementById('league-table-body'),
    playerNameplate: document.getElementById('player-nameplate'),
    nameplateText: document.getElementById('nameplate-text'),
    replayBug: document.getElementById('replay-bug'),
    replayKicker: document.getElementById('replay-kicker'),
    varReviewPanel: document.getElementById('var-review-panel'),
    varReviewTitle: document.getElementById('var-review-title'),
    varReviewDetail: document.getElementById('var-review-detail'),
    replayBugLabel: document.getElementById('replay-bug-label'),
    replaySpeedBadge: document.getElementById('replay-speed-badge'),
    replayDock: document.getElementById('replay-dock'),
    replayScorerLine: document.getElementById('replay-scorer-line'),
    replayTimecode: document.getElementById('replay-timecode'),
    replayPauseBtn: document.getElementById('btn-replay-pause'),
    replayLetterboxTop: document.getElementById('replay-letterbox-top'),
    replayLetterboxBottom: document.getElementById('replay-letterbox-bottom'),
    replayProgress: document.getElementById('replay-progress'),
    replayGoalPip: document.getElementById('replay-goal-pip'),
    playerHud: document.getElementById('player-hud'),
    radarPanel: document.getElementById('radar-panel'),
    controlsHud: document.getElementById('controls-hud'),
    paToast: document.getElementById('pa-toast'),
    paKicker: document.getElementById('pa-kicker'),
    paMessage: document.getElementById('pa-message'),
    inmatchSubRow: document.getElementById('inmatch-sub-row'),
    radarCanvas: document.getElementById('tactical-radar'),
  };

  const projVec = new THREE.Vector3();
  let lastLineupKey = '';
  let lastRatingsKey = '';

  const radarCtx = el.radarCanvas.getContext('2d');

  function formatMatchClock(seconds) {
    const totalMatchSecs = MATCH.halfDurationSeconds * 2;
    const ratio = Math.min(1, Math.max(0, seconds / totalMatchSecs));
    const displayTotalSeconds = Math.floor(ratio * 90 * 60);
    const mins = Math.floor(displayTotalSeconds / 60);
    const secs = displayTotalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function renderTacticalRadar(players, ball, homeColor, awayColor) {
    const ctx = radarCtx;
    const w = el.radarCanvas.width;
    const h = el.radarCanvas.height;

    ctx.fillStyle = '#124a28';
    ctx.fillRect(0, 0, w, h);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let i = 0; i < 8; i += 2) {
      ctx.fillRect((w / 8) * i, 0, w / 8, h);
    }

    const pad = 8;
    const fw = w - pad * 2;
    const fh = h - pad * 2;
    ctx.strokeStyle = 'rgba(240, 250, 245, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(pad, pad, fw, fh);

    ctx.beginPath();
    ctx.moveTo(w / 2, pad);
    ctx.lineTo(w / 2, pad + fh);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 14, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeRect(pad, h / 2 - 26, 20, 52);
    ctx.strokeRect(pad + fw - 20, h / 2 - 26, 20, 52);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(pad - 3, h / 2 - 12, 3, 24);
    ctx.fillRect(pad + fw, h / 2 - 12, 3, 24);

    const toRx = (x) => pad + ((x + PITCH.halfLength) / PITCH.length) * fw;
    const toRy = (z) => pad + ((z + PITCH.halfWidth) / PITCH.width) * fh;

    for (const p of players) {
      const rx = toRx(p.x);
      const ry = toRy(p.z);
      ctx.beginPath();
      ctx.arc(rx, ry, p.isSelected ? 4.8 : 3.6, 0, Math.PI * 2);
      ctx.fillStyle = p.teamId === 'home' ? homeColor : awayColor;
      ctx.fill();
      if (p.isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    const bx = toRx(ball.x);
    const by = toRy(ball.z);
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = '#09121d';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function renderSquadPanel(players, bench, selectedStarterId, onSelectStarter, onSwapBench) {
    if (!el.starterList || !el.benchList) return;
    el.starterList.innerHTML = '';
    el.benchList.innerHTML = '';

    const starters = players.filter((p) => p.teamId === 'home');
    for (const p of starters) {
      const card = document.createElement('div');
      card.className = `roster-card${p.id === selectedStarterId ? ' selected-swap' : ''}`;
      card.innerHTML = `
        <span class="ovr-badge">${p.ovr}</span>
        <div>
          <div class="tr-name">#${p.number} ${p.name}</div>
          <div class="tr-meta">${p.role} • PAC ${p.pace} SHO ${p.shot} PAS ${p.pass}</div>
        </div>
        <div class="mini-bar-wrap">
          <span>STAMINA ${Math.round(p.stamina)}%</span>
          <div class="mini-track"><div class="mini-fill-stam" style="width:${Math.round(p.stamina)}%"></div></div>
        </div>
        <div class="mini-bar-wrap">
          <span>MORALE ${Math.round(p.morale)}%</span>
          <div class="mini-track"><div class="mini-fill-morale" style="width:${Math.round(p.morale)}%"></div></div>
        </div>
      `;
      card.addEventListener('click', () => onSelectStarter(p.id));
      el.starterList.appendChild(card);
    }

    bench.forEach((b, idx) => {
      const card = document.createElement('div');
      card.className = 'roster-card';
      card.innerHTML = `
        <span class="ovr-badge">${b.ovr}</span>
        <div>
          <div class="tr-name">#${b.number} ${b.name}</div>
          <div class="tr-meta">${b.role} • PAC ${b.pace} SHO ${b.shot} PAS ${b.pass}</div>
        </div>
        <div class="mini-bar-wrap">
          <span>STAMINA ${Math.round(b.stamina)}%</span>
          <div class="mini-track"><div class="mini-fill-stam" style="width:${Math.round(b.stamina)}%"></div></div>
        </div>
        <div class="mini-bar-wrap">
          <span>MORALE ${Math.round(b.morale)}%</span>
          <div class="mini-track"><div class="mini-fill-morale" style="width:${Math.round(b.morale)}%"></div></div>
        </div>
      `;
      card.addEventListener('click', () => onSwapBench(idx));
      el.benchList.appendChild(card);
    });
  }

  function renderCompetitionsPanel(competitions) {
    const cup = competitions.getSelectedCup();
    const league = competitions.getSelectedLeague();
    if (el.cupHeading) el.cupHeading.textContent = `${cup.name} • KNOCKOUT BRACKET`;
    if (el.leagueHeading) el.leagueHeading.textContent = `${league.name} • STANDINGS`;

    if (el.cupBracketList) {
      el.cupBracketList.innerHTML = '';
      cup.rounds.forEach((r, idx) => {
        const div = document.createElement('div');
        const isCurrent = idx === competitions.state.cupStage;
        const done = idx < competitions.state.cupStage;
        div.className = `bracket-row${isCurrent ? ' current-round' : ''}`;
        div.innerHTML = `
          <span>${r.roundName}: ${competitions.state.homeClubName} vs ${r.club.name}</span>
          <span>${done ? 'WON' : (isCurrent ? `NEXT (+$${r.reward.toFixed(1)}M)` : `+$${r.reward.toFixed(1)}M`)}</span>
        `;
        el.cupBracketList.appendChild(div);
      });
    }

    if (el.leagueTableBody) {
      el.leagueTableBody.innerHTML = '';
      competitions.state.table.forEach((row, idx) => {
        const tr = document.createElement('tr');
        if (row.id === 'home') tr.className = 'home-row';
        const gd = row.gf - row.ga;
        tr.innerHTML = `
          <td>${idx + 1}</td>
          <td>${row.name}</td>
          <td>${row.mp}</td>
          <td>${row.w}</td>
          <td>${row.d}</td>
          <td>${row.l}</td>
          <td>${gd >= 0 ? `+${gd}` : gd}</td>
          <td><strong>${row.pts}</strong></td>
        `;
        el.leagueTableBody.appendChild(tr);
      });
    }
  }

  function renderTransferList(marketState, onBuy) {
    if (!el.hubTransferList) return;
    el.hubTransferList.innerHTML = '';
    for (const item of marketState.transfers) {
      const row = document.createElement('div');
      row.className = 'transfer-row';
      const canBuy = !item.owned && marketState.budget >= item.price;
      row.innerHTML = `
        <div class="tr-info">
          <span class="ovr-badge">${item.ovr}</span>
          <div>
            <div class="tr-name">${item.name} <span class="tr-meta">#${item.number} ${item.role} • ${item.trait}</span></div>
            <div class="tr-meta">PACE ${item.pace} • SHOT ${item.shot} • PASS ${item.pass}</div>
          </div>
        </div>
        <button class="buy-btn" type="button" ${canBuy ? '' : 'disabled'}>
          ${item.owned ? 'SIGNED' : `SIGN $${item.price.toFixed(1)}M`}
        </button>
      `;
      row.querySelector('.buy-btn')?.addEventListener('click', () => onBuy(item.id));
      el.hubTransferList.appendChild(row);
    }
  }

  function updateHud(matchState, players, ball, input, marketState, competitions, atmosphere = null, camera = null, replay = null, presentation = null) {
    const onMenu = matchState.phase === 'TITLE';
    el.titleOverlay.classList.toggle('hidden', !onMenu);
    el.matchHudLayer.classList.toggle('hidden', onMenu);
    el.fulltimeOverlay.classList.toggle('hidden', matchState.phase !== 'FULLTIME');

    const home = matchState.homeClub;
    const opp = matchState.opponentClub;
    const badgeObj = CLUB_BADGES.find((b) => b.id === home.badgeId) ?? CLUB_BADGES[0];
    const nationObj = NATIONS.find((n) => n.id === home.nationId) ?? NATIONS[0];

    if (el.homeTag) el.homeTag.textContent = home.code;
    if (el.homeFull) el.homeFull.textContent = home.name;
    if (el.homeSwatch) el.homeSwatch.style.background = home.primaryHex;
    if (el.homeBadgeHud) el.homeBadgeHud.textContent = badgeObj.glyph;
    if (el.fixtureHomeName) el.fixtureHomeName.textContent = `${badgeObj.glyph} ${home.name}`;
    if (el.ftHomeName) el.ftHomeName.textContent = home.name;
    if (el.menuClubBadge) {
      el.menuClubBadge.textContent = badgeObj.glyph;
      el.menuClubBadge.style.borderColor = home.primaryHex;
      el.menuClubBadge.style.color = home.accentHex;
    }
    if (el.menuClubTitle) el.menuClubTitle.textContent = `${home.name} • ${nationObj.name}`;
    if (el.clubPreviewName) el.clubPreviewName.textContent = `${home.name} (${home.code})`;
    if (el.clubPreviewNation) el.clubPreviewNation.textContent = `NATION: ${nationObj.name} (${nationObj.code})`;
    if (el.clubPreviewBadge) {
      el.clubPreviewBadge.textContent = badgeObj.glyph;
      el.clubPreviewBadge.style.background = home.secondaryHex;
      el.clubPreviewBadge.style.borderColor = home.primaryHex;
      el.clubPreviewBadge.style.color = home.accentHex;
    }
    if (el.clubPreviewJersey) {
      el.clubPreviewJersey.style.background = home.pattern === 'stripes'
        ? `repeating-linear-gradient(90deg, ${home.primaryHex} 0 18px, ${home.secondaryHex} 18px 32px)`
        : (home.pattern === 'hoop'
          ? `linear-gradient(180deg, ${home.primaryHex} 0 34%, ${home.secondaryHex} 34% 66%, ${home.primaryHex} 66% 100%)`
          : `linear-gradient(135deg, ${home.primaryHex} 0 42%, ${home.secondaryHex} 42% 58%, ${home.primaryHex} 58% 100%)`);
      el.clubPreviewJersey.style.borderColor = home.accentHex;
    }

    if (el.awayTag) el.awayTag.textContent = opp.code;
    if (el.awayFull) el.awayFull.textContent = opp.name;
    if (el.awaySwatch) el.awaySwatch.style.background = opp.primaryHex;

    const provisionalGoal = matchState.phase === 'VAR_REVIEW' && matchState.pendingGoalDecision?.team;
    el.scoreHome.textContent = String(Math.max(0, matchState.score.home - (provisionalGoal === 'home' ? 1 : 0)));
    el.scoreAway.textContent = String(Math.max(0, matchState.score.away - (provisionalGoal === 'away' ? 1 : 0)));
    el.scoreHome.classList.toggle('score-pulse', !provisionalGoal && matchState.scorePulseTimer > 0 && matchState.scorePulseTeam === 'home');
    el.scoreAway.classList.toggle('score-pulse', !provisionalGoal && matchState.scorePulseTimer > 0 && matchState.scorePulseTeam === 'away');
    el.hudDiffBadge.textContent = (matchState.difficultyId === 'rookie' ? 'EASY' : matchState.difficultyId).toUpperCase();

    if (marketState) {
      const bStr = `$${marketState.budget.toFixed(1)}M`;
      el.hudBudget.textContent = bStr;
      if (el.menuBudgetVal) el.menuBudgetVal.textContent = bStr;
    }

    if (competitions) {
      if (el.menuTrophiesVal) {
        el.menuTrophiesVal.textContent = `${competitions.state.cupTrophies} CUP • ${competitions.state.leagueTitles} LG`;
      }
      const fx = competitions.getActiveFixture();
      if (el.fixtureModeLabel) el.fixtureModeLabel.textContent = fx.label;
      if (el.fixtureOppName) el.fixtureOppName.textContent = fx.opponent.name;
      if (el.fixtureOppRating) el.fixtureOppRating.textContent = `OVR ${fx.opponent.rating} • AI CLUB`;
      if (el.fixtureHomeTactic) {
        el.fixtureHomeTactic.textContent = `${matchState.formationId.toUpperCase()} • ${el.hudDiffBadge.textContent}`;
      }
    }

    el.matchHalf.textContent = matchState.phase === 'FULLTIME'
      ? 'FT'
      : (matchState.half === 1 ? '1ST' : '2ND');
    el.matchClock.textContent = matchState.phase === 'FULLTIME'
      ? '90:00'
      : formatMatchClock(matchState.clockSeconds);

    if (matchState.banner.visible) {
      el.eventBanner.classList.remove('hidden');
      el.eventBanner.classList.toggle('away-event', matchState.banner.away);
      el.eventKicker.textContent = matchState.banner.kicker;
      el.eventTitle.textContent = matchState.banner.title;
      el.eventSub.textContent = matchState.banner.sub;
    } else {
      el.eventBanner.classList.add('hidden');
    }

    const active = players.find((p) => p.id === matchState.controlledId) ?? players[4];
    if (active) {
      el.activeJersey.textContent = `#${active.number}`;
      el.activeName.textContent = active.name;
      const inPoss = ball.ownerId === active.id;
      el.activeRole.textContent = `${active.role} • MORALE ${Math.round(active.morale)}% • ${inPoss ? 'IN POSSESSION' : 'PRESSING'}`;
      el.staminaFill.style.width = `${Math.round(active.stamina)}%`;
      el.powerFill.style.width = `${Math.round((input?.shotCharge ?? 0) * 100)}%`;

      const pressingNow = Boolean(input?.pressingHeld) || active.tackleTimer > 0;
      el.pressBadge.textContent = pressingNow ? 'PRESSING' : (inPoss ? 'PASS / SHOOT' : 'PRESS READY');
      el.pressBadge.classList.toggle('pressing', pressingNow);
    }

    if (matchState.phase === 'FULLTIME') {
      const h = matchState.score.home;
      const a = matchState.score.away;
      if (el.ftModeKicker) el.ftModeKicker.textContent = `FULL TIME • ${matchState.fixtureLabel}`;
      if (el.ftAwayName) el.ftAwayName.textContent = opp.name;
      el.ftHeadline.textContent = h > a ? `${home.name} VICTORY` : (a > h ? `${opp.name} VICTORY` : 'FULL TIME DRAW');
      el.ftScore.textContent = `${h} : ${a}`;

      const postData = presentation?.getPostMatchData?.();
      const s = postData?.statsSummary;
      if (s) {
        el.statPossHome.textContent = `${s.possession.home}%`;
        el.statPossAway.textContent = `${s.possession.away}%`;
        el.statShotsHome.textContent = String(s.shots.home);
        el.statShotsAway.textContent = String(s.shots.away);
        if (el.statSotHome) el.statSotHome.textContent = String(s.shotsOnTarget.home);
        if (el.statSotAway) el.statSotAway.textContent = String(s.shotsOnTarget.away);
        el.statPassHome.textContent = `${s.passAccuracy.home}%`;
        el.statPassAway.textContent = `${s.passAccuracy.away}%`;
        if (el.statFoulsHome) el.statFoulsHome.textContent = String(s.fouls.home);
        if (el.statFoulsAway) el.statFoulsAway.textContent = String(s.fouls.away);
        if (el.statCornersHome) el.statCornersHome.textContent = String(s.corners.home);
        if (el.statCornersAway) el.statCornersAway.textContent = String(s.corners.away);
        if (el.statSavesHome) el.statSavesHome.textContent = String(s.saves.home);
        if (el.statSavesAway) el.statSavesAway.textContent = String(s.saves.away);
      }

      const motm = postData?.motm;
      if (motm) {
        const motmClub = motm.teamId === 'home' ? home.code : opp.code;
        el.ftMotm.textContent = `MAN OF THE MATCH: #${motm.number} ${motm.name} (${motmClub}) • RTG ${motm.rating.toFixed(1)} • ${motm.goals}G ${motm.assists}A ${motm.saves}SV`;
      } else {
        const topScorer = matchState.stats.scorers[0]?.player ?? 'K. VARGAS #10';
        el.ftMotm.textContent = `MAN OF THE MATCH: ${topScorer}`;
      }

      if (el.ftRatingsBody && postData?.ratings) {
        const rKey = `${h}:${a}:${postData.ratings.map((r) => `${r.id}${r.rating}`).join(',')}`;
        if (rKey !== lastRatingsKey) {
          lastRatingsKey = rKey;
          el.ftRatingsBody.innerHTML = '';
          postData.ratings.forEach((r, idx) => {
            const tr = document.createElement('tr');
            if (idx === 0) tr.className = 'home-row';
            const clubTag = r.teamId === 'home' ? home.code : opp.code;
            tr.innerHTML = `
              <td>${idx === 0 ? '★ ' : ''}#${r.number} ${r.name} <span class="tr-meta">(${clubTag})</span></td>
              <td>${r.role}</td>
              <td>${r.goals}</td>
              <td>${r.assists}</td>
              <td>${r.saves}</td>
              <td><strong>${r.rating.toFixed(1)}</strong></td>
            `;
            el.ftRatingsBody.appendChild(tr);
          });
        }
      }

      const note = matchState.lastCompetitionNote ? ` • ${matchState.lastCompetitionNote}` : '';
      el.ftReward.textContent = `${matchState.lastRewardText || '+$3.5M VICTORY TRANSFER BONUS EARNED'}${note}`;
    }

    if (marketState?.auction && el.hubAucName) {
      const a = marketState.auction;
      el.hubAucOvr.textContent = `${a.ovr} OVR`;
      el.hubAucRole.textContent = `${a.role} • #${a.number}`;
      el.hubAucTimer.textContent = a.status === 'LIVE' ? `${a.timeLeft.toFixed(1)}s` : a.status;
      el.hubAucName.textContent = a.name;
      el.hubAucTrait.textContent = a.trait;
      el.hubAucStats.textContent = `PACE ${a.pace} • SHOT ${a.shot} • PASS ${a.pass}`;
      el.hubAucBid.textContent = `$${a.currentBid.toFixed(1)}M`;
      el.hubAucBidder.textContent = a.highestBidder;
      if (el.hubMarketLog && marketState.log.length > 0) {
        el.hubMarketLog.textContent = marketState.log[0];
      }
    }

    const inReplay = matchState.phase === 'GOAL_REPLAY';
    const inVarReview = matchState.phase === 'VAR_REVIEW';
    const inPresentation = matchState.phase === 'PREMATCH_INTRO' || matchState.phase === 'POSTMATCH_CINEMATIC';
    const presStage = presentation?.getStageId?.() ?? 'none';
    const hidePlayHud = inReplay || inPresentation || inVarReview;
    const showScoreboard = !inPresentation || presStage === 'kickoff_prep' || matchState.phase === 'POSTMATCH_CINEMATIC';

    if (el.scoreboardBar) el.scoreboardBar.classList.toggle('hidden', !showScoreboard);
    if (el.clubBar) el.clubBar.classList.toggle('hidden', inPresentation);
    if (el.presentationOverlay) el.presentationOverlay.classList.toggle('hidden', !inPresentation);
    if (el.replayBug) el.replayBug.classList.toggle('hidden', !(inReplay || inVarReview));
    if (el.varReviewPanel) el.varReviewPanel.classList.toggle('hidden', !inVarReview);
    if (inVarReview) {
      if (el.varReviewTitle) el.varReviewTitle.textContent = matchState.varDecision || 'CHECKING DECISION';
      if (el.varReviewDetail) el.varReviewDetail.textContent = matchState.banner?.sub || 'REVIEW IN PROGRESS';
    }
    if (el.replayDock) el.replayDock.classList.toggle('hidden', !(inReplay || inVarReview));
    if (el.replayLetterboxTop) el.replayLetterboxTop.classList.toggle('hidden', !(inReplay || inVarReview || inPresentation));
    if (el.replayLetterboxBottom) el.replayLetterboxBottom.classList.toggle('hidden', !(inReplay || inVarReview || inPresentation));
    if (el.playerHud) el.playerHud.classList.toggle('hidden', hidePlayHud);
    if (el.radarPanel) el.radarPanel.classList.toggle('hidden', hidePlayHud);
    if (el.controlsHud) el.controlsHud.classList.toggle('hidden', hidePlayHud);

    if (inPresentation && presentation) {
      const preData = presentation.getPreMatchData?.();
      const showStadiumCard = matchState.phase === 'PREMATCH_INTRO' && presStage === 'stadium_flyover';
      const showLineupCard = matchState.phase === 'PREMATCH_INTRO' && presStage === 'team_lineups';
      if (el.presStadiumCard) el.presStadiumCard.classList.toggle('hidden', !showStadiumCard);
      if (el.presLineupCard) el.presLineupCard.classList.toggle('hidden', !showLineupCard);

      const stageLabels = {
        stadium_flyover: 'STADIUM INTRODUCTION',
        team_lineups: 'OFFICIAL STARTING XI',
        player_entrance: 'PLAYER TUNNEL ENTRANCE',
        kickoff_prep: 'KICKOFF PREPARATION',
        fulltime_whistle: 'FULL TIME • FINAL WHISTLE',
        winner_closeup: 'POST-MATCH PLAYER REACTIONS',
        crowd_salute: 'STADIUM SALUTE',
      };
      if (el.presStageLabel) el.presStageLabel.textContent = stageLabels[presStage] ?? 'MATCH PRESENTATION';

      if (preData) {
        if (el.presFixtureKicker) el.presFixtureKicker.textContent = `${preData.fixtureLabel} • ${preData.weatherLabel}`;
        if (el.presStadiumTitle) el.presStadiumTitle.textContent = preData.stadiumName;
        if (el.presHomePill) {
          el.presHomePill.textContent = `${preData.home.badgeGlyph} ${preData.home.name}`;
          el.presHomePill.style.borderColor = preData.home.primaryHex;
        }
        if (el.presAwayPill) {
          el.presAwayPill.textContent = `${preData.away.badgeGlyph} ${preData.away.name}`;
          el.presAwayPill.style.borderColor = preData.away.primaryHex;
        }
        if (showLineupCard && el.presHomeXi && el.presAwayXi) {
          const lKey = `${preData.home.name}:${preData.away.name}:${preData.home.xi.length}`;
          if (lKey !== lastLineupKey) {
            lastLineupKey = lKey;
            if (el.presHomeHeader) {
              el.presHomeHeader.textContent = `${preData.home.badgeGlyph} ${preData.home.name} (${preData.home.code})`;
              el.presHomeHeader.style.borderLeftColor = preData.home.primaryHex;
            }
            if (el.presAwayHeader) {
              el.presAwayHeader.textContent = `${preData.away.badgeGlyph} ${preData.away.name} (${preData.away.code})`;
              el.presAwayHeader.style.borderLeftColor = preData.away.primaryHex;
            }
            const renderXi = (targetEl, list) => {
              targetEl.innerHTML = '';
              list.forEach((p) => {
                const row = document.createElement('div');
                row.className = `pres-xi-row${p.isStar ? ' star-player' : ''}`;
                row.innerHTML = `
                  <span class="xi-num">#${p.number}</span>
                  <span class="xi-name">${p.name}${p.isStar ? ' ★' : ''}</span>
                  <span class="xi-pos">${p.role}</span>
                `;
                targetEl.appendChild(row);
              });
            };
            renderXi(el.presHomeXi, preData.home.xi);
            renderXi(el.presAwayXi, preData.away.xi);
          }
        }
      }
    }

    if ((inReplay || inVarReview) && replay) {
      const meta = replay.getGoalMeta();
      const angle = replay.getActiveCameraAngle().replace('_', ' ').toUpperCase();
      const isPaused = replay.isPaused ? replay.isPaused() : false;
      const isSlowMo = replay.isSlowMo ? replay.isSlowMo() : false;
      const effSpeed = replay.getEffectiveSpeed();
      const modeTag = isPaused ? 'PAUSED' : (isSlowMo ? 'SLOW-MO REPLAY' : 'INSTANT REPLAY');
      if (el.replayKicker) el.replayKicker.textContent = inVarReview ? 'VAR REVIEW • REPLAY FOOTAGE' : 'GOAL REPLAY';
      if (el.replayBug) {
        el.replayBug.classList.toggle('is-paused', isPaused);
        el.replayBug.classList.toggle('is-slowmo', isSlowMo);
      }
      if (el.replayBugLabel) el.replayBugLabel.textContent = `${modeTag} • ${angle}`;
      if (el.replaySpeedBadge) {
        el.replaySpeedBadge.textContent = isPaused ? 'PAUSED' : `${effSpeed.toFixed(2)}x`;
      }
      if (el.replayPauseBtn) {
        el.replayPauseBtn.textContent = isPaused ? '▶ RESUME (P)' : '⏸ PAUSE (P)';
        el.replayPauseBtn.classList.toggle('active-pause', isPaused);
      }
      if (el.replayScorerLine) {
        const assistStr = meta.assistName ? ` • ASSIST: ${meta.assistName}` : '';
        el.replayScorerLine.textContent = `${meta.scorerName}${assistStr}`;
      }
      if (el.replayTimecode && replay.getCurrentTimeSeconds && replay.getClipDurationSeconds) {
        const cur = replay.getCurrentTimeSeconds().toFixed(1).padStart(4, '0');
        const dur = replay.getClipDurationSeconds().toFixed(1).padStart(4, '0');
        el.replayTimecode.textContent = `${cur}s / ${dur}s`;
      }
      if (el.replayProgress) el.replayProgress.style.width = `${(replay.getProgress() * 100).toFixed(1)}%`;
      if (el.replayGoalPip) el.replayGoalPip.style.left = `${(replay.getGoalMarkerRatio() * 100).toFixed(1)}%`;
      document.querySelectorAll('[data-rcam]').forEach((b) => {
        b.classList.toggle('active', b.dataset.rcam === replay.getCameraMode());
      });
      document.querySelectorAll('[data-rspeed]').forEach((b) => {
        b.classList.toggle('active', String(b.dataset.rspeed) === String(replay.getSpeedMode()));
      });
    }

    const activePa = atmosphere?.getActiveAnnouncement?.();
    if (el.paToast) {
      if (activePa && !onMenu && matchState.phase !== 'FULLTIME') {
        el.paToast.classList.remove('hidden');
        el.paKicker.textContent = activePa.kicker;
        el.paMessage.textContent = activePa.message;
      } else {
        el.paToast.classList.add('hidden');
      }
    }

    if (el.playerNameplate && active && camera && matchState.phase === 'PLAYING') {
      projVec.set(active.x, 2.85, active.z);
      projVec.project(camera);
      if (projVec.z < 1) {
        const sx = (projVec.x * 0.5 + 0.5) * window.innerWidth;
        const sy = (-projVec.y * 0.5 + 0.5) * window.innerHeight;
        el.playerNameplate.style.left = `${Math.round(sx)}px`;
        el.playerNameplate.style.top = `${Math.round(sy)}px`;
        el.nameplateText.textContent = `#${active.number} ${active.name}`;
        el.playerNameplate.classList.remove('hidden');
      } else {
        el.playerNameplate.classList.add('hidden');
      }
    } else if (el.playerNameplate) {
      el.playerNameplate.classList.add('hidden');
    }

    if (!onMenu) {
      renderTacticalRadar(players, ball, home.primaryHex, opp.primaryHex);
    }
  }

  function renderInMatchSubs(bench, onSub) {
    if (!el.inmatchSubRow) return;
    el.inmatchSubRow.innerHTML = '';
    bench.slice(0, 3).forEach((sub, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-pill';
      btn.textContent = `▲ #${sub.number} ${sub.name} (${sub.role} ${sub.ovr})`;
      btn.addEventListener('click', () => onSub(idx));
      el.inmatchSubRow.appendChild(btn);
    });
  }

  return {
    updateHud,
    renderTransferList,
    renderSquadPanel,
    renderCompetitionsPanel,
    renderInMatchSubs,
  };
}
