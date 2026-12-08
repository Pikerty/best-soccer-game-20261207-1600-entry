// Match world: state, ball physics, possession, tackles, restarts, goals.
// Pure simulation stepped at a fixed rate; AI intents come from ai.js and the
// human's intent comes from input.js. Events are queued for audio and banners.

import {
  BALL, CENTER, FORMATION, GOAL, MATCH_SECONDS, PHASE, PITCH, PLAYER_R,
  SPEED, TEAMS, attackGoalX, clamp, dist, goalX, otherTeam,
} from './config.js';
import { computeIntents } from './ai.js';

let nextPlayerId = 1;

function makePlayer(teamId, slot) {
  const dir = TEAMS[teamId].attackDir;
  const homeX = dir > 0
    ? PITCH.x0 + slot.fx * (PITCH.x1 - PITCH.x0)
    : PITCH.x1 - slot.fx * (PITCH.x1 - PITCH.x0);
  const homeY = CENTER.y + slot.fy * ((PITCH.y1 - PITCH.y0) / 2);
  return {
    id: nextPlayerId++,
    team: teamId,
    role: slot.role,
    num: slot.num,
    isGK: slot.role === 'GK',
    x: homeX,
    y: homeY,
    vx: 0,
    vy: 0,
    faceX: dir,
    faceY: 0,
    homeX,
    homeY,
    stamina: 1,
    intent: { x: homeX, y: homeY, sprint: false, faceBall: false },
    tackleCd: 0,
    slideT: 0,
    recoverT: 0,
    stumbleT: 0,
    diveT: 0,
    diveVy: 0,
    holdT: 0,
    decideT: 0,
    runPhase: Math.random() * Math.PI * 2,
  };
}

export function createState(rng) {
  nextPlayerId = 1;
  const players = [];
  for (const slot of FORMATION) players.push(makePlayer('home', slot));
  for (const slot of FORMATION) players.push(makePlayer('away', slot));
  return {
    rng,
    players,
    ball: { x: CENTER.x, y: CENTER.y, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, owner: null, lastTouch: 'home', freeT: 0, intended: null, shotBy: null },
    phase: PHASE.MENU,
    phaseT: 0,
    clock: 0,
    score: { home: 0, away: 0 },
    stats: { shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0 },
    difficulty: 2,
    controlledId: null,
    power: 0,
    charging: false,
    banner: { text: '', sub: '', t: 0 },
    restart: null,
    kickoffTeam: 'home',
    scorer: null,
    particles: [],
    events: [],
    frozen: false,
    muted: false,
    paused: false,
    pressCallT: 0,
    time: 0,
  };
}

export function playerById(state, id) {
  return state.players.find((p) => p.id === id) || null;
}

export function controlledPlayer(state) {
  return playerById(state, state.controlledId);
}

export function teamPlayers(state, teamId) {
  return state.players.filter((p) => p.team === teamId);
}

function setBanner(state, text, sub, seconds) {
  state.banner = { text, sub: sub || '', t: seconds };
}

function placeFormation(state) {
  for (const p of state.players) {
    p.x = p.homeX;
    p.y = p.homeY;
    p.vx = 0;
    p.vy = 0;
    p.slideT = 0;
    p.recoverT = 0;
    p.stumbleT = 0;
    p.diveT = 0;
    p.faceX = TEAMS[p.team].attackDir;
    p.faceY = 0;
  }
}

export function setupKickoff(state, kickoffTeam) {
  placeFormation(state);
  const ball = state.ball;
  ball.x = CENTER.x;
  ball.y = CENTER.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.intended = null;
  ball.shotBy = null;
  const taker = teamPlayers(state, kickoffTeam).find((p) => p.role === 'FW');
  taker.x = CENTER.x - TEAMS[kickoffTeam].attackDir * 14;
  taker.y = CENTER.y;
  ball.owner = taker;
  ball.ownerT = 0;
  ball.lastTouch = kickoffTeam;
  state.kickoffTeam = kickoffTeam;
  state.phase = PHASE.KICKOFF;
  state.phaseT = 1.1;
  state.power = 0;
  state.charging = false;
  pickControlled(state, true);
  setBanner(state, 'KICK OFF', `${TEAMS[kickoffTeam].name} to restart`, 1.1);
}

