// Lightweight match event bus. The match engine emits gameplay events; presentation systems
// (crowd, audio, stadium screens) subscribe without the engine knowing about them.
//
// Match engine and referee events share this bus so presentation systems can react
// without owning or changing the rules simulation.

export const MATCH_EVENT_TYPES = [
  'prematch',
  'kickoff',
  'goal',
  'goal_disallowed',
  'match_winner',
  'shot',
  'near_miss',
  'save',
  'spectacular_save',
  'foul',
  'free_kick',
  'advantage',
  'advantage_ended',
  'yellow_card',
  'penalty',
  'penalty_overturned',
  'red_card',
  'red_card_overturned',
  'referee_warning',
  'referee_personality',
  'var_review_start',
  'var_review_end',
  'offside',
  'halftime',
  'fulltime',
];

export function createMatchEventBus(logSize = 64) {
  const listeners = new Map();
  const anyListeners = new Set();
  const log = [];
  let seq = 0;

  function on(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
    return () => listeners.get(type)?.delete(fn);
  }

  function onAny(fn) {
    anyListeners.add(fn);
    return () => anyListeners.delete(fn);
  }

  function emit(type, payload = {}) {
    seq += 1;
    const evt = { type, seq, ...payload };
    log.push(evt);
    if (log.length > logSize) log.shift();
    const set = listeners.get(type);
    if (set) {
      for (const fn of set) {
        try {
          fn(evt);
        } catch (err) {
          console.error(`[matchEvents] listener for "${type}" failed`, err);
        }
      }
    }
    for (const fn of anyListeners) {
      try {
        fn(evt);
      } catch (err) {
        console.error('[matchEvents] any-listener failed', err);
      }
    }
    return evt;
  }

  return {
    on,
    onAny,
    emit,
    getLog: () => log,
    clearLog: () => {
      log.length = 0;
    },
  };
}
