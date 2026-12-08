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
  goalCelebrationSeconds: 3.6,
  kickoffFreezeSeconds: 0.55,
  halftimeSeconds: 1.8,
};

export const NATIONS = [
  { id: 'eng', code: 'ENG', name: 'ENGLAND', colors: ['#ffffff', '#d92638', '#ffffff'] },
  { id: 'ger', code: 'GER', name: 'GERMANY', colors: ['#18181b', '#dc2626', '#facc15'] },
  { id: 'esp', code: 'ESP', name: 'SPAIN', colors: ['#dc2626', '#facc15', '#dc2626'] },
  { id: 'ita', code: 'ITA', name: 'ITALY', colors: ['#16a34a', '#ffffff', '#dc2626'] },
  { id: 'bra', code: 'BRA', name: 'BRAZIL', colors: ['#16a34a', '#facc15', '#1d4ed8'] },
  { id: 'jpn', code: 'JPN', name: 'JAPAN', colors: ['#ffffff', '#dc2626', '#ffffff'] },
  { id: 'idn', code: 'IDN', name: 'INDONESIA', colors: ['#dc2626', '#dc2626', '#ffffff'] },
  { id: 'fra', code: 'FRA', name: 'FRANCE', colors: ['#1d4ed8', '#ffffff', '#dc2626'] },
];

export const CLUB_BADGES = [
  { id: 'star', label: 'SOLAR STAR', glyph: '★' },
  { id: 'crown', label: 'ROYAL CROWN', glyph: '♛' },
  { id: 'bolt', label: 'STRIKER BOLT', glyph: '⚡' },
  { id: 'shield', label: 'IRON SHIELD', glyph: '❖' },
  { id: 'flame', label: 'PHOENIX FLAME', glyph: '▲' },
  { id: 'crest', label: 'EAGLE CREST', glyph: '✦' },
];

export const KIT_PRESETS = [
  { id: 'solar-gold', label: 'SOLAR GOLD', primaryHex: '#f5b324', secondaryHex: '#151c28', accentHex: '#ffe27a' },
  { id: 'crimson-fury', label: 'CRIMSON RED', primaryHex: '#e63946', secondaryHex: '#1d1424', accentHex: '#ffb3ba' },
  { id: 'royal-blue', label: 'ROYAL BLUE', primaryHex: '#2563eb', secondaryHex: '#0f172a', accentHex: '#93c5fd' },
  { id: 'emerald-pro', label: 'EMERALD GREEN', primaryHex: '#10b981', secondaryHex: '#0d221c', accentHex: '#a7f3d0' },
  { id: 'arctic-white', label: 'ARCTIC WHITE', primaryHex: '#f1f5f9', secondaryHex: '#1e293b', accentHex: '#38bdf8' },
  { id: 'violet-neon', label: 'ROYAL VIOLET', primaryHex: '#8b5cf6', secondaryHex: '#18102b', accentHex: '#ddd6fe' },
];

export const KIT_PATTERNS = [
  { id: 'sash', label: 'DIAGONAL SASH' },
  { id: 'stripes', label: 'PRO STRIPES' },
  { id: 'hoop', label: 'CHEST HOOP' },
];

