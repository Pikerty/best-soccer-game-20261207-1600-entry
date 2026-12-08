// Procedural WebAudio sounds: kick thump, referee whistle, post clang,
// tackle scuff and a crowd that swells when the ball crosses the line.
// No audio files; everything is synthesized. Created lazily on first input.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    startCrowd();
    return true;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function startCrowd() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(3);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.4;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.015;
    src.connect(filter).connect(crowdGain).connect(master);
    src.start();
  }

  function burst({ freq = 160, type = 'sine', dur = 0.12, gain = 0.4, slide = 0.4 }) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseHit({ dur = 0.15, gain = 0.25, freq = 1200, type = 'lowpass' }) {
    if (!ensure()) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(dur + 0.05);
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(filter).connect(g).connect(master);
    src.start(t);
  }

  function whistle(blasts = 1) {
    if (!ensure()) return;
    for (let i = 0; i < blasts; i += 1) {
      const t = ctx.currentTime + i * 0.22;
      const osc = ctx.createOscillator();
      osc.type = 'square';
      osc.frequency.value = 2350;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 38;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 260;
      lfo.connect(lfoGain).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      g.gain.setValueAtTime(0.12, t + 0.13);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.17);
      osc.connect(g).connect(master);
      osc.start(t);
      osc.stop(t + 0.2);
      lfo.start(t);
      lfo.stop(t + 0.2);
    }
  }

  function crowdSwell(big = false) {
    if (!ensure() || !crowdGain) return;
    const t = ctx.currentTime;
    const peak = big ? 0.22 : 0.09;
    crowdGain.gain.cancelScheduledValues(t);
    crowdGain.gain.setValueAtTime(Math.max(crowdGain.gain.value, 0.015), t);
    crowdGain.gain.exponentialRampToValueAtTime(peak, t + 0.25);
    crowdGain.gain.exponentialRampToValueAtTime(0.015, t + (big ? 2.6 : 1.2));
  }

  return {
    unlock() {
      ensure();
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    play(event) {
      switch (event) {
        case 'kick':
          burst({ freq: 150, dur: 0.09, gain: 0.35 });
          noiseHit({ dur: 0.05, gain: 0.1, freq: 700 });
          break;
        case 'pass':
          burst({ freq: 190, dur: 0.07, gain: 0.22 });
          break;
        case 'shoot':
          burst({ freq: 120, dur: 0.14, gain: 0.5, slide: 0.3 });
          noiseHit({ dur: 0.08, gain: 0.16, freq: 900 });
          break;
        case 'post':
          burst({ freq: 1180, type: 'triangle', dur: 0.3, gain: 0.22, slide: 0.92 });
          burst({ freq: 1760, type: 'sine', dur: 0.22, gain: 0.1, slide: 0.95 });
          break;
        case 'save':
          noiseHit({ dur: 0.12, gain: 0.3, freq: 500 });
          crowdSwell(false);
          break;
        case 'tackle':
          noiseHit({ dur: 0.1, gain: 0.22, freq: 400 });
          break;
        case 'whistle':
          whistle(1);
          break;
        case 'whistle2':
          whistle(2);
          break;
        case 'whistle3':
          whistle(3);
          break;
        case 'goal':
          crowdSwell(true);
          whistle(1);
          break;
        case 'bounce':
          burst({ freq: 220, dur: 0.05, gain: 0.08 });
          break;
        default:
          break;
      }
    },
  };
}
