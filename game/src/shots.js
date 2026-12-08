// Deterministic screenshot scenes behind ?shot=cover|shot|goal|fulltime.
// Each scene composes a real match moment with the seeded RNG, then freezes
// play so the frame renders identically on every run.

import { CENTER, PHASE, PITCH } from './config.js';
import { spawnConfetti } from './world.js';

function place(state, team, num, x, y, faceX, faceY) {
  const p = state.players.find((q) => q.team === team && q.num === num);
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
  p.faceX = faceX;
  p.faceY = faceY;
  p.slideT = 0;
  p.diveT = 0;
  p.stamina = 0.72;
  return p;
}

function basePositions(state) {
  place(state, 'home', 1, 96, 300, 1, 0);
  place(state, 'home', 4, 520, 196, 1, 0.2);
  place(state, 'home', 5, 520, 404, 1, -0.2);
  place(state, 'home', 8, 720, 330, 1, -0.1);
  place(state, 'home', 9, 800, 272, 1, 0.1);
  place(state, 'away', 1, 1184, 300, -1, 0);
  place(state, 'away', 4, 980, 210, -1, 0.3);
  place(state, 'away', 5, 980, 390, -1, -0.3);
  place(state, 'away', 8, 860, 300, -1, 0);
  place(state, 'away', 9, 660, 230, -1, 0.2);
}

function settleConfetti(state, seconds) {
  for (const pt of state.particles) {
    if (pt.kind !== 'confetti') continue;
    pt.x += pt.vx * seconds;
    pt.y += pt.vy * seconds + 130 * seconds * seconds;
    pt.t = pt.life * 0.35;
    pt.rot += seconds * 4;
  }
}

function sceneCover(state) {
  basePositions(state);
  const fw = place(state, 'home', 9, 884, 284, 1, -0.06);
  place(state, 'home', 8, 788, 362, 1, -0.3);
  place(state, 'away', 4, 962, 238, -1, 0.5);
  place(state, 'away', 5, 1014, 352, -1, -0.4);
  place(state, 'away', 8, 852, 418, -1, -0.6);
  place(state, 'away', 1, 1178, 292, -1, 0.1);
  fw.vx = 230;
  state.ball.x = 908;
  state.ball.y = 282;
  state.ball.owner = fw;
  state.ball.lastTouch = 'home';
  state.controlledId = fw.id;
  state.score = { home: 2, away: 1 };
  state.clock = 63.405; // 63:24
  state.phase = PHASE.PLAY;
  state.banner = { text: '', sub: '', t: 0 };
  state.stats = { shotsHome: 7, shotsAway: 4, possHome: 34, possAway: 29 };
  for (let i = 0; i < 6; i += 1) {
    state.particles.push({
      kind: 'puff', x: 884 - i * 9, y: 292 + (i % 3) * 3,
      vx: -30, vy: 0, t: 0.1 + i * 0.05, life: 0.5, size: 2.5,
    });
  }
}

function sceneShot(state) {
  basePositions(state);
  const fw = place(state, 'home', 9, 1006, 322, 1, -0.35);
  place(state, 'home', 8, 920, 398, 1, -0.4);
  place(state, 'away', 4, 1030, 262, -1, 0.4);
  place(state, 'away', 5, 1088, 372, -1, -0.5);
  const gk = place(state, 'away', 1, 1188, 258, -1, -0.7);
  gk.diveT = 0.3;
  gk.diveVy = -360;
  state.ball.x = 1118;
  state.ball.y = 276;
  state.ball.vx = 650;
  state.ball.vy = -118;
  state.ball.z = 16;
  state.ball.vz = 40;
  state.ball.owner = null;
  state.ball.shotBy = fw;
  state.ball.lastTouch = 'home';
  state.controlledId = fw.id;
  state.power = 0.8;
  state.charging = false;
  state.score = { home: 2, away: 1 };
  state.clock = 78.17; // 78:10
  state.phase = PHASE.PLAY;
  state.banner = { text: '', sub: '', t: 0 };
  state.stats = { shotsHome: 9, shotsAway: 5, possHome: 42, possAway: 36 };
}

function sceneGoal(state) {
  basePositions(state);
  const fw = place(state, 'home', 9, 1058, 356, 1, 0.4);
  fw.runPhase = 1.2;
  place(state, 'home', 8, 972, 300, 1, 0.1);
  place(state, 'away', 4, 1036, 238, -1, 0.3);
  place(state, 'away', 5, 1104, 330, -1, -0.3);
  const gk = place(state, 'away', 1, 1182, 336, -1, 0.6);
  gk.diveT = 0.2;
  state.ball.x = PITCH.x1 + 17;
  state.ball.y = 272;
  state.ball.z = 4;
  state.ball.owner = null;
  state.ball.shotBy = fw;
  state.ball.lastTouch = 'home';
  state.scorer = fw;
  state.controlledId = fw.id;
  state.score = { home: 3, away: 1 };
  state.clock = 78.2; // 78:12
  state.phase = PHASE.GOAL;
  state.phaseT = 2;
  state.banner = { text: 'GOAL!', sub: 'No.9 scores for GOLDEN BOOT · 3–1', t: 2 };
  state.stats = { shotsHome: 10, shotsAway: 5, possHome: 43, possAway: 35 };
  spawnConfetti(state, PITCH.x1 + 8, CENTER.y - 20);
  spawnConfetti(state, fw.x, fw.y - 10);
  settleConfetti(state, 0.38);
}

function sceneFulltime(state) {
  basePositions(state);
  // Both teams stay visible around the full-time panel: winners celebrate on
  // the right, River City regroup on the left.
  place(state, 'home', 4, 1010, 170, 1, 0.2);
  place(state, 'home', 5, 1010, 430, 1, -0.2);
  place(state, 'home', 8, 950, 300, 1, 0);
  place(state, 'home', 9, 1046, 300, 1, 0);
  place(state, 'away', 4, 270, 170, -1, 0.2);
  place(state, 'away', 5, 270, 430, -1, -0.2);
  place(state, 'away', 8, 330, 300, -1, 0);
  place(state, 'away', 9, 234, 300, -1, 0);
  state.ball.x = 1064;
  state.ball.y = 306;
  state.ball.owner = null;
  state.controlledId = state.players.find((p) => p.team === 'home' && p.num === 9).id;
  state.score = { home: 3, away: 1 };
  state.clock = 90;
  state.phase = PHASE.FULLTIME;
  state.banner = { text: '', sub: '', t: 0 };
  state.stats = { shotsHome: 10, shotsAway: 6, possHome: 47, possAway: 43 };
  spawnConfetti(state, CENTER.x, CENTER.y - 60);
  settleConfetti(state, 0.5);
}

export function stageShot(name, state) {
  state.particles = [];
  state.power = 0;
  state.charging = false;
  state.scorer = null;
  state.ball.vx = 0;
  state.ball.vy = 0;
  state.ball.z = 0;
  state.ball.vz = 0;
  state.ball.intended = null;
  if (name === 'shot') sceneShot(state);
  else if (name === 'goal') sceneGoal(state);
  else if (name === 'fulltime') sceneFulltime(state);
  else sceneCover(state);
  state.frozen = true;
  state.time = 12.5;
  return state;
}
