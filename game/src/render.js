// Canvas rendering: striped pitch with full markings, goals with nets, crowd
// stands, two numbered teams, a rotating ball with height, and match effects.
// Everything is drawn from state each frame; the DOM carries the HUD text.

import { CENTER, GOAL, PITCH, PLAYER_R, TEAMS, VIEW, clamp } from './config.js';
import { makeRng } from './random.js';

// Fixed crowd: rows of coloured dots in the stands above and below the pitch.
const crowd = (() => {
  const rng = makeRng(987654);
  const dots = [];
  const palette = ['#d9d9d9', '#f5b81e', '#17a2a8', '#e5484d', '#7c5cd6', '#f2f2f2', '#3a6ea5'];
  for (let row = 0; row < 2; row += 1) {
    for (let x = 14; x < VIEW.width - 10; x += 11) {
      dots.push({ x: x + rng.range(-2, 2), y: 8 + row * 11 + rng.range(-1, 1), c: palette[Math.floor(rng.next() * palette.length)], ph: rng.range(0, 6) });
      dots.push({ x: x + rng.range(-2, 2), y: VIEW.height - 18 + row * 11 + rng.range(-1, 1), c: palette[Math.floor(rng.next() * palette.length)], ph: rng.range(0, 6) });
    }
  }
  return dots;
})();

