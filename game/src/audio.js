export function createMatchAudio() {
  let ctx = null;
  let enabled = true;
  let crowdGain = null;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      startCrowdAmbience();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startCrowdAmbience() {
    if (!ctx) return;
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = ((i * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff * 2 - 1;
      last = (last + 0.04 * white) / 1.04;
      data[i] = last * 1.8;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 0.75;

    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.045;

    noise.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(ctx.destination);
    noise.start();
  }

  function playKick(power = 0.5) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(140 + power * 95, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.11);

    gain.gain.setValueAtTime(0.18 + power * 0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  function playWhistle(longBlast = false) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const dur = longBlast ? 0.52 : 0.22;

    const osc = audio.createOscillator();
    const lfo = audio.createOscillator();
    const lfoGain = audio.createGain();
    const gain = audio.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(2860, now);
    lfo.frequency.value = 34;
    lfoGain.gain.value = 95;
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.03);
    gain.gain.setValueAtTime(0.11, now + dur - 0.05);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  function playPostClang() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.28);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  function playGoalRoar() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;

    if (crowdGain) {
      crowdGain.gain.cancelScheduledValues(now);
      crowdGain.gain.setValueAtTime(0.05, now);
      crowdGain.gain.linearRampToValueAtTime(0.32, now + 0.25);
      crowdGain.gain.exponentialRampToValueAtTime(0.05, now + 3.0);
    }

    // Celebratory stadium horn chord
    const freqs = [220, 277.18, 329.63, 440];
    freqs.forEach((f, idx) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.03);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.045, now + 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.3);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now);
      osc.stop(now + 1.35);
    });
  }

  function playStadiumIntroSwell() {
    const audio = ensureContext();
    if (!audio || !crowdGain) return;
    const now = audio.currentTime;
    crowdGain.gain.cancelScheduledValues(now);
    crowdGain.gain.setValueAtTime(0.04, now);
    crowdGain.gain.linearRampToValueAtTime(0.22, now + 1.8);
    crowdGain.gain.exponentialRampToValueAtTime(0.06, now + 5.5);
  }

  function playFinalWhistle() {
    // Authentic triple full-time referee whistle (short - short - long)
    playWhistle(false);
    setTimeout(() => playWhistle(false), 320);
    setTimeout(() => playWhistle(true), 660);
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (crowdGain && ctx) {
      crowdGain.gain.setValueAtTime(enabled ? 0.045 : 0, ctx.currentTime);
    }
  }

  function isEnabled() {
    return enabled;
  }

  return {
    ensureContext,
    playKick,
    playWhistle,
    playFinalWhistle,
    playStadiumIntroSwell,
    playPostClang,
    playGoalRoar,
    setEnabled,
    isEnabled,
  };
}