export function startMatch(state, difficulty) {
  state.difficulty = difficulty;
  state.clock = 0;
  state.score = { home: 0, away: 0 };
  state.stats = { shotsHome: 0, shotsAway: 0, possHome: 0, possAway: 0 };
  state.paused = false;
  for (const p of state.players) p.stamina = 1;
  setupKickoff(state, 'home');
  state.events.push('whistle');
}

function nearestOutfielder(state, teamId, x, y, excludeId = -1) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.team !== teamId || p.isGK || p.id === excludeId) continue;
    const d = dist(p.x, p.y, x, y);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

function pickControlled(state, force = false) {
  const ball = state.ball;
  let wanted = null;
  if (ball.owner && ball.owner.team === 'home' && !ball.owner.isGK) {
    wanted = ball.owner;
  } else if (ball.intended && ball.intended.team === 'home' && !ball.owner) {
    wanted = ball.intended;
  } else {
    wanted = nearestOutfielder(state, 'home', ball.x, ball.y);
  }
  if (!wanted) return;
  const current = controlledPlayer(state);
  if (force || !current || current.isGK) {
    state.controlledId = wanted.id;
    return;
  }
  if (wanted.id === current.id) return;
  const dCur = dist(current.x, current.y, ball.x, ball.y);
  const dNew = dist(wanted.x, wanted.y, ball.x, ball.y);
  const ownerSwitch = ball.owner && ball.owner.team === 'home';
  if (ownerSwitch || dNew < dCur - 26) state.controlledId = wanted.id;
}

function aimDirection(state, player, input) {
  if (input && input.aimActive) {
    const dx = input.aimX - player.x;
    const dy = input.aimY - player.y;
    const len = Math.hypot(dx, dy);
    if (len > 12) return { x: dx / len, y: dy / len };
  }
  if (input && (input.moveX !== 0 || input.moveY !== 0)) {
    return { x: input.moveX, y: input.moveY };
  }
  return { x: player.faceX, y: player.faceY };
}

export function bestPassTarget(state, passer, aim) {
  let best = null;
  let bestScore = -Infinity;
  const gx = attackGoalX(passer.team);
  for (const mate of teamPlayers(state, passer.team)) {
    if (mate.id === passer.id || mate.isGK) continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const d = Math.hypot(dx, dy) || 1;
    const align = (dx / d) * aim.x + (dy / d) * aim.y;
    const forward = (gx - mate.x) * TEAMS[passer.team].attackDir < (gx - passer.x) * TEAMS[passer.team].attackDir ? 0.25 : 0;
    let openness = 1;
    for (const opp of state.players) {
      if (opp.team === passer.team) continue;
      const od = dist(opp.x, opp.y, mate.x, mate.y);
      if (od < 70) openness -= (70 - od) / 140;
    }
    const score = align * 2.2 + forward + openness - d / 900;
    if (score > bestScore) {
      bestScore = score;
      best = mate;
    }
  }
  return best;
}

export function doPass(state, passer, aim, speedScale = 1) {
  const ball = state.ball;
  if (ball.owner !== passer) return false;
  const receiver = bestPassTarget(state, passer, aim);
  if (!receiver) return false;
  const lead = 0.32;
  const tx = receiver.x + receiver.vx * lead;
  const ty = receiver.y + receiver.vy * lead;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.passSpeed * speedScale * clamp(0.7 + d / 500, 0.7, 1.25);
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.intended = receiver;
  ball.shotBy = null;
  ball.freeT = 0;
  ball.lastTouch = passer.team;
  passer.faceX = dx / d;
  passer.faceY = dy / d;
  state.events.push('pass');
  spawnPuff(state, ball.x, ball.y, 4);
  if (passer.team === 'home') state.controlledId = receiver.id;
  return true;
}