function drawStands(ctx, state) {
  ctx.fillStyle = '#14202e';
  ctx.fillRect(0, 0, VIEW.width, 30);
  ctx.fillRect(0, VIEW.height - 30, VIEW.width, 30);
  const excited = state.phase === 'goal';
  for (const d of crowd) {
    const bounce = excited ? Math.abs(Math.sin(state.time * 9 + d.ph)) * 3 : Math.sin(state.time * 1.4 + d.ph) * 0.7;
    ctx.fillStyle = d.c;
    ctx.beginPath();
    ctx.arc(d.x, d.y - bounce, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ad boards between stands and pitch.
  ctx.fillStyle = '#0d3b4c';
  ctx.fillRect(0, 30, VIEW.width, 8);
  ctx.fillRect(0, VIEW.height - 38, VIEW.width, 8);
  ctx.fillStyle = '#ffd94d';
  ctx.font = 'bold 7px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (let x = 90; x < VIEW.width; x += 210) {
    ctx.fillText('GOLDEN BOOT FC', x, 36.5);
    ctx.fillText('RIVER CITY', x + 105, VIEW.height - 32);
  }
}

function drawPitch(ctx) {
  // Apron around the lines.
  ctx.fillStyle = '#2c7a3f';
  ctx.fillRect(0, 38, VIEW.width, VIEW.height - 76);

  // Mowing stripes across the playing surface.
  const stripes = 12;
  const w = (PITCH.x1 - PITCH.x0) / stripes;
  for (let i = 0; i < stripes; i += 1) {
    ctx.fillStyle = i % 2 === 0 ? '#3f9e4d' : '#379145';
    ctx.fillRect(PITCH.x0 + i * w, PITCH.y0, w + 1, PITCH.y1 - PITCH.y0);
  }
  // Goal aprons.
  ctx.fillStyle = '#379145';
  ctx.fillRect(PITCH.x0 - GOAL.depth, CENTER.y - GOAL.half - 14, GOAL.depth, GOAL.half * 2 + 28);
  ctx.fillRect(PITCH.x1, CENTER.y - GOAL.half - 14, GOAL.depth, GOAL.half * 2 + 28);

  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(PITCH.x0, PITCH.y0, PITCH.x1 - PITCH.x0, PITCH.y1 - PITCH.y0);

  // Halfway line and centre circle.
  ctx.beginPath();
  ctx.moveTo(CENTER.x, PITCH.y0);
  ctx.lineTo(CENTER.x, PITCH.y1);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 72, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(CENTER.x, CENTER.y, 3.4, 0, Math.PI * 2);
  ctx.fill();

  drawBoxes(ctx, PITCH.x0, 1);
  drawBoxes(ctx, PITCH.x1, -1);

  // Corner arcs.
  for (const [cx, cy, a0] of [
    [PITCH.x0, PITCH.y0, 0], [PITCH.x1, PITCH.y0, Math.PI / 2],
    [PITCH.x1, PITCH.y1, Math.PI], [PITCH.x0, PITCH.y1, Math.PI * 1.5],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 12, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }
}

function drawBoxes(ctx, lineX, dir) {
  const boxDepth = 152;
  const boxHalf = 162;
  const sixDepth = 58;
  const sixHalf = 86;
  ctx.strokeRect(
    dir > 0 ? lineX : lineX - boxDepth,
    CENTER.y - boxHalf,
    boxDepth,
    boxHalf * 2,
  );
  ctx.strokeRect(
    dir > 0 ? lineX : lineX - sixDepth,
    CENTER.y - sixHalf,
    sixDepth,
    sixHalf * 2,
  );
  // Penalty spot and arc.
  const spotX = lineX + dir * 104;
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.beginPath();
  ctx.arc(spotX, CENTER.y, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  if (dir > 0) ctx.arc(spotX, CENTER.y, 62, -0.93, 0.93);
  else ctx.arc(spotX, CENTER.y, 62, Math.PI - 0.93, Math.PI + 0.93);
  ctx.stroke();
}

function drawGoal(ctx, lineX, dir) {
  const top = CENTER.y - GOAL.half;
  const bottom = CENTER.y + GOAL.half;
  const backX = lineX + dir * GOAL.depth;
  // Net: pale box with crosshatch.
  ctx.fillStyle = 'rgba(240,248,255,0.24)';
  ctx.fillRect(Math.min(lineX, backX), top, GOAL.depth, GOAL.half * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1;
  for (let i = 1; i < 4; i += 1) {
    const x = lineX + dir * (GOAL.depth / 4) * i;
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
  }
  for (let y = top + 10; y < bottom; y += 12) {
    ctx.beginPath();
    ctx.moveTo(lineX, y);
    ctx.lineTo(backX, y);
    ctx.stroke();
  }
  // Frame and posts.
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.4;
  ctx.strokeRect(Math.min(lineX, backX), top, GOAL.depth, GOAL.half * 2);
  ctx.fillStyle = '#ffffff';
  for (const py of [top, bottom]) {
    ctx.beginPath();
    ctx.arc(lineX, py, GOAL.postR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#cfd8dc';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function drawPlayer(ctx, state, p) {
  const kit = TEAMS[p.team];
  const shirt = p.isGK ? kit.keeper : kit.shirt;
  const controlled = p.id === state.controlledId && state.phase === 'play';
  const sliding = p.slideT > 0;
  const hop = state.phase === 'goal' && state.scorer === p ? Math.abs(Math.sin(p.runPhase)) * 6 : 0;
  const bob = Math.sin(p.runPhase) * 1.2;

  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x + 3, p.y + PLAYER_R + 2, PLAYER_R * 0.95, PLAYER_R * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y - hop + bob * 0.3);
  if (sliding) ctx.rotate(Math.atan2(p.vy, p.vx));
  // A diving keeper stretches toward the ball.
  const diving = p.isGK && p.diveT > 0;
  if (diving) {
    ctx.rotate(p.diveVy < 0 ? -0.85 : 0.85);
    ctx.scale(1.55, 0.72);
  }

  // Controlled marker ring.
  if (controlled) {
    const pulse = 1 + Math.sin(state.time * 6) * 0.08;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, (PLAYER_R + 5) * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-5, -PLAYER_R - 13);
    ctx.lineTo(5, -PLAYER_R - 13);
    ctx.lineTo(0, -PLAYER_R - 6);
    ctx.closePath();
    ctx.fill();
  }

  // Legs hint: two small boots that alternate while running.
  const legSwing = Math.sin(p.runPhase) * 4;
  ctx.fillStyle = kit.shorts;
  ctx.beginPath();
  ctx.arc(-4 + legSwing * 0.4, PLAYER_R - 1, 3.4, 0, Math.PI * 2);
  ctx.arc(4 - legSwing * 0.4, PLAYER_R - 1, 3.4, 0, Math.PI * 2);
  ctx.fill();

  // Body: kit circle with a chest stripe and the shirt number.
  const body = ctx.createRadialGradient(-3, -4, 2, 0, 0, PLAYER_R + 2);
  body.addColorStop(0, shirt);
  body.addColorStop(1, p.isGK ? shirt : kit.shirtDark);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.strokeStyle = kit.trim;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, PLAYER_R - 2.6, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();

  ctx.fillStyle = p.team === 'home' && !p.isGK ? '#1c1c22' : '#ffffff';
  ctx.font = 'bold 10px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.num), 0, 0.5);

  // Facing tick.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(p.faceX * (PLAYER_R - 3), p.faceY * (PLAYER_R - 3));
  ctx.lineTo(p.faceX * (PLAYER_R + 2), p.faceY * (PLAYER_R + 2));
  ctx.stroke();
  ctx.restore();

  // Ball carrier glow.
  if (state.ball.owner === p) {
    ctx.strokeStyle = 'rgba(255,217,77,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, PLAYER_R + 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawBall(ctx, state) {
  const ball = state.ball;
  const scale = 1 + ball.z / 90;
  // Trail on fast shots.
  const speed = Math.hypot(ball.vx, ball.vy);
  if (!ball.owner && speed > 380) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ball.x - ball.vx * 0.045, ball.y - ball.vy * 0.045 - ball.z * 0.35);
    ctx.lineTo(ball.x, ball.y - ball.z * 0.35);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(ball.x + 2 + ball.z * 0.12, ball.y + 5, 7 * scale, 3.2 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  const by = ball.y - ball.z * 0.35;
  ctx.save();
  ctx.translate(ball.x, by);
  ctx.scale(scale, scale);
  ctx.rotate(ball.spin);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#9aa5ad';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#1c1c22';
  ctx.beginPath();
  ctx.arc(0, 0, 2.6, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 5; i += 1) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 5.2, Math.sin(a) * 5.2, 1.7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawEffects(ctx, state, input) {
  for (const pt of state.particles) {
    const fade = 1 - pt.t / pt.life;
    if (pt.kind === 'confetti') {
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.globalAlpha = fade;
      ctx.fillStyle = pt.color;
      ctx.fillRect(-pt.size / 2, -pt.size / 4, pt.size, pt.size / 2);
      ctx.restore();
    } else {
      ctx.globalAlpha = fade * 0.5;
      ctx.fillStyle = '#e8f5e9';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size * (1 + pt.t * 2), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Aim arrow and charge arc for the controlled player.
  const me = state.players.find((p) => p.id === state.controlledId);
  if (me && state.ball.owner === me && state.phase === 'play') {
    if (input && input.aimActive) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(state.ball.x, state.ball.y);
      ctx.lineTo(input.aimX, input.aimY);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (state.charging) {
      ctx.strokeStyle = state.power > 0.85 ? '#e5484d' : '#ffd94d';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(me.x, me.y, PLAYER_R + 11, -Math.PI / 2, -Math.PI / 2 + state.power * Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawMatch(ctx, state, input) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  drawStands(ctx, state);
  drawPitch(ctx);
  drawGoal(ctx, PITCH.x0, -1);
  drawGoal(ctx, PITCH.x1, 1);

  const sorted = [...state.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, state, p);
  drawBall(ctx, state);
  drawEffects(ctx, state, input);

  // Soft vignette so the pitch reads at a glance when shrunk.
  const grad = ctx.createRadialGradient(CENTER.x, CENTER.y, 380, CENTER.x, CENTER.y, 780);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

export { clamp };