export const LEAGUE_PRESETS = [
  {
    id: 'england',
    nationId: 'eng',
    name: 'ENGLISH SUPER DIVISION',
    clubs: [
      { id: 'albion', code: 'ALB', name: 'ALBION ROVERS', rating: 85, primaryHex: '#e63946', secondaryHex: '#1d2432', accentHex: '#ffffff', gkHex: '#10b981' },
      { id: 'thames', code: 'THM', name: 'THAMES ATHLETIC', rating: 87, primaryHex: '#2563eb', secondaryHex: '#0f1c38', accentHex: '#93c5fd', gkHex: '#f59e0b' },
      { id: 'crown', code: 'CRW', name: 'CROWN CITY', rating: 89, primaryHex: '#38bdf8', secondaryHex: '#0c233a', accentHex: '#e0f2fe', gkHex: '#f43f5e' },
      { id: 'northgate', code: 'NGT', name: 'NORTHGATE FC', rating: 86, primaryHex: '#f8fafc', secondaryHex: '#111827', accentHex: '#94a3b8', gkHex: '#22c55e' },
    ],
  },
  {
    id: 'germany',
    nationId: 'ger',
    name: 'GERMAN IRON LEAGUE',
    clubs: [
      { id: 'rhein', code: 'RHL', name: 'RHEINLAND SV', rating: 86, primaryHex: '#dc2626', secondaryHex: '#18181b', accentHex: '#fca5a5', gkHex: '#38bdf8' },
      { id: 'bavaria', code: 'BAV', name: 'BAVARIA EISEN', rating: 90, primaryHex: '#b91c1c', secondaryHex: '#f8fafc', accentHex: '#fecaca', gkHex: '#14b8a6' },
      { id: 'nordstern', code: 'NST', name: 'NORDSTERN FC', rating: 87, primaryHex: '#facc15', secondaryHex: '#111827', accentHex: '#fef08a', gkHex: '#6366f1' },
      { id: 'stahlwerk', code: 'STW', name: 'STAHLWERK 09', rating: 85, primaryHex: '#22c55e', secondaryHex: '#14261c', accentHex: '#bbf7d0', gkHex: '#f97316' },
    ],
  },
  {
    id: 'spain',
    nationId: 'esp',
    name: 'SPANISH ROYAL LIGA',
    clubs: [
      { id: 'atlantis', code: 'ATL', name: 'ATLANTIS REAL', rating: 90, primaryHex: '#f8fafc', secondaryHex: '#1e3a8a', accentHex: '#fde047', gkHex: '#10b981' },
      { id: 'catalon', code: 'CAT', name: 'COSTA BLAU', rating: 89, primaryHex: '#1d4ed8', secondaryHex: '#991b1b', accentHex: '#fbbf24', gkHex: '#22d3ee' },
      { id: 'valenciano', code: 'VAL', name: 'VALENCIANO SC', rating: 86, primaryHex: '#fb923c', secondaryHex: '#1c1917', accentHex: '#fed7aa', gkHex: '#60a5fa' },
      { id: 'sierra', code: 'SIE', name: 'SIERRA NORTE', rating: 85, primaryHex: '#ef4444', secondaryHex: '#f8fafc', accentHex: '#fecaca', gkHex: '#14b8a6' },
    ],
  },
  {
    id: 'italy',
    nationId: 'ita',
    name: 'ITALIAN CALCIO ELITE',
    clubs: [
      { id: 'azzurra', code: 'AZZ', name: 'AZZURRA MILANO', rating: 88, primaryHex: '#0284c7', secondaryHex: '#0f172a', accentHex: '#7dd3fc', gkHex: '#f59e0b' },
      { id: 'aurelia', code: 'AUR', name: 'ROMA AURELIA', rating: 87, primaryHex: '#9f1239', secondaryHex: '#27121b', accentHex: '#fbbf24', gkHex: '#2dd4bf' },
      { id: 'torino', code: 'TOR', name: 'TORINO STELLA', rating: 89, primaryHex: '#e2e8f0', secondaryHex: '#0f172a', accentHex: '#facc15', gkHex: '#fb7185' },
      { id: 'napoli', code: 'NAP', name: 'NAPOLI ONDA', rating: 87, primaryHex: '#38bdf8', secondaryHex: '#1e3a5f', accentHex: '#ffffff', gkHex: '#f97316' },
    ],
  },
  {
    id: 'indonesia',
    nationId: 'idn',
    name: 'NUSANTARA PRO LEAGUE',
    clubs: [
      { id: 'garuda', code: 'GRD', name: 'GARUDA NUSANTARA', rating: 86, primaryHex: '#dc2626', secondaryHex: '#ffffff', accentHex: '#fde047', gkHex: '#0ea5e9' },
      { id: 'persada', code: 'PRS', name: 'SURYA PERSADA', rating: 85, primaryHex: '#f97316', secondaryHex: '#1c1917', accentHex: '#fed7aa', gkHex: '#22c55e' },
      { id: 'samudra', code: 'SMD', name: 'SAMUDRA BLUE', rating: 87, primaryHex: '#2563eb', secondaryHex: '#0f172a', accentHex: '#93c5fd', gkHex: '#eab308' },
      { id: 'merdeka', code: 'MRD', name: 'MERDEKA UNITED', rating: 84, primaryHex: '#16a34a', secondaryHex: '#11261a', accentHex: '#bbf7d0', gkHex: '#f43f5e' },
    ],
  },
];

