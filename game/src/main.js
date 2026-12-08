// Golden Boot FC boot: fixed-step loop, HUD wiring, menu and full-time
// overlays, screenshot-scene staging, and a small debug handle for playtests.

import { PHASE, STEP, TEAMS, formatClock } from './config.js';
import { createInput, consumeEdges } from './input.js';
import { makeRng, seedFromQuery } from './random.js';
import {
  controlledPlayer, createState, possessionPct, startMatch, stepMatch, winnerText,
} from './world.js';
import { drawMatch } from './render.js';
import { stageShot } from './shots.js';
import { createAudio } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const rng = makeRng(seedFromQuery(params));
const state = createState(rng);
const audio = createAudio();

const canvas = document.getElementById('pitch');
const ctx = canvas.getContext('2d');
const input = createInput(canvas);

const el = {
  scoreHome: document.getElementById('score-home'),
  scoreAway: document.getElementById('score-away'),
  clock: document.getElementById('clock'),
  phaseLabel: document.getElementById('phase-label'),
  staminaFill: document.getElementById('stamina-fill'),
  powerFill: document.getElementById('power-fill'),
  powerWrap: document.getElementById('power-wrap'),
  banner: document.getElementById('banner'),
  bannerText: document.getElementById('banner-text'),
  bannerSub: document.getElementById('banner-sub'),
  menu: document.getElementById('menu'),
  fulltime: document.getElementById('fulltime'),
  paused: document.getElementById('paused'),
  finalScore: document.getElementById('final-score'),
  finalWinner: document.getElementById('final-winner'),
  finalStats: document.getElementById('final-stats'),
  muteLabel: document.getElementById('mute-label'),
  diffLabel: document.getElementById('diff-label'),
};

let selectedDifficulty = 2;
let lastBannerText = '';

function setDifficulty(d) {
  selectedDifficulty = d;
  state.difficulty = d;
  document.querySelectorAll('[data-diff]').forEach((btn) => {
    btn.classList.toggle('selected', Number(btn.dataset.diff) === d);
  });
  el.diffLabel.textContent = ['Amateur', 'Pro', 'Legend'][d - 1];
}

document.querySelectorAll('[data-diff]').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.unlock();
    setDifficulty(Number(btn.dataset.diff));
  });
});

function kickOff() {
  audio.unlock();
  startMatch(state, selectedDifficulty);
}

document.getElementById('kickoff-btn').addEventListener('click', kickOff);
document.getElementById('rematch-btn').addEventListener('click', kickOff);
document.getElementById('resume-btn').addEventListener('click', () => {
  state.paused = false;
});

function syncHud() {
  el.scoreHome.textContent = String(state.score.home);
  el.scoreAway.textContent = String(state.score.away);
  el.clock.textContent = formatClock(state.clock);
  const labels = {
    [PHASE.MENU]: 'MENU',
    [PHASE.KICKOFF]: 'KICK OFF',
    [PHASE.PLAY]: 'PLAY',
    [PHASE.GOAL]: 'GOAL',
    [PHASE.RESTART]: 'RESTART',
    [PHASE.FULLTIME]: 'FULL TIME',
  };
  el.phaseLabel.textContent = state.paused ? 'PAUSED' : labels[state.phase];

  const me = controlledPlayer(state);
  el.staminaFill.style.width = `${Math.round((me ? me.stamina : 1) * 100)}%`;
  el.staminaFill.style.background = me && me.stamina < 0.25 ? '#e5484d' : '#ffd94d';
  const showPower = state.charging || state.power > 0;
  el.powerWrap.classList.toggle('active', showPower);
  el.powerFill.style.width = `${Math.round(state.power * 100)}%`;
  el.powerFill.style.background = state.power > 0.85 ? '#e5484d' : '#ffd94d';

  if (state.banner.t > 0 && state.banner.text) {
    if (state.banner.text !== lastBannerText) {
      el.bannerText.textContent = state.banner.text;
      el.bannerSub.textContent = state.banner.sub;
      el.banner.classList.remove('pop');
      void el.banner.offsetWidth;
      el.banner.classList.add('pop');
      lastBannerText = state.banner.text;
    }
    el.banner.classList.add('show');
  } else {
    el.banner.classList.remove('show');
    lastBannerText = '';
  }

  el.menu.classList.toggle('show', state.phase === PHASE.MENU);
  el.fulltime.classList.toggle('show', state.phase === PHASE.FULLTIME);
  el.paused.classList.toggle('show', state.paused && state.phase === PHASE.PLAY);
  if (state.phase === PHASE.FULLTIME) {
    el.finalScore.textContent = `${TEAMS.home.short} ${state.score.home} – ${state.score.away} ${TEAMS.away.short}`;
    el.finalWinner.textContent = winnerText(state);
    const poss = possessionPct(state);
    el.finalStats.textContent = `Shots ${state.stats.shotsHome}–${state.stats.shotsAway} · Possession ${poss.home}%–${poss.away}%`;
  }
}

