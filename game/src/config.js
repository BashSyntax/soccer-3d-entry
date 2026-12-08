export const PITCH = {
  length: 72,
  width: 46,
  halfLength: 36,
  halfWidth: 23,
  goalWidth: 11.4,
  goalHeight: 3.8,
  goalDepth: 2.8,
  penaltyLength: 12.5,
  penaltyWidth: 24,
  sixYardLength: 4.5,
  sixYardWidth: 13.5,
  centerCircleRadius: 6.8,
};

export const PHYSICS = {
  fixedDt: 1 / 60,
  gravity: 22.0,
  ballRadius: 0.42,
  ballGroundDrag: 0.985,
  ballAirDrag: 0.996,
  ballBounce: 0.64,
  playerRadius: 0.72,
  baseSpeed: 10.8,
  sprintSpeed: 15.6,
  dribbleSpeedFactor: 0.93,
  staminaDrainSprint: 22,
  staminaDrainPress: 16,
  staminaRecoverWalk: 16,
  staminaRecoverIdle: 24,
  passMinSpeed: 19,
  passMaxSpeed: 31,
  shotMinSpeed: 24,
  shotMaxSpeed: 40,
  shotMinLift: 3.0,
  shotMaxLift: 8.4,
};

export const DIFFICULTIES = {
  rookie: {
    id: 'rookie',
    label: 'EASY',
    desc: 'Relaxed pressing & easier scoring',
    aiSpeedFactor: 0.78,
    aiPressRate: 0.52,
    gkSpeedFactor: 0.60,
    gkSaveRadius: 1.15,
    gkReactionDelay: 0.25,
    stealReach: 0.96,
    shotAssist: 0.86,
  },
  pro: {
    id: 'pro',
    label: 'PRO',
    desc: 'Balanced tactical match & fair keeper',
    aiSpeedFactor: 0.94,
    aiPressRate: 0.80,
    gkSpeedFactor: 0.78,
    gkSaveRadius: 1.38,
    gkReactionDelay: 0.14,
    stealReach: 1.12,
    shotAssist: 0.65,
  },
  legend: {
    id: 'legend',
    label: 'LEGEND',
    desc: 'Relentless press & elite keeper',
    aiSpeedFactor: 1.05,
    aiPressRate: 1.0,
    gkSpeedFactor: 0.92,
    gkSaveRadius: 1.56,
    gkReactionDelay: 0.06,
    stealReach: 1.24,
    shotAssist: 0.45,
  },
};

export const FORMATIONS = {
  balanced: {
    id: 'balanced',
    label: '1-2-1 BALANCED',
    homeOffsets: [[-33.2, 0], [-18.5, -8.5], [-18.5, 8.5], [-5.0, 0], [12.0, -5.2], [12.0, 6.2]],
  },
  attacking: {
    id: 'attacking',
    label: '1-1-3 ATTACK',
    homeOffsets: [[-33.2, 0], [-16.0, 0], [-4.0, -10.0], [-4.0, 10.0], [14.5, -6.0], [14.5, 6.0]],
  },
  counter: {
    id: 'counter',
    label: '2-1-2 COUNTER',
    homeOffsets: [[-33.2, 0], [-22.0, -7.5], [-22.0, 7.5], [-10.0, 0], [10.0, -7.5], [10.0, 7.5]],
  },
};

export const TACTIC_OPTIONS = {
  pressing: [
    { id: 'low', label: 'LOW BLOCK', pressRangeMult: 0.65, staminaMult: 0.72 },
    { id: 'balanced', label: 'BALANCED', pressRangeMult: 1.0, staminaMult: 1.0 },
    { id: 'high', label: 'HIGH PRESS', pressRangeMult: 1.45, staminaMult: 1.32 },
  ],
  passing: [
    { id: 'short', label: 'SHORT PASS', passSpeedMult: 0.92, runShift: 0.75 },
    { id: 'mixed', label: 'MIXED', passSpeedMult: 1.0, runShift: 1.0 },
    { id: 'direct', label: 'DIRECT', passSpeedMult: 1.12, runShift: 1.32 },
  ],
  mentality: [
    { id: 'defensive', label: 'DEFENSIVE', pushOffset: -5.5 },
    { id: 'balanced', label: 'BALANCED', pushOffset: 0 },
    { id: 'attacking', label: 'ALL-OUT ATTACK', pushOffset: 6.5 },
  ],
};