export function doShoot(state, shooter, power, aim) {
  const ball = state.ball;
  if (ball.owner !== shooter) return false;
  const gx = attackGoalX(shooter.team);
  const dir = TEAMS[shooter.team].attackDir;
  // Aim at a point inside the far side of the goal mouth, bent by the aim.
  const aimY = clamp(CENTER.y + aim.y * 130 + (shooter.y - CENTER.y) * -0.25, CENTER.y - GOAL.half + 8, CENTER.y + GOAL.half - 8);
  const err = shooter.team === 'away' ? state.rng.range(-1, 1) * (state.difficulty === 1 ? 30 : state.difficulty === 2 ? 17 : 9) : state.rng.range(-4, 4) * (1 - power * 0.5);
  const tx = gx + dir * 10;
  const ty = aimY + err;
  const dx = tx - ball.x;
  const dy = ty - ball.y;
  const d = Math.hypot(dx, dy) || 1;
  const speed = BALL.shotBase + power * BALL.shotPower;
  ball.vx = (dx / d) * speed;
  ball.vy = (dy / d) * speed;
  ball.z = 1;
  ball.vz = 60 + power * 150;
  ball.owner = null;
  ball.intended = null;
  ball.shotBy = shooter;
  ball.freeT = 0;
  ball.lastTouch = shooter.team;
  shooter.faceX = dx / d;
  shooter.faceY = dy / d;
  if (shooter.team === 'home') state.stats.shotsHome += 1;
  else state.stats.shotsAway += 1;
  state.events.push('shoot');
  spawnPuff(state, ball.x, ball.y, 7);
  return true;
}

export function doTackle(state, tackler, slide) {
  const ball = state.ball;
  if (tackler.tackleCd > 0 || tackler.slideT > 0 || tackler.recoverT > 0) return false;
  if (!ball.owner || ball.owner.team === tackler.team) return false;
  const carrier = ball.owner;
  const d = dist(tackler.x, tackler.y, ball.x, ball.y);
  if (slide) {
    tackler.slideT = 0.34;
    tackler.tackleCd = 1.25;
    const dx = ball.x - tackler.x;
    const dy = ball.y - tackler.y;
    const len = Math.hypot(dx, dy) || 1;
    tackler.vx = (dx / len) * SPEED.slide;
    tackler.vy = (dy / len) * SPEED.slide;
    tackler.faceX = dx / len;
    tackler.faceY = dy / len;
    state.events.push('tackle');
    return true;
  }
  if (d > 34) return false;
  // Standing poke: wins the ball when close and roughly facing it. A carrier
  // who has just received the ball shields it briefly, and AI pokes succeed
  // only sometimes, so possession changes hands through play, not on contact.
  if (ball.ownerT < 0.35) return false;
  // A human winding up a shot shields the ball from standing pokes; a slide
  // tackle can still take it.
  if (carrier.id === state.controlledId && state.charging) return false;
  const toBallX = (ball.x - tackler.x) / (d || 1);
  const toBallY = (ball.y - tackler.y) / (d || 1);
  const facing = toBallX * tackler.faceX + toBallY * tackler.faceY;
  tackler.tackleCd = 0.7;
  state.events.push('tackle');
  const human = tackler.id === state.controlledId;
  if (human) {
    if (d <= 32 && facing > -0.1) {
      winBall(state, tackler, carrier, false);
      return true;
    }
    return false;
  }
  const skill = tackler.team === 'away' ? [0, 0.4, 0.55, 0.7][state.difficulty] : 0.55;
  if (d <= 28 && facing > 0.05 && state.rng.chance(skill)) {
    winBall(state, tackler, carrier, false);
    return true;
  }
  return false;
}

function winBall(state, tackler, carrier, fromSlide) {
  const ball = state.ball;
  ball.owner = tackler;
  ball.ownerT = 0;
  ball.intended = null;
  ball.shotBy = null;
  ball.lastTouch = tackler.team;
  ball.vx = tackler.vx * 0.4;
  ball.vy = tackler.vy * 0.4;
  ball.z = 0;
  ball.vz = 0;
  carrier.stumbleT = fromSlide ? 0.7 : 0.45;
  spawnPuff(state, ball.x, ball.y, 6);
  if (tackler.team === 'home') state.controlledId = tackler.id;
}

