import { MATCH, PITCH, TEAMS } from './config.js';

export function createHudController() {
  const el = {
    scoreHome: document.getElementById('score-home'),
    scoreAway: document.getElementById('score-away'),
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
    ftHeadline: document.getElementById('ft-headline'),
    ftScore: document.getElementById('ft-score'),
    statPossHome: document.getElementById('stat-poss-home'),
    statPossAway: document.getElementById('stat-poss-away'),
    statShotsHome: document.getElementById('stat-shots-home'),
    statShotsAway: document.getElementById('stat-shots-away'),
    statPassHome: document.getElementById('stat-pass-home'),
    statPassAway: document.getElementById('stat-pass-away'),
    statTackleHome: document.getElementById('stat-tackle-home'),
    statTackleAway: document.getElementById('stat-tackle-away'),
    ftMotm: document.getElementById('ft-motm'),
    ftReward: document.getElementById('ft-reward'),
    hudDiffBadge: document.getElementById('hud-diff-badge'),
    hudBudget: document.getElementById('hud-budget'),
    marketBudgetVal: document.getElementById('market-budget-val'),
    transferList: document.getElementById('transfer-list'),
    aucOvr: document.getElementById('auc-ovr'),
    aucRole: document.getElementById('auc-role'),
    aucTimer: document.getElementById('auc-timer'),
    aucName: document.getElementById('auc-name'),
    aucTrait: document.getElementById('auc-trait'),
    aucStats: document.getElementById('auc-stats'),
    aucBid: document.getElementById('auc-bid'),
    aucBidder: document.getElementById('auc-bidder'),
    marketLog: document.getElementById('market-log'),
    radarCanvas: document.getElementById('tactical-radar'),
  };

  const radarCtx = el.radarCanvas.getContext('2d');

  function formatMatchClock(seconds) {
    const totalMatchSecs = MATCH.halfDurationSeconds * 2;
    const ratio = Math.min(1, Math.max(0, seconds / totalMatchSecs));
    const displayTotalSeconds = Math.floor(ratio * 90 * 60);
    const mins = Math.floor(displayTotalSeconds / 60);
    const secs = displayTotalSeconds % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function renderTacticalRadar(players, ball) {
    const ctx = radarCtx;
    const w = el.radarCanvas.width;
    const h = el.radarCanvas.height;

    ctx.fillStyle = '#124a28';
    ctx.fillRect(0, 0, w, h);

    // Stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let i = 0; i < 8; i += 2) {
      ctx.fillRect((w / 8) * i, 0, w / 8, h);
    }

    // Pitch outline & lines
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

    // Penalty boxes
    ctx.strokeRect(pad, h / 2 - 26, 20, 52);
    ctx.strokeRect(pad + fw - 20, h / 2 - 26, 20, 52);

    // Goal markers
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
      ctx.fillStyle = p.teamId === 'home' ? TEAMS.home.primaryHex : TEAMS.away.primaryHex;
      ctx.fill();
      if (p.isSelected) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }

    // Ball dot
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

  function updateHud(matchState, players, ball, input, marketState = null) {
    el.scoreHome.textContent = String(matchState.score.home);
    el.scoreAway.textContent = String(matchState.score.away);
    if (el.hudDiffBadge) el.hudDiffBadge.textContent = (matchState.difficultyId ?? 'pro').toUpperCase();
    if (el.hudBudget && marketState) el.hudBudget.textContent = `$${marketState.budget.toFixed(1)}M`;
    if (el.marketBudgetVal && marketState) el.marketBudgetVal.textContent = `$${marketState.budget.toFixed(1)}M`;
    el.matchHalf.textContent = matchState.phase === 'FULLTIME'
      ? 'FT'
      : (matchState.half === 1 ? '1ST' : '2ND');
    el.matchClock.textContent = matchState.phase === 'FULLTIME'
      ? '90:00'
      : formatMatchClock(matchState.clockSeconds);

    // Banner
    if (matchState.banner.visible) {
      el.eventBanner.classList.remove('hidden');
      el.eventBanner.classList.toggle('away-event', matchState.banner.away);
      el.eventKicker.textContent = matchState.banner.kicker;
      el.eventTitle.textContent = matchState.banner.title;
      el.eventSub.textContent = matchState.banner.sub;
    } else {
      el.eventBanner.classList.add('hidden');
    }

    // Active Player Card
    const active = players.find((p) => p.id === matchState.controlledId) ?? players[4];
    if (active) {
      el.activeJersey.textContent = `#${active.number}`;
      el.activeName.textContent = active.name;
      const inPoss = ball.ownerId === active.id;
      el.activeRole.textContent = `${active.role} • ${inPoss ? 'IN POSSESSION' : 'PRESSING / MARKING'}`;
      el.staminaFill.style.width = `${Math.round(active.stamina)}%`;
      el.powerFill.style.width = `${Math.round((input?.shotCharge ?? 0) * 100)}%`;

      const pressingNow = Boolean(input?.pressingHeld) || active.tackleTimer > 0;
      el.pressBadge.textContent = pressingNow ? 'PRESSING' : (inPoss ? 'PASS / SHOOT' : 'PRESS READY');
      el.pressBadge.classList.toggle('pressing', pressingNow);
    }

    // Modals
    el.titleOverlay.classList.toggle('hidden', matchState.phase !== 'TITLE');
    el.fulltimeOverlay.classList.toggle('hidden', matchState.phase !== 'FULLTIME');

    if (matchState.phase === 'FULLTIME') {
      const h = matchState.score.home;
      const a = matchState.score.away;
      el.ftHeadline.textContent = h > a ? 'SOLARIS FC VICTORY' : (a > h ? 'AURORA UTD VICTORY' : 'FULL TIME DRAW');
      el.ftScore.textContent = `${h} : ${a}`;
      const totPoss = matchState.stats.possessionTicks.home + matchState.stats.possessionTicks.away;
      const homePct = Math.round((matchState.stats.possessionTicks.home / totPoss) * 100);
      el.statPossHome.textContent = `${homePct}%`;
      el.statPossAway.textContent = `${100 - homePct}%`;
      el.statShotsHome.textContent = String(matchState.stats.shots.home);
      el.statShotsAway.textContent = String(matchState.stats.shots.away);
      el.statPassHome.textContent = String(matchState.stats.passes.home);
      el.statPassAway.textContent = String(matchState.stats.passes.away);
      el.statTackleHome.textContent = String(matchState.stats.interceptions.home);
      el.statTackleAway.textContent = String(matchState.stats.interceptions.away);
      const topScorer = matchState.stats.scorers[0]?.player ?? 'K. VARGAS #10';
      el.ftMotm.textContent = `MAN OF THE MATCH: ${topScorer}`;
      if (el.ftReward) {
        el.ftReward.textContent = matchState.lastRewardText || '+$3.5M VICTORY TRANSFER BONUS EARNED';
      }
    }

    if (marketState?.auction && el.aucName) {
      const a = marketState.auction;
      el.aucOvr.textContent = `${a.ovr} OVR`;
      el.aucRole.textContent = `${a.role} • #${a.number}`;
      el.aucTimer.textContent = a.status === 'LIVE' ? `${a.timeLeft.toFixed(1)}s` : a.status;
      el.aucName.textContent = a.name;
      el.aucTrait.textContent = a.trait;
      el.aucStats.textContent = `PACE ${a.pace} • SHOT ${a.shot} • PASS ${a.pass}`;
      el.aucBid.textContent = `$${a.currentBid.toFixed(1)}M`;
      el.aucBidder.textContent = a.highestBidder;
      if (el.marketLog && marketState.log.length > 0) {
        el.marketLog.textContent = marketState.log[0];
      }
    }

    renderTacticalRadar(players, ball);
  }

  function renderTransferList(marketState, onBuy) {
    if (!el.transferList) return;
    el.transferList.innerHTML = '';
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
      el.transferList.appendChild(row);
    }
  }

  return { updateHud, renderTransferList };
}
