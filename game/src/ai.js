// Team AI: formation shape that shifts with the ball, support runs, pressing,
// marking, dribbling decisions, shooting, and goalkeeper positioning and dives.
// Writes each player's intent (target point + sprint flag); world.js moves them.

import {
  CENTER, DIFFICULTY, GOAL, PHASE, PITCH, TEAMS, attackGoalX, clamp, dist, goalX,
} from './config.js';
import { doPass, doShoot, doTackle } from './world.js';

function shiftedAnchor(state, p) {
  const ball = state.ball;
  const ballShiftX = ((ball.x - CENTER.x) / (PITCH.x1 - PITCH.x0)) * 210;
  const ballShiftY = (ball.y - CENTER.y) * 0.16;
  return {
    x: clamp(p.homeX + ballShiftX, PITCH.x0 + 24, PITCH.x1 - 24),
    y: clamp(p.homeY + ballShiftY, PITCH.y0 + 24, PITCH.y1 - 24),
  };
}

function nearestOpponent(state, p) {
  let best = null;
  let bestD = Infinity;
  for (const o of state.players) {
    if (o.team === p.team) continue;
    const d = dist(o.x, o.y, p.x, p.y);
    if (d < bestD) {
      bestD = d;
      best = o;
    }
  }
  return { player: best, d: bestD };
}

function rankByBallDistance(state, teamId) {
  return state.players
    .filter((p) => p.team === teamId && !p.isGK)
    .sort((a, b) => dist(a.x, a.y, state.ball.x, state.ball.y) - dist(b.x, b.y, state.ball.x, state.ball.y));
}

function keeperIntent(state, gk) {
  const ball = state.ball;
  const gx = goalX(gk.team);
  const dir = TEAMS[gk.team].attackDir;
  const diff = DIFFICULTY[state.difficulty];
  const keeperScale = gk.team === 'away' ? diff.keeper : 0.95;

  // Come off the line as the ball gets closer; stay on the ball-to-goal angle.
  const ballDist = Math.abs(ball.x - gx);
  const advance = clamp(120 - ballDist * 0.16, 14, 74);
  const kx = gx + dir * advance;
  const t = clamp((kx - ball.x) / ((gx - ball.x) || 1), 0, 1);
  const ky = clamp(ball.y + (CENTER.y - ball.y) * t, CENTER.y - GOAL.half - 26, CENTER.y + GOAL.half + 26);
  gk.intent.x = kx;
  gk.intent.y = ky;
  gk.intent.sprint = Math.abs(ky - gk.y) > 60;
  gk.intent.faceBall = true;

  // Dive at a shot that is on its way in.
  const movingIn = !ball.owner && ball.shotBy && ball.shotBy.team !== gk.team
    && ((dir > 0 && ball.vx < -160) || (dir < 0 && ball.vx > 160));
  if (movingIn && gk.diveT <= 0) {
    const timeToLine = Math.abs((gx - ball.x) / (ball.vx || 1));
    if (timeToLine < 0.55) {
      const predictedY = ball.y + ball.vy * timeToLine;
      if (Math.abs(predictedY - CENTER.y) < GOAL.half + 30) {
        const reach = clamp((predictedY - gk.y) / Math.max(timeToLine, 0.08), -430, 430);
        gk.diveVy = reach * keeperScale;
        gk.diveT = Math.max(0.22, timeToLine);
      }
    }
  }

  // Distribute after a catch.
  if (ball.owner === gk && gk.holdT <= 0) {
    doPass(state, gk, { x: dir, y: state.rng.range(-0.35, 0.35) }, 1.3);
  }
}

function carrierDecision(state, carrier, dt) {
  const diff = DIFFICULTY[state.difficulty];
  const react = carrier.team === 'away' ? diff.react : 0.24;
  carrier.decideT -= dt;
  const gx = attackGoalX(carrier.team);
  const dir = TEAMS[carrier.team].attackDir;
  const goalDist = Math.abs(gx - carrier.x);
  const near = nearestOpponent(state, carrier);

  // Dribble: head for goal, veering away from the nearest challenger.
  let tx = gx - dir * 40;
  let ty = CENTER.y + (carrier.y - CENTER.y) * 0.35;
  if (near.player && near.d < 110) {
    const awayX = carrier.x - near.player.x;
    const awayY = carrier.y - near.player.y;
    const len = Math.hypot(awayX, awayY) || 1;
    tx += (awayX / len) * 90 + dir * 60;
    ty += (awayY / len) * 90;
  }
  carrier.intent.x = clamp(tx, PITCH.x0 + 16, PITCH.x1 - 16);
  carrier.intent.y = clamp(ty, PITCH.y0 + 16, PITCH.y1 - 16);
  carrier.intent.sprint = near.d > 70 || goalDist < 320;

  if (carrier.decideT > 0) return;
  carrier.decideT = react * state.rng.range(0.7, 1.3);

  const central = Math.abs(carrier.y - CENTER.y) < 190;
  if (goalDist < 330 && central) {
    const power = clamp(1 - goalDist / 420, 0.35, 0.95);
    doShoot(state, carrier, power, { x: dir, y: (CENTER.y - carrier.y) / 300 });
    return;
  }
  if (near.d < 78) {
    const aim = { x: dir * 0.8, y: state.rng.range(-0.7, 0.7) };
    doPass(state, carrier, aim);
  }
}

