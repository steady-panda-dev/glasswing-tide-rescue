// Procedural sound: engine, wind, sea, chimes, alarms and a soft harbour tune.
// No audio files — every voice is an oscillator or filtered noise, made here.

export function createAudio() {
  let ctx = null, master = null, engine = null, wind = null, muted = false;
  let musicTimer = 0, noteIndex = 0;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.8;
    master.connect(ctx.destination);

    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    const engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420;
    const oscA = ctx.createOscillator(); oscA.type = 'sawtooth'; oscA.frequency.value = 62;
    const oscB = ctx.createOscillator(); oscB.type = 'square'; oscB.frequency.value = 31;
    const subGain = ctx.createGain(); subGain.gain.value = 0.5;
    oscA.connect(engineFilter); oscB.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    oscA.start(); oscB.start();
    engine = { oscA, oscB, gain: engineGain, filter: engineFilter };

    // Wind and sea: looped noise, band-passed, level follows airspeed.
    const noise = makeNoise(ctx);
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.6;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    wind = { gain: windGain, filter: windFilter };
    return true;
  }

  function makeNoise(audioCtx) {
    const length = audioCtx.sampleRate * 2;
    const buffer = audioCtx.createBuffer(1, length, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.04 * white) / 1.04;      // brown-ish, sea-like
      data[i] = last * 3.2;
    }
    const source = audioCtx.createBufferSource();
    source.buffer = buffer; source.loop = true; source.start();
    return source;
  }

  function tone(freq, dur, type = 'sine', gain = 0.16, slideTo = null, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, freq, gain = 0.2, delay = 0) {
    if (!ctx || muted) return;
    const t0 = ctx.currentTime + delay;
    const source = makeNoise(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    source.connect(filter); filter.connect(g); g.connect(master);
    source.stop(t0 + dur + 0.05);
  }

  // A slow harbour arpeggio in D major pentatonic, quiet under the engine.
  const TUNE = [293.7, 370.0, 440.0, 554.4, 440.0, 370.0, 329.6, 440.0,
    293.7, 370.0, 493.9, 587.3, 554.4, 440.0, 370.0, 329.6];

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.8;
      return muted;
    },
    // Per-frame: engine and wind follow the plane; music ticks along.
    update(plane, flying, dt) {
      if (!ctx) return;
      const t = ctx.currentTime;
      const engineLevel = flying ? 0.028 + plane.throttle * 0.075 : 0;
      engine.gain.gain.setTargetAtTime(engineLevel, t, 0.12);
      const rpm = 52 + plane.throttle * 74 + plane.speed * 0.16;
      engine.oscA.frequency.setTargetAtTime(rpm, t, 0.1);
      engine.oscB.frequency.setTargetAtTime(rpm / 2, t, 0.1);
      engine.filter.frequency.setTargetAtTime(320 + plane.throttle * 720, t, 0.15);
      const windLevel = flying ? Math.min(0.16, plane.speed / 900) : 0.012;
      wind.gain.gain.setTargetAtTime(windLevel, t, 0.2);
      wind.filter.frequency.setTargetAtTime(480 + plane.speed * 7, t, 0.2);

      musicTimer -= dt;
      if (musicTimer <= 0 && !muted) {
        musicTimer = 0.62;
        const note = TUNE[noteIndex % TUNE.length];
        noteIndex += 1;
        tone(note, 1.5, 'triangle', flying ? 0.035 : 0.055);
        if (noteIndex % 4 === 0) tone(note / 2, 2.4, 'sine', 0.045);
      }
    },
    ring(combo) {
      const base = 660 * Math.pow(1.059, Math.min(combo, 8));
      tone(base, 0.5, 'sine', 0.2);
      tone(base * 1.5, 0.7, 'sine', 0.14, null, 0.07);
    },
    drop() { tone(520, 0.45, 'sine', 0.12, 180); },
    podLanded(good) {
      if (good) { tone(784, 0.4, 'triangle', 0.18); tone(1046, 0.6, 'triangle', 0.16, null, 0.1); }
      else noiseBurst(0.5, 700, 0.16);
    },
    winchTick(progress) { tone(520 + progress * 420, 0.12, 'sine', 0.07); },
    rescued() {
      [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.55, 'triangle', 0.17, null, i * 0.11));
    },
    stall() { tone(196, 0.34, 'square', 0.07); tone(196, 0.34, 'square', 0.07, null, 0.4); },
    scrape() { noiseBurst(0.3, 2400, 0.12); },
    touchdown(kind) {
      if (kind === 'crash') { noiseBurst(1.1, 320, 0.42); tone(70, 1.0, 'sine', 0.3, 38); }
      else if (kind === 'hard') { noiseBurst(0.5, 600, 0.3); tone(110, 0.5, 'sine', 0.2, 60); }
      else { noiseBurst(0.35, 900, 0.14); tone(392, 0.5, 'triangle', 0.12, null, 0.08); }
    },
    splash() { noiseBurst(0.8, 1100, 0.2); },
    click() { tone(880, 0.08, 'triangle', 0.08); },
    fanfare(grade) {
      const scale = grade === 'S' || grade === 'A' ? [523, 659, 784, 1046, 1318] : [440, 554, 659, 880];
      scale.forEach((f, i) => tone(f, 0.8, 'triangle', 0.16, null, i * 0.13));
    },
    fail() { tone(330, 0.7, 'triangle', 0.14, 220); tone(220, 1.0, 'triangle', 0.12, 147, 0.35); },
  };
}