function spawnPuff(state, x, y, n) {
  for (let i = 0; i < n; i += 1) {
    state.particles.push({
      kind: 'puff', x, y,
      vx: state.rng.range(-40, 40), vy: state.rng.range(-40, 40),
      t: 0, life: state.rng.range(0.25, 0.5), size: state.rng.range(2, 4),
    });
  }
}

export function spawnConfetti(state, x, y) {
  const colors = ['#f5b81e', '#17a2a8', '#ffffff', '#e5484d', '#7c5cd6'];
  for (let i = 0; i < 90; i += 1) {
    const a = state.rng.range(0, Math.PI * 2);
    const sp = state.rng.range(60, 340);
    state.particles.push({
      kind: 'confetti', x, y,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120,
      t: 0, life: state.rng.range(0.9, 1.9), size: state.rng.range(2.5, 5),
      color: colors[i % colors.length], rot: state.rng.range(0, 6),
    });
  }
}

function movePlayer(state, p, dt, human) {
  p.tackleCd = Math.max(0, p.tackleCd - dt);
  p.stumbleT = Math.max(0, p.stumbleT - dt);
  p.recoverT = Math.max(0, p.recoverT - dt);
  p.holdT = Math.max(0, p.holdT - dt);

  if (p.slideT > 0) {
    p.slideT -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const decay = Math.pow(0.12, dt);
    p.vx *= decay;
    p.vy *= decay;
    // Contact during a slide wins the ball (unless the carrier just received it).
    const ball = state.ball;
    if (ball.owner && ball.owner.team !== p.team && (ball.ownerT || 0) >= 0.2 && dist(p.x, p.y, ball.x, ball.y) < PLAYER_R + 9) {
      winBall(state, p, ball.owner, true);
    }
    if (p.slideT <= 0) p.recoverT = 0.45;
    clampToPitch(p, true);
    return;
  }

  let tx = p.intent.x;
  let ty = p.intent.y;
  let wantSprint = p.intent.sprint;
  if (human) {
    tx = p.x + human.moveX * 100;
    ty = p.y + human.moveY * 100;
    wantSprint = human.sprint;
  }

  const dx = tx - p.x;
  const dy = ty - p.y;
  const d = Math.hypot(dx, dy);
  const hasBall = state.ball.owner === p;
  let speed = hasBall ? SPEED.dribble : SPEED.walk;
  if (!human && p.team === 'away') {
    speed *= [0, 0.8, 0.94, 1.06][state.difficulty];
  }
  // Home teammates press with a touch more urgency so the human's side keeps
  // its shape even while the controlled player is elsewhere.
  if (!human && p.team === 'home' && state.ball.owner && state.ball.owner.team === 'away') {
    speed *= 1.07;
  }
  const sprinting = wantSprint && p.stamina > 0.04 && d > 6;
  if (sprinting) {
    speed = hasBall ? SPEED.sprint * 0.92 : SPEED.sprint;
    p.stamina = Math.max(0, p.stamina - dt * 0.22);
  } else {
    p.stamina = Math.min(1, p.stamina + dt * 0.07);
  }
  if (p.stumbleT > 0) speed *= 0.35;
  if (p.recoverT > 0) speed *= 0.4;

  if (p.isGK && p.diveT > 0) {
    p.diveT -= dt;
    p.y += p.diveVy * dt;
    p.vy = p.diveVy;
    p.vx = 0;
    clampToPitch(p, true);
    return;
  }

  if (d > 3) {
    const ux = dx / d;
    const uy = dy / d;
    const step = Math.min(d, speed * dt);
    p.x += ux * step;
    p.y += uy * step;
    p.vx = ux * speed;
    p.vy = uy * speed;
    p.faceX = ux;
    p.faceY = uy;
    p.runPhase += dt * (sprinting ? 13 : 9);
  } else {
    p.vx *= 0.6;
    p.vy *= 0.6;
    if (p.intent.faceBall || human) {
      const bx = state.ball.x - p.x;
      const by = state.ball.y - p.y;
      const bl = Math.hypot(bx, by) || 1;
      p.faceX = bx / bl;
      p.faceY = by / bl;
    }
  }
  clampToPitch(p, true);
}