export function computeIntents(state, dt) {
  const ball = state.ball;
  const diff = DIFFICULTY[state.difficulty];
  const controlledId = state.controlledId;

  for (const p of state.players) {
    if (p.isGK) keeperIntent(state, p);
  }

  if (state.phase === PHASE.KICKOFF || state.phase === PHASE.RESTART) {
    for (const p of state.players) {
      if (p.isGK || p.id === controlledId) continue;
      const a = shiftedAnchor(state, p);
      p.intent.x = a.x;
      p.intent.y = a.y;
      p.intent.sprint = dist(p.x, p.y, a.x, a.y) > 120;
      p.intent.faceBall = true;
    }
    return;
  }

  const ownerTeam = ball.owner ? ball.owner.team : null;
  const homeRank = rankByBallDistance(state, 'home');
  const awayRank = rankByBallDistance(state, 'away');
  const ranks = { home: homeRank, away: awayRank };

  for (const p of state.players) {
    if (p.isGK || p.id === controlledId) continue;
    const anchor = shiftedAnchor(state, p);
    const dir = TEAMS[p.team].attackDir;
    const rank = ranks[p.team].indexOf(p);
    p.intent.faceBall = true;

    // The intended receiver runs to meet the pass.
    if (!ball.owner && ball.intended === p) {
      p.intent.x = ball.x + ball.vx * 0.12;
      p.intent.y = ball.y + ball.vy * 0.12;
      p.intent.sprint = true;
      continue;
    }

    if (ball.owner === p) {
      carrierDecision(state, p, dt);
      continue;
    }

    if (ownerTeam === p.team) {
      // Attacking shape: the nearest teammate makes a support run ahead of the
      // ball; the rest hold the shifted formation and spread wide.
      if (rank === 1) {
        p.intent.x = clamp(ball.x + dir * 150, PITCH.x0 + 20, PITCH.x1 - 20);
        p.intent.y = clamp(ball.y + (p.homeY < CENTER.y ? -95 : 95), PITCH.y0 + 20, PITCH.y1 - 20);
        p.intent.sprint = true;
      } else {
        p.intent.x = anchor.x + dir * 40;
        p.intent.y = anchor.y;
        p.intent.sprint = dist(p.x, p.y, anchor.x, anchor.y) > 150;
      }
      continue;
    }

    if (ownerTeam && ownerTeam !== p.team) {
      // Defending: nearest presses the carrier, second contains goal-side,
      // the rest drop toward their anchors pulled to the ball side.
      const carrier = ball.owner;
      const pressBoost = p.team === 'home' && state.pressCallT > 0 ? 1 : 0;
      if (rank === 0 || (rank === 1 && pressBoost)) {
        p.intent.x = carrier.x + carrier.vx * 0.18;
        p.intent.y = carrier.y + carrier.vy * 0.18;
        p.intent.sprint = true;
        // Tackle attempts are decisions, not reflexes: at most one try per
        // decision tick, so a presser must time the poke or commit to a slide.
        p.decideT -= dt;
        if (p.decideT <= 0) {
          const d = dist(p.x, p.y, ball.x, ball.y);
          const slideChance = p.team === 'away' ? diff.press : 0.85;
          if (d < 30) {
            doTackle(state, p, false);
            p.decideT = 0.45;
          } else if (d < 64 && d > 34 && state.rng.chance(0.35 * slideChance)) {
            doTackle(state, p, true);
            p.decideT = 0.7;
          } else {
            p.decideT = 0.12;
          }
        }
      } else if (rank === 1) {
        const gx = goalX(p.team);
        p.intent.x = (carrier.x + gx) / 2;
        p.intent.y = (carrier.y + CENTER.y) / 2;
        p.intent.sprint = dist(p.x, p.y, p.intent.x, p.intent.y) > 90;
      } else {
        p.intent.x = anchor.x - dir * 30;
        p.intent.y = anchor.y + (ball.y - CENTER.y) * 0.12;
        p.intent.sprint = false;
      }
      continue;
    }

    // Loose ball: nearest from each side contests it, others take shape.
    if (rank === 0) {
      p.intent.x = ball.x + ball.vx * 0.15;
      p.intent.y = ball.y + ball.vy * 0.15;
      p.intent.sprint = true;
    } else {
      p.intent.x = anchor.x;
      p.intent.y = anchor.y;
      p.intent.sprint = dist(p.x, p.y, anchor.x, anchor.y) > 160;
    }
  }
}