export const MATCH = {
  halfDurationSeconds: 90,
  displayHalfMinutes: 45,
  goalCelebrationSeconds: 2.8,
  kickoffFreezeSeconds: 0.55,
  halftimeSeconds: 1.8,
};

export const OPPONENT_CLUBS = [
  { id: 'aurora', code: 'AUR', name: 'AURORA UTD', rating: 84, primaryHex: '#29d3f2', secondaryHex: '#0d223d', accentHex: '#9af3ff', gkHex: '#e65540' },
  { id: 'valkyrie', code: 'VLK', name: 'VALKYRIE SC', rating: 86, primaryHex: '#ff4d6d', secondaryHex: '#241023', accentHex: '#ffb3c1', gkHex: '#2ec4b6' },
  { id: 'titan', code: 'TTN', name: 'TITAN FC', rating: 88, primaryHex: '#2ee58d', secondaryHex: '#10241b', accentHex: '#b7ffd8', gkHex: '#f59e0b' },
  { id: 'apex', code: 'APX', name: 'APEX ATHLETIC', rating: 90, primaryHex: '#9b6dff', secondaryHex: '#191230', accentHex: '#dfd1ff', gkHex: '#fb7185' },
];

export const TEAMS = {
  home: {
    id: 'home',
    code: 'SOL',
    name: 'SOLARIS FC',
    primaryHex: '#f5b324',
    secondaryHex: '#151c28',
    accentHex: '#ffe27a',
    gkHex: '#25b864',
    attackDir: 1,
    roster: [
      { id: 'h-gk', number: 1, name: 'R. SOLANO', role: 'GK', ovr: 82, pace: 78, shot: 68, pass: 80, morale: 86, stamina: 100, anchor: [-33.2, 0], skin: '#d89b72', hair: '#1d1a18' },
      { id: 'h-df', number: 4, name: 'D. MENDES', role: 'DEF', ovr: 81, pace: 82, shot: 74, pass: 80, morale: 84, stamina: 96, anchor: [-18.5, -8.5], skin: '#8d5534', hair: '#141313' },
      { id: 'h-df2', number: 5, name: 'T. OKAFOR', role: 'DEF', ovr: 82, pace: 84, shot: 72, pass: 79, morale: 88, stamina: 98, anchor: [-18.5, 8.5], skin: '#6b3e26', hair: '#121212' },
      { id: 'h-mf', number: 8, name: 'L. FERREIRA', role: 'MID', ovr: 85, pace: 85, shot: 82, pass: 88, morale: 91, stamina: 94, anchor: [-5.5, 0], skin: '#e8b896', hair: '#3b281c' },
      { id: 'h-fw', number: 10, name: 'K. VARGAS', role: 'ST', ovr: 87, pace: 89, shot: 89, pass: 84, morale: 94, stamina: 97, anchor: [11.5, -5.0], skin: '#c88b62', hair: '#1c1816' },
      { id: 'h-fw2', number: 11, name: 'S. NAKAMURA', role: 'RW', ovr: 84, pace: 90, shot: 83, pass: 85, morale: 89, stamina: 95, anchor: [11.5, 6.2], skin: '#ecc4a4', hair: '#161820' },
    ],
  },
  away: {
    id: 'away',
    code: 'AUR',
    name: 'AURORA UTD',
    primaryHex: '#29d3f2',
    secondaryHex: '#0d223d',
    accentHex: '#9af3ff',
    gkHex: '#e65540',
    attackDir: -1,
    roster: [
      { id: 'a-gk', number: 1, name: 'E. LINDQVIST', role: 'GK', ovr: 83, pace: 78, shot: 68, pass: 79, morale: 85, stamina: 100, anchor: [33.2, 0], skin: '#f0c8ab', hair: '#c9a66b' },
      { id: 'a-df', number: 3, name: 'M. KOVACS', role: 'DEF', ovr: 82, pace: 81, shot: 73, pass: 79, morale: 84, stamina: 98, anchor: [18.5, -8.5], skin: '#e2b290', hair: '#3a2c22' },
      { id: 'a-df2', number: 6, name: 'A. DIALLO', role: 'DEF', ovr: 83, pace: 84, shot: 74, pass: 78, morale: 85, stamina: 98, anchor: [18.5, 8.5], skin: '#663a24', hair: '#111111' },
      { id: 'a-mf', number: 7, name: 'N. MORETTI', role: 'MID', ovr: 86, pace: 85, shot: 83, pass: 87, morale: 88, stamina: 97, anchor: [5.5, 0], skin: '#dfb08e', hair: '#231b16' },
      { id: 'a-fw', number: 9, name: 'J. ALVAREZ', role: 'ST', ovr: 86, pace: 87, shot: 88, pass: 82, morale: 89, stamina: 96, anchor: [-11.5, -5.2], skin: '#c98d64', hair: '#181514' },
      { id: 'a-fw2', number: 14, name: 'H. TANAKA', role: 'LW', ovr: 84, pace: 88, shot: 82, pass: 84, morale: 86, stamina: 96, anchor: [-11.5, 6.0], skin: '#ebbfa0', hair: '#141720' },
    ],
  },
};