function clampToPitch(p, allowGoalArea) {
  const m = allowGoalArea ? 4 : PLAYER_R;
  p.x = clamp(p.x, PITCH.x0 - (allowGoalArea ? GOAL.depth - 6 : 0) + m * 0, PITCH.x1 + (allowGoalArea ? GOAL.depth - 6 : 0));
  p.y = clamp(p.y, PITCH.y0 + 4, PITCH.y1 - 4);
  p.x = clamp(p.x, PITCH.x0 - 20, PITCH.x1 + 20);
}

function separatePlayers(state) {
  const ps = state.players;
  for (let i = 0; i < ps.length; i += 1) {
    for (let j = i + 1; j < ps.length; j += 1) {
      const a = ps[i];
      const b = ps[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = ((min - d) / 2) * 0.7;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }
}

function stepBall(state, dt) {
  const ball = state.ball;
  ball.freeT += dt;
  ball.spin += (Math.hypot(ball.vx, ball.vy) * dt) / 7;

  if (ball.owner) {
    const o = ball.owner;
    ball.ownerT = (ball.ownerT || 0) + dt;
    const sprinting = Math.hypot(o.vx, o.vy) > SPEED.walk + 20;
    const ahead = sprinting ? 24 : 15;
    const tx = o.x + o.faceX * ahead;
    const ty = o.y + o.faceY * ahead;
    const k = sprinting ? 7 : 11;
    ball.x += (tx - ball.x) * Math.min(1, k * dt);
    ball.y += (ty - ball.y) * Math.min(1, k * dt);
    ball.vx = o.vx;
    ball.vy = o.vy;
    ball.z = 0;
    ball.vz = 0;
    ball.lastTouch = o.team;
    return;
  }

  // Free ball: integrate, friction, height.
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  const keep = Math.pow(BALL.friction, dt);
  ball.vx *= keep;
  ball.vy *= keep;
  if (ball.z > 0 || ball.vz > 0) {
    ball.z += ball.vz * dt;
    ball.vz -= 520 * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      ball.vz = Math.abs(ball.vz) > 90 ? -ball.vz * 0.35 : 0;
      if (ball.vz > 0) state.events.push('bounce');
    }
  }

  collidePosts(state);
  if (checkGoalOrOut(state)) return;
  tryCollect(state);
}

function collidePosts(state) {
  const ball = state.ball;
  if (ball.z > GOAL.barZ) return;
  for (const gx of [PITCH.x0, PITCH.x1]) {
    for (const gy of [CENTER.y - GOAL.half, CENTER.y + GOAL.half]) {
      const d = dist(ball.x, ball.y, gx, gy);
      const min = GOAL.postR + 7;
      if (d < min && d > 0.01) {
        const nx = (ball.x - gx) / d;
        const ny = (ball.y - gy) / d;
        ball.x = gx + nx * min;
        ball.y = gy + ny * min;
        const dot = ball.vx * nx + ball.vy * ny;
        ball.vx = (ball.vx - 2 * dot * nx) * 0.72;
        ball.vy = (ball.vy - 2 * dot * ny) * 0.72;
        ball.shotBy = null;
        state.events.push('post');
      }
    }
  }
}

function checkGoalOrOut(state) {
  const ball = state.ball;
  const inMouth = Math.abs(ball.y - CENTER.y) < GOAL.half - 2;
  if (ball.x > PITCH.x1 + 4 && inMouth && ball.z < GOAL.barZ) {
    scoreGoal(state, 'home');
    return true;
  }
  if (ball.x < PITCH.x0 - 4 && inMouth && ball.z < GOAL.barZ) {
    scoreGoal(state, 'away');
    return true;
  }
  if (ball.y < PITCH.y0 - 6 || ball.y > PITCH.y1 + 6) {
    const team = otherTeam(ball.lastTouch);
    const y = ball.y < CENTER.y ? PITCH.y0 + 6 : PITCH.y1 - 6;
    setupRestart(state, 'throw', team, clamp(ball.x, PITCH.x0 + 30, PITCH.x1 - 30), y);
    return true;
  }
  if (ball.x < PITCH.x0 - 8 || ball.x > PITCH.x1 + 8) {
    const leftSide = ball.x < CENTER.x;
    const defending = leftSide ? 'home' : 'away';
    const y = ball.y < CENTER.y ? PITCH.y0 + 14 : PITCH.y1 - 14;
    if (ball.lastTouch === defending) {
      const cx = leftSide ? PITCH.x0 + 14 : PITCH.x1 - 14;
      setupRestart(state, 'corner', otherTeam(defending), cx, y);
    } else {
      setupRestart(state, 'goalkick', defending, goalX(defending) + TEAMS[defending].attackDir * 46, CENTER.y);
    }
    return true;
  }
  return false;
}

function scoreGoal(state, scoringTeam) {
  const ball = state.ball;
  state.score[scoringTeam] += 1;
  state.scorer = ball.shotBy;
  const gx = scoringTeam === 'home' ? PITCH.x1 + GOAL.depth - 6 : PITCH.x0 - GOAL.depth + 6;
  ball.x = gx;
  ball.y = clamp(ball.y, CENTER.y - GOAL.half + 10, CENTER.y + GOAL.half - 10);
  ball.vx = 0;
  ball.vy = 0;
  ball.owner = null;
  state.phase = PHASE.GOAL;
  state.phaseT = 2.4;
  const scorerName = state.scorer ? `No.${state.scorer.num} scores for ${TEAMS[scoringTeam].name}` : TEAMS[scoringTeam].name;
  setBanner(state, 'GOAL!', `${scorerName} · ${state.score.home}–${state.score.away}`, 2.4);
  state.events.push('goal');
  spawnConfetti(state, ball.x, ball.y);
}

function setupRestart(state, kind, team, x, y) {
  const ball = state.ball;
  ball.x = x;
  ball.y = y;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.owner = null;
  ball.intended = null;
  ball.shotBy = null;
  let taker;
  if (kind === 'goalkick') {
    taker = teamPlayers(state, team).find((p) => p.isGK);
  } else {
    taker = nearestOutfielder(state, team, x, y);
  }
  taker.x = x - TEAMS[team].attackDir * 12;
  taker.y = y;
  taker.faceX = TEAMS[team].attackDir;
  taker.faceY = 0;
  ball.owner = taker;
  ball.ownerT = 0;
  ball.lastTouch = team;
  state.restart = { kind, team, takerId: taker.id };
  state.phase = PHASE.RESTART;
  state.phaseT = 1.15;
  state.power = 0;
  state.charging = false;
  const label = kind === 'throw' ? 'THROW-IN' : kind === 'corner' ? 'CORNER' : 'GOAL KICK';
  setBanner(state, label, TEAMS[team].name, 1.15);
  state.events.push('whistle');
  pickControlled(state, true);
}

function executeRestart(state) {
  const r = state.restart;
  state.phase = PHASE.PLAY;
  state.restart = null;
  if (!r) return;
  const taker = playerById(state, r.takerId);
  if (!taker || state.ball.owner !== taker) return;
  if (r.kind === 'corner') {
    // Cross into the box: aim at the penalty spot area.
    const gx = attackGoalX(r.team);
    const dir = TEAMS[r.team].attackDir;
    const tx = gx - dir * 90;
    const ty = CENTER.y + state.rng.range(-40, 40);
    const dx = tx - state.ball.x;
    const dy = ty - state.ball.y;
    const d = Math.hypot(dx, dy) || 1;
    state.ball.vx = (dx / d) * 460;
    state.ball.vy = (dy / d) * 460;
    state.ball.vz = 130;
    state.ball.z = 1;
    state.ball.owner = null;
    state.ball.intended = nearestOutfielder(state, r.team, tx, ty, taker.id);
    state.ball.freeT = 0;
    state.events.push('kick');
    return;
  }
  if (r.kind === 'goalkick') {
    const aim = { x: TEAMS[r.team].attackDir, y: state.rng.range(-0.3, 0.3) };
    doPass(state, taker, aim, 1.35);
    return;
  }
  // Throw-in: find a teammate infield.
  const aim = { x: TEAMS[r.team].attackDir * 0.4, y: state.ball.y < CENTER.y ? 1 : -1 };
  doPass(state, taker, aim, 0.8);
}

function tryCollect(state) {
  const ball = state.ball;
  if (ball.freeT < 0.12) return;
  const speed = Math.hypot(ball.vx, ball.vy);

  // Keepers first: saves, catches and parries.
  for (const p of state.players) {
    if (!p.isGK) continue;
    const reach = p.diveT > 0 ? 24 : 16;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < reach && ball.z < 46) {
      if (speed < 380 && ball.z < 20) {
        ball.owner = p;
        ball.ownerT = 0;
        ball.vx = 0;
        ball.vy = 0;
        ball.z = 0;
        ball.vz = 0;
        ball.intended = null;
        ball.shotBy = null;
        ball.lastTouch = p.team;
        p.holdT = 0.85;
        state.events.push('save');
        return;
      }
      // Parry: deflect away from goal, out to the side.
      const dir = TEAMS[p.team].attackDir;
      const side = ball.y < p.y ? -1 : 1;
      ball.vx = dir * state.rng.range(200, 320);
      ball.vy = side * state.rng.range(230, 370);
      ball.vz = 60;
      ball.shotBy = null;
      ball.intended = null;
      ball.lastTouch = p.team;
      ball.freeT = 0.05;
      state.events.push('save');
      spawnPuff(state, ball.x, ball.y, 5);
      return;
    }
  }

  // The intended receiver gets first claim on a pass, so a well-weighted ball
  // reaches its man unless a defender steps right into its path.
  const receiver = ball.intended;
  if (receiver && !receiver.isGK && receiver.slideT <= 0) {
    const rd = dist(receiver.x, receiver.y, ball.x, ball.y);
    if (rd < BALL.collectR + 7 && speed < BALL.receiverMaxSpeed && ball.z < 26) {
      ball.owner = receiver;
      ball.ownerT = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.z = 0;
      ball.vz = 0;
      ball.intended = null;
      ball.shotBy = null;
      ball.lastTouch = receiver.team;
      receiver.faceX = TEAMS[receiver.team].attackDir;
      receiver.faceY = 0;
      if (receiver.team === 'home') state.controlledId = receiver.id;
      return;
    }
  }

  let best = null;
  let bestD = Infinity;
  for (const p of state.players) {
    if (p.isGK || p.slideT > 0) continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    const maxSpeed = BALL.collectMaxSpeed;
    const radius = BALL.collectR;
    if (d < radius && speed < maxSpeed && ball.z < 26 && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  if (best) {
    ball.owner = best;
    ball.ownerT = 0;
    ball.vx = 0;
    ball.vy = 0;
    ball.z = 0;
    ball.vz = 0;
    ball.intended = null;
    ball.shotBy = null;
    ball.lastTouch = best.team;
    best.faceX = TEAMS[best.team].attackDir;
    best.faceY = 0;
    if (best.team === 'home') state.controlledId = best.id;
  }
}

function stepParticles(state, dt) {
  for (const pt of state.particles) {
    pt.t += dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    if (pt.kind === 'confetti') {
      pt.vy += 260 * dt;
      pt.vx *= Math.pow(0.4, dt);
      pt.rot += dt * 6;
    }
  }
  state.particles = state.particles.filter((pt) => pt.t < pt.life);
}

function humanActions(state, input, dt) {
  const me = controlledPlayer(state);
  if (!me) return;
  const ball = state.ball;

  if (input.switchPressed) {
    const next = nearestOutfielder(state, 'home', ball.x, ball.y, me.id);
    if (next) state.controlledId = next.id;
    return;
  }

  if (ball.owner === me) {
    if (input.passPressed) {
      doPass(state, me, aimDirection(state, me, input));
      state.power = 0;
      state.charging = false;
      return;
    }
    if (input.shootHeld) {
      state.charging = true;
      state.power = Math.min(1, state.power + dt / 0.85);
      if (state.power >= 1) {
        doShoot(state, me, 1, aimDirection(state, me, input));
        state.power = 0;
        state.charging = false;
      }
    } else if (input.shootReleased && state.charging) {
      doShoot(state, me, Math.max(0.18, state.power), aimDirection(state, me, input));
      state.power = 0;
      state.charging = false;
    }
  } else {
    state.power = 0;
    state.charging = false;
    if (input.tacklePressed) {
      const d = dist(me.x, me.y, ball.x, ball.y);
      const slide = input.sprint || d > 36;
      doTackle(state, me, slide);
    }
    if (input.shootHeld) state.pressCallT = 0.4;
  }
}

export function stepMatch(state, dt, input) {
  state.time += dt;
  state.banner.t = Math.max(0, state.banner.t - dt);
  stepParticles(state, dt);

  if (state.phase === PHASE.MENU || state.phase === PHASE.FULLTIME) {
    // Idle formation sway behind the overlays.
    for (const p of state.players) {
      p.x += (p.homeX - p.x) * Math.min(1, dt * 2);
      p.y += (p.homeY - p.y) * Math.min(1, dt * 2);
    }
    return;
  }

  if (state.phase === PHASE.KICKOFF) {
    state.phaseT -= dt;
    computeIntents(state, dt);
    for (const p of state.players) movePlayer(state, p, dt, null);
    separatePlayers(state);
    if (state.phaseT <= 0) {
      state.phase = PHASE.PLAY;
      state.events.push('whistle');
      const taker = state.ball.owner;
      if (taker && taker.team === 'away') {
        doPass(state, taker, { x: -TEAMS.away.attackDir, y: 0.2 }, 0.85);
      }
    }
    return;
  }

  if (state.phase === PHASE.GOAL) {
    state.phaseT -= dt;
    // Scorer celebrates: small hop toward the corner flag.
    if (state.scorer) {
      state.scorer.runPhase += dt * 16;
    }
    if (state.phaseT <= 0) {
      if (state.clock >= MATCH_SECONDS) {
        endMatch(state);
      } else {
        setupKickoff(state, state.scorer ? otherTeam(state.scorer.team) : 'away');
      }
    }
    return;
  }

  if (state.phase === PHASE.RESTART) {
    state.phaseT -= dt;
    computeIntents(state, dt);
    for (const p of state.players) movePlayer(state, p, dt, null);
    separatePlayers(state);
    if (state.ball.owner) {
      const o = state.ball.owner;
      state.ball.x = o.x + o.faceX * 14;
      state.ball.y = o.y + o.faceY * 14;
    }
    if (state.phaseT <= 0) executeRestart(state);
    return;
  }

  // PHASE.PLAY
  state.clock += dt;
  if (state.ball.owner) {
    if (state.ball.owner.team === 'home') state.stats.possHome += dt;
    else state.stats.possAway += dt;
  }
  if (state.clock >= MATCH_SECONDS) {
    endMatch(state);
    return;
  }

  state.pressCallT = Math.max(0, state.pressCallT - dt);
  pickControlled(state);
  computeIntents(state, dt);
  humanActions(state, input, dt);

  const me = controlledPlayer(state);
  for (const p of state.players) {
    movePlayer(state, p, dt, p === me ? input : null);
  }
  separatePlayers(state);
  stepBall(state, dt);
}

function endMatch(state) {
  state.clock = MATCH_SECONDS;
  state.phase = PHASE.FULLTIME;
  state.power = 0;
  state.charging = false;
  setBanner(state, 'FULL TIME', '', 3);
  state.events.push('whistle3');
}

export function winnerText(state) {
  if (state.score.home > state.score.away) return `${TEAMS.home.name} WIN THE MATCH`;
  if (state.score.away > state.score.home) return `${TEAMS.away.name} WIN THE MATCH`;
  return 'HONOURS EVEN — A DRAW';
}

export function possessionPct(state) {
  const total = state.stats.possHome + state.stats.possAway;
  if (total <= 0) return { home: 50, away: 50 };
  const home = Math.round((state.stats.possHome / total) * 100);
  return { home, away: 100 - home };
}
