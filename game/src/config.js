// Golden Boot FC — shared constants: pitch geometry, team kits, tuning.
// The whole pitch fits on one screen so both goals are always in view.

export const VIEW = { width: 1280, height: 600 };

// Pitch rectangle inside the canvas (the white boundary lines).
export const PITCH = { x0: 64, x1: 1216, y0: 40, y1: 560 };
export const CENTER = { x: (PITCH.x0 + PITCH.x1) / 2, y: (PITCH.y0 + PITCH.y1) / 2 };
export const PITCH_W = PITCH.x1 - PITCH.x0;
export const PITCH_H = PITCH.y1 - PITCH.y0;

// Goal mouth: half-width of the opening, depth of the net box behind the line.
export const GOAL = { half: 58, depth: 26, postR: 5, barZ: 42 };

export const MATCH_SECONDS = 90; // 90 real seconds play out a 90:00 match
export const STEP = 1 / 60;

export const PLAYER_R = 11;
export const BALL_R = 7;

export const SPEED = {
  walk: 168,
  sprint: 248,
  dribble: 178,
  slide: 345,
  keeper: 205,
  keeperDive: 430,
};

export const BALL = {
  friction: 0.62, // velocity kept per second (exponential decay base)
  passSpeed: 430,
  shotBase: 500,
  shotPower: 390,
  collectR: 14,
  collectMaxSpeed: 460,
  receiverMaxSpeed: 640,
};

export const TEAMS = {
  home: {
    id: 'home',
    name: 'GOLDEN BOOT',
    short: 'GBF',
    shirt: '#f5b81e',
    shirtDark: '#c98f0a',
    trim: '#1c1c22',
    shorts: '#1c1c22',
    keeper: '#e5484d',
    attackDir: 1, // attacks the right-hand goal
  },
  away: {
    id: 'away',
    name: 'RIVER CITY',
    short: 'RIV',
    shirt: '#17a2a8',
    shirtDark: '#0f7a80',
    trim: '#f4fbfb',
    shorts: '#f4fbfb',
    keeper: '#7c5cd6',
    attackDir: -1,
  },
};

// 5-a-side formation anchors, as fractions of pitch length from the team's own
// goal line and of half-height from the centre line. Roles: GK, two defenders,
// one midfielder, one forward.
export const FORMATION = [
  { role: 'GK', num: 1, fx: 0.035, fy: 0 },
  { role: 'DF', num: 4, fx: 0.21, fy: -0.46 },
  { role: 'DF', num: 5, fx: 0.21, fy: 0.46 },
  { role: 'MF', num: 8, fx: 0.4, fy: 0 },
  { role: 'FW', num: 9, fx: 0.6, fy: 0 },
];

// Opponent difficulty: speed factor, decision reaction seconds, shot aim error
// in pixels, and how hard the second man presses.
export const DIFFICULTY = {
  1: { label: 'Amateur', speed: 0.8, react: 0.38, shotErr: 30, press: 0.65, keeper: 0.78 },
  2: { label: 'Pro', speed: 0.94, react: 0.22, shotErr: 17, press: 0.9, keeper: 0.92 },
  3: { label: 'Legend', speed: 1.06, react: 0.12, shotErr: 9, press: 1.1, keeper: 1.05 },
};

export const PHASE = {
  MENU: 'menu',
  KICKOFF: 'kickoff',
  PLAY: 'play',
  GOAL: 'goal',
  RESTART: 'restart',
  FULLTIME: 'fulltime',
};

export function goalX(teamId) {
  // x of the goal line this team defends.
  return teamId === 'home' ? PITCH.x0 : PITCH.x1;
}

export function attackGoalX(teamId) {
  return teamId === 'home' ? PITCH.x1 : PITCH.x0;
}

export function otherTeam(teamId) {
  return teamId === 'home' ? 'away' : 'home';
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.hypot(dx, dy);
}

export function formatClock(clockSeconds) {
  const m = Math.min(90, Math.floor(clockSeconds));
  const s = Math.floor((clockSeconds - Math.floor(clockSeconds)) * 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}
