import { AUCTION_LOTS, TRANSFER_CATALOG } from './config.js';
import { createSeededRng } from './random.js';

const RIVAL_CLUBS = ['AURORA UTD', 'VALKYRIE SC', 'TITAN FC', 'APEX ATHLETIC'];

export function createTransferMarket(onPlayerSigned) {
  const rng = createSeededRng(20261209);

  const state = {
    budget: 12.0,
    signedIds: new Set(),
    transfers: TRANSFER_CATALOG.map((item) => ({ ...item, owned: false })),
    auctionIndex: 0,
    auction: null,
    log: ['Club transfer budget ready: $12.0M. Win matches & score goals to earn more!'],
  };

  function initAuctionLot(index) {
    const lot = AUCTION_LOTS[index % AUCTION_LOTS.length];
    state.auctionIndex = index % AUCTION_LOTS.length;
    state.auction = {
      ...lot,
      currentBid: lot.startBid,
      highestBidder: 'OPEN LOT',
      timeLeft: 20,
      status: state.signedIds.has(lot.id) ? 'OWNED' : 'LIVE',
      nextRivalDelay: 3.2,
    };
  }

  initAuctionLot(0);

  function addLog(message) {
    state.log.unshift(message);
    if (state.log.length > 5) state.log.pop();
  }

  function earnReward(amount, reason) {
    state.budget = Math.round((state.budget + amount) * 10) / 10;
    addLog(`+$${amount.toFixed(1)}M — ${reason}`);
  }

  function buyTransferPlayer(transferId) {
    const item = state.transfers.find((t) => t.id === transferId);
    if (!item || item.owned) return { ok: false, reason: 'Already in squad' };
    if (state.budget < item.price) {
      addLog(`Insufficient funds for ${item.name} (need $${item.price.toFixed(1)}M)`);
      return { ok: false, reason: 'Not enough budget' };
    }

    state.budget = Math.round((state.budget - item.price) * 10) / 10;
    item.owned = true;
    state.signedIds.add(item.id);
    onPlayerSigned?.(item);
    addLog(`SIGNED ${item.name} (#${item.number} ${item.role}, ${item.ovr} OVR) for $${item.price.toFixed(1)}M!`);
    return { ok: true, player: item };
  }

  function placeAuctionBid(increment = 0.5) {
    const auc = state.auction;
    if (!auc || auc.status !== 'LIVE') return { ok: false, reason: 'Auction closed' };

    const nextBid = Math.round((auc.highestBidder === 'OPEN LOT' ? auc.currentBid : auc.currentBid + increment) * 10) / 10;
    if (state.budget < nextBid) {
      addLog(`Budget too low to bid $${nextBid.toFixed(1)}M on ${auc.name}`);
      return { ok: false, reason: 'Insufficient budget' };
    }

    auc.currentBid = nextBid;
    auc.highestBidder = 'SOLARIS FC';
    auc.timeLeft = Math.max(auc.timeLeft, 7.0);
    auc.nextRivalDelay = rng.range(1.8, 3.6);
    addLog(`You bid $${nextBid.toFixed(1)}M for ${auc.name} (${auc.ovr} OVR)!`);
    return { ok: true };
  }

  function nextAuctionLot() {
    initAuctionLot(state.auctionIndex + 1);
  }

  function stepAuction(dt, modalOpen) {
    const auc = state.auction;
    if (!modalOpen || !auc || auc.status !== 'LIVE') return;

    auc.timeLeft = Math.max(0, auc.timeLeft - dt);
    auc.nextRivalDelay -= dt;

    // Rival clubs counter-bid realistically up to their hidden valuation cap
    if (auc.nextRivalDelay <= 0 && auc.timeLeft > 1.2 && auc.highestBidder === 'SOLARIS FC') {
      if (auc.currentBid + 0.5 <= auc.rivalCap && rng.next() < 0.65) {
        const rival = RIVAL_CLUBS[rng.int(0, RIVAL_CLUBS.length - 1)];
        auc.currentBid = Math.round((auc.currentBid + 0.5) * 10) / 10;
        auc.highestBidder = rival;
        auc.timeLeft = Math.max(auc.timeLeft, 6.5);
        addLog(`${rival} counter-bids $${auc.currentBid.toFixed(1)}M for ${auc.name}!`);
      }
      auc.nextRivalDelay = rng.range(2.6, 4.5);
    }

    // Hammer falls
    if (auc.timeLeft <= 0) {
      if (auc.highestBidder === 'SOLARIS FC' && state.budget >= auc.currentBid) {
        state.budget = Math.round((state.budget - auc.currentBid) * 10) / 10;
        auc.status = 'WON';
        state.signedIds.add(auc.id);
        onPlayerSigned?.(auc);
        addLog(`SOLD! ${auc.name} (${auc.ovr} OVR) joins SOLARIS FC for $${auc.currentBid.toFixed(1)}M!`);
      } else if (auc.highestBidder === 'OPEN LOT') {
        auc.status = 'EXPIRED';
        addLog(`Lot unsold: ${auc.name} returned to pool.`);
      } else {
        auc.status = 'LOST';
        addLog(`${auc.highestBidder} won ${auc.name} for $${auc.currentBid.toFixed(1)}M.`);
      }
    }
  }

  return {
    state,
    earnReward,
    buyTransferPlayer,
    placeAuctionBid,
    nextAuctionLot,
    stepAuction,
  };
}