export const CUP_PRESETS = [
  {
    id: 'champions',
    name: 'CONTINENTAL CHAMPIONS CUP',
    rounds: [
      { roundName: 'QUARTERFINAL', club: { id: 'rhein', code: 'RHL', name: 'RHEINLAND SV', rating: 86, primaryHex: '#dc2626', secondaryHex: '#18181b', accentHex: '#fca5a5', gkHex: '#38bdf8' }, reward: 3.5 },
      { roundName: 'SEMIFINAL', club: { id: 'azzurra', code: 'AZZ', name: 'AZZURRA MILANO', rating: 88, primaryHex: '#0284c7', secondaryHex: '#0f172a', accentHex: '#7dd3fc', gkHex: '#f59e0b' }, reward: 5.5 },
      { roundName: 'GRAND FINAL', club: { id: 'atlantis', code: 'ATL', name: 'ATLANTIS REAL', rating: 90, primaryHex: '#f8fafc', secondaryHex: '#1e3a8a', accentHex: '#fde047', gkHex: '#10b981' }, reward: 10.0 },
    ],
  },
  {
    id: 'national-cup',
    name: 'NATIONAL CHALLENGE CUP',
    rounds: [
      { roundName: 'QUARTERFINAL', club: { id: 'aurora', code: 'AUR', name: 'AURORA UTD', rating: 84, primaryHex: '#29d3f2', secondaryHex: '#0d223d', accentHex: '#9af3ff', gkHex: '#e65540' }, reward: 2.5 },
      { roundName: 'SEMIFINAL', club: { id: 'valkyrie', code: 'VLK', name: 'VALKYRIE SC', rating: 86, primaryHex: '#ff4d6d', secondaryHex: '#241023', accentHex: '#ffb3c1', gkHex: '#2ec4b6' }, reward: 4.0 },
      { roundName: 'CUP FINAL', club: { id: 'apex', code: 'APX', name: 'APEX ATHLETIC', rating: 89, primaryHex: '#9b6dff', secondaryHex: '#191230', accentHex: '#dfd1ff', gkHex: '#fb7185' }, reward: 7.5 },
    ],
  },
  {
    id: 'nations-cup',
    name: 'WORLD NATIONS CUP',
    rounds: [
      { roundName: 'QUARTERFINAL', club: { id: 'jpn-xi', code: 'JPN', name: 'JAPAN XI', rating: 86, primaryHex: '#1d4ed8', secondaryHex: '#0f172a', accentHex: '#f8fafc', gkHex: '#facc15' }, reward: 4.0 },
      { roundName: 'SEMIFINAL', club: { id: 'ger-xi', code: 'GER', name: 'GERMANY XI', rating: 89, primaryHex: '#f8fafc', secondaryHex: '#18181b', accentHex: '#dc2626', gkHex: '#22c55e' }, reward: 6.0 },
      { roundName: 'WORLD FINAL', club: { id: 'bra-xi', code: 'BRA', name: 'BRAZIL XI', rating: 91, primaryHex: '#facc15', secondaryHex: '#16a34a', accentHex: '#1d4ed8', gkHex: '#f43f5e' }, reward: 12.0 },
    ],
  },
];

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
      { id: 'h-gk', number: 1, name: 'R. SOLANO', role: 'GK', ovr: 82, pace: 78, shot: 68, pass: 80, morale: 86, stamina: 100, celebrationId: 'calm', anchor: [-33.2, 0], skin: '#d89b72', hair: '#1d1a18' },
      { id: 'h-df', number: 4, name: 'D. MENDES', role: 'DEF', ovr: 81, pace: 82, shot: 74, pass: 80, morale: 84, stamina: 96, celebrationId: 'fist_pump', anchor: [-18.5, -8.5], skin: '#8d5534', hair: '#141313' },
      { id: 'h-df2', number: 5, name: 'T. OKAFOR', role: 'DEF', ovr: 82, pace: 84, shot: 72, pass: 79, morale: 88, stamina: 98, celebrationId: 'arms_raised', anchor: [-18.5, 8.5], skin: '#6b3e26', hair: '#121212' },
      { id: 'h-mf', number: 8, name: 'L. FERREIRA', role: 'MID', ovr: 85, pace: 85, shot: 82, pass: 88, morale: 91, stamina: 94, celebrationId: 'point_sky', anchor: [-5.5, 0], skin: '#e8b896', hair: '#3b281c' },
      { id: 'h-fw', number: 10, name: 'K. VARGAS', role: 'ST', ovr: 87, pace: 89, shot: 89, pass: 84, morale: 94, stamina: 97, celebrationId: 'signature', anchor: [11.5, -5.0], skin: '#c88b62', hair: '#1c1816' },
      { id: 'h-fw2', number: 11, name: 'S. NAKAMURA', role: 'RW', ovr: 84, pace: 90, shot: 83, pass: 85, morale: 89, stamina: 95, celebrationId: 'knee_slide', anchor: [11.5, 6.2], skin: '#ecc4a4', hair: '#161820' },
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
      { id: 'a-gk', number: 1, name: 'E. LINDQVIST', role: 'GK', ovr: 83, pace: 78, shot: 68, pass: 79, morale: 85, stamina: 100, celebrationId: 'calm', anchor: [33.2, 0], skin: '#f0c8ab', hair: '#c9a66b' },
      { id: 'a-df', number: 3, name: 'M. KOVACS', role: 'DEF', ovr: 82, pace: 81, shot: 73, pass: 79, morale: 84, stamina: 98, celebrationId: 'fist_pump', anchor: [18.5, -8.5], skin: '#e2b290', hair: '#3a2c22' },
      { id: 'a-df2', number: 6, name: 'A. DIALLO', role: 'DEF', ovr: 83, pace: 84, shot: 74, pass: 78, morale: 85, stamina: 98, celebrationId: 'arms_raised', anchor: [18.5, 8.5], skin: '#663a24', hair: '#111111' },
      { id: 'a-mf', number: 7, name: 'N. MORETTI', role: 'MID', ovr: 86, pace: 85, shot: 83, pass: 87, morale: 88, stamina: 97, celebrationId: 'calm', anchor: [5.5, 0], skin: '#dfb08e', hair: '#231b16' },
      { id: 'a-fw', number: 9, name: 'J. ALVAREZ', role: 'ST', ovr: 86, pace: 87, shot: 88, pass: 82, morale: 89, stamina: 96, celebrationId: 'sliding_knees', anchor: [-11.5, -5.2], skin: '#c98d64', hair: '#181514' },
      { id: 'a-fw2', number: 14, name: 'H. TANAKA', role: 'LW', ovr: 84, pace: 88, shot: 82, pass: 84, morale: 86, stamina: 96, celebrationId: 'running', anchor: [-11.5, 6.0], skin: '#ebbfa0', hair: '#141720' },
    ],
  },
};