export const INITIAL_BENCH = [
  { id: 'b-1', number: 18, name: 'J. RIBEIRO', role: 'ST', ovr: 83, pace: 91, shot: 84, pass: 79, morale: 82, stamina: 100, skin: '#c4865e', hair: '#1a1715' },
  { id: 'b-2', number: 16, name: 'M. SORENSEN', role: 'MID', ovr: 82, pace: 83, shot: 80, pass: 86, morale: 85, stamina: 100, skin: '#ecc2a3', hair: '#8d6c3f' },
  { id: 'b-3', number: 15, name: 'K. BOATENG', role: 'DEF', ovr: 81, pace: 86, shot: 70, pass: 78, morale: 83, stamina: 100, skin: '#6b3e26', hair: '#121212' },
];

export const TRANSFER_CATALOG = [
  { id: 'tr-1', slotId: 'h-fw', number: 99, name: 'M. VOLKOV', role: 'ST', ovr: 92, pace: 94, shot: 95, pass: 86, morale: 95, stamina: 100, price: 6.5, trait: 'Rocket Rising Shot', skin: '#f0c4a2', hair: '#b88c4a' },
  { id: 'tr-2', slotId: 'h-fw2', number: 21, name: 'A. KANEKO', role: 'RW', ovr: 90, pace: 96, shot: 88, pass: 89, morale: 93, stamina: 100, price: 5.5, trait: 'Blistering Pace', skin: '#ecc6a8', hair: '#141722' },
  { id: 'tr-3', slotId: 'h-mf', number: 19, name: 'C. BENITEZ', role: 'MID', ovr: 91, pace: 88, shot: 87, pass: 96, morale: 94, stamina: 100, price: 6.0, trait: 'Laser Through-Ball', skin: '#c68a60', hair: '#1e1916' },
  { id: 'tr-4', slotId: 'h-df', number: 2, name: 'V. DRAGOS', role: 'DEF', ovr: 89, pace: 87, shot: 78, pass: 85, morale: 92, stamina: 100, price: 4.5, trait: 'Iron Press Wall', skin: '#e2b594', hair: '#2a221c' },
  { id: 'tr-5', slotId: 'h-gk', number: 13, name: 'T. LARSEN', role: 'GK', ovr: 91, pace: 84, shot: 74, pass: 88, morale: 94, stamina: 100, price: 5.0, trait: 'Cat Reflex Sweeper', skin: '#f2ccb0', hair: '#d2b474' },
];

export const AUCTION_LOTS = [
  { id: 'auc-1', slotId: 'h-fw', number: 77, name: 'R. VALENCIA', role: 'ST', ovr: 95, pace: 97, shot: 98, pass: 91, morale: 98, stamina: 100, startBid: 7.5, rivalCap: 10.5, trait: 'Golden Icon Finisher', skin: '#c88c62', hair: '#161412' },
  { id: 'auc-2', slotId: 'h-mf', number: 23, name: 'D. ZIDOROV', role: 'MID', ovr: 94, pace: 92, shot: 93, pass: 98, morale: 97, stamina: 100, startBid: 7.0, rivalCap: 9.8, trait: 'Tactical Maestro', skin: '#e8bea0', hair: '#2e241d' },
  { id: 'auc-3', slotId: 'h-fw2', number: 17, name: 'Z. OKORO', role: 'RW', ovr: 93, pace: 98, shot: 92, pass: 90, morale: 96, stamina: 100, startBid: 6.5, rivalCap: 9.2, trait: 'Supersonic Winger', skin: '#6b3e26', hair: '#111111' },
];