function handleMetaKeys() {
  if (input.anyKey) audio.unlock();
  if (input.mutePressed) {
    const muted = audio.toggleMute();
    state.muted = muted;
    el.muteLabel.textContent = muted ? 'Sound: OFF (M)' : 'Sound: ON (M)';
  }
  if (state.phase === PHASE.MENU) {
    if (input.confirmPressed) kickOff();
    return;
  }
  if (state.phase === PHASE.FULLTIME) {
    if (input.confirmPressed || input.restartPressed) kickOff();
    return;
  }
  if (input.pausePressed) state.paused = !state.paused;
  if (input.restartPressed) kickOff();
}

function drainEvents() {
  for (const ev of state.events) audio.play(ev);
  state.events = [];
}

if (shotName) {
  stageShot(shotName, state);
  setDifficulty(2);
} else {
  setDifficulty(2);
}

let accumulator = 0;
let lastTs = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(0.1, (now - lastTs) / 1000);
  lastTs = now;

  handleMetaKeys();

  if (!state.frozen && !state.paused) {
    accumulator += elapsed;
    let guard = 0;
    while (accumulator >= STEP && guard < 6) {
      stepMatch(state, STEP, input);
      consumeEdges(input);
      accumulator -= STEP;
      guard += 1;
    }
    if (guard >= 6) accumulator = 0;
  } else {
    consumeEdges(input);
  }

  drainEvents();
  drawMatch(ctx, state, input);
  syncHud();
}

requestAnimationFrame(frame);

// Debug handle used only by the automated playtest; harmless in normal play.
window.__game = {
  state,
  input,
  start(difficulty = 2) {
    setDifficulty(difficulty);
    kickOff();
  },
  fastForward(seconds) {
    const neutral = {
      moveX: 0, moveY: 0, sprint: false, shootHeld: false,
      passPressed: false, shootReleased: false, tacklePressed: false,
      switchPressed: false, pausePressed: false, restartPressed: false,
      mutePressed: false, confirmPressed: false, aimActive: false, anyKey: false,
    };
    const steps = Math.floor(seconds / STEP);
    for (let i = 0; i < steps; i += 1) stepMatch(state, STEP, neutral);
    drainEvents();
    drawMatch(ctx, state, input);
    syncHud();
  },
  forceGoal(side) {
    const scorer = state.players.find((p) => p.team === side && p.num === 9);
    const keeper = state.players.find((p) => p.team !== side && p.isGK);
    keeper.y = 185;
    keeper.diveT = 0;
    state.phase = PHASE.PLAY;
    scorer.x = side === 'home' ? 1172 : 108;
    scorer.y = 300;
    state.ball.x = side === 'home' ? 1204 : 76;
    state.ball.y = 300;
    state.ball.owner = null;
    state.ball.shotBy = scorer;
    state.ball.vx = side === 'home' ? 720 : -720;
    state.ball.vy = 0;
    state.ball.z = 2;
    state.ball.freeT = 0.2;
    for (let i = 0; i < 30 && state.phase === PHASE.PLAY; i += 1) {
      stepMatch(state, STEP, { moveX: 0, moveY: 0, sprint: false, shootHeld: false, passPressed: false, shootReleased: false, tacklePressed: false, switchPressed: false, pausePressed: false, restartPressed: false, mutePressed: false, confirmPressed: false, aimActive: false, anyKey: false });
    }
    drainEvents();
    drawMatch(ctx, state, input);
    syncHud();
  },
};