export const INITIAL_BENCH = [
  { id: 'b-1', number: 18, name: 'J. RIBEIRO', role: 'ST', ovr: 83, pace: 91, shot: 84, pass: 79, morale: 82, stamina: 100, celebrationId: 'knee_slide', skin: '#c4865e', hair: '#1a1715' },
  { id: 'b-2', number: 16, name: 'M. SORENSEN', role: 'MID', ovr: 82, pace: 83, shot: 80, pass: 86, morale: 85, stamina: 100, celebrationId: 'point_sky', skin: '#ecc2a3', hair: '#8d6c3f' },
  { id: 'b-3', number: 15, name: 'K. BOATENG', role: 'DEF', ovr: 81, pace: 86, shot: 70, pass: 78, morale: 83, stamina: 100, celebrationId: 'fist_pump', skin: '#6b3e26', hair: '#121212' },
];

export const TRANSFER_CATALOG = [
  { id: 'tr-1', slotId: 'h-fw', number: 99, name: 'M. VOLKOV', role: 'ST', ovr: 92, pace: 94, shot: 95, pass: 86, morale: 95, stamina: 100, celebrationId: 'signature', price: 6.5, trait: 'Rocket Rising Shot', skin: '#f0c4a2', hair: '#b88c4a' },
  { id: 'tr-2', slotId: 'h-fw2', number: 21, name: 'A. KANEKO', role: 'RW', ovr: 90, pace: 96, shot: 88, pass: 89, morale: 93, stamina: 100, celebrationId: 'running', price: 5.5, trait: 'Blistering Pace', skin: '#ecc6a8', hair: '#141722' },
  { id: 'tr-3', slotId: 'h-mf', number: 19, name: 'C. BENITEZ', role: 'MID', ovr: 91, pace: 88, shot: 87, pass: 96, morale: 94, stamina: 100, celebrationId: 'calm', price: 6.0, trait: 'Laser Through-Ball', skin: '#c68a60', hair: '#1e1916' },
  { id: 'tr-4', slotId: 'h-df', number: 2, name: 'V. DRAGOS', role: 'DEF', ovr: 89, pace: 87, shot: 78, pass: 85, morale: 92, stamina: 100, celebrationId: 'fist_pump', price: 4.5, trait: 'Iron Press Wall', skin: '#e2b594', hair: '#2a221c' },
  { id: 'tr-5', slotId: 'h-gk', number: 13, name: 'T. LARSEN', role: 'GK', ovr: 91, pace: 84, shot: 74, pass: 88, morale: 94, stamina: 100, celebrationId: 'arms_raised', price: 5.0, trait: 'Cat Reflex Sweeper', skin: '#f2ccb0', hair: '#d2b474' },
];

export const AUCTION_LOTS = [
  { id: 'auc-1', slotId: 'h-fw', number: 77, name: 'R. VALENCIA', role: 'ST', ovr: 95, pace: 97, shot: 98, pass: 91, morale: 98, stamina: 100, celebrationId: 'signature', startBid: 7.5, rivalCap: 10.5, trait: 'Golden Icon Finisher', skin: '#c88c62', hair: '#161412' },
  { id: 'auc-2', slotId: 'h-mf', number: 23, name: 'D. ZIDOROV', role: 'MID', ovr: 94, pace: 92, shot: 93, pass: 98, morale: 97, stamina: 100, celebrationId: 'point_sky', startBid: 7.0, rivalCap: 9.8, trait: 'Tactical Maestro', skin: '#e8bea0', hair: '#2e241d' },
  { id: 'auc-3', slotId: 'h-fw2', number: 17, name: 'Z. OKORO', role: 'RW', ovr: 93, pace: 98, shot: 92, pass: 90, morale: 96, stamina: 100, celebrationId: 'sliding_knees', startBid: 6.5, rivalCap: 9.2, trait: 'Supersonic Winger', skin: '#6b3e26', hair: '#111111' },
];
