// Lightweight match event bus. The match engine emits gameplay events; presentation systems
// (crowd, audio, stadium screens) subscribe without the engine knowing about them.
//
// Event types emitted by match.js: prematch, kickoff, goal, match_winner, shot, near_miss,
// save, spectacular_save, foul, halftime, fulltime.
// Event types supported by listeners but NOT yet produced by gameplay (no rule systems exist
// for them): penalty, red_card. They can be emitted via bus.emit() once such rules are added.

export const MATCH_EVENT_TYPES = [
  'prematch',
  'kickoff',
  'goal',
  'match_winner',
  'shot',
  'near_miss',
  'save',
  'spectacular_save',
  'foul',
  'penalty',
  'red_card',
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
