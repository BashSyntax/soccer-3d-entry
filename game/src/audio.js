export function createMatchAudio() {
  let ctx = null;
  let enabled = true;

  // Multi-layer procedural stadium crowd bus (ambient murmur + cheering swell + stadium roar)
  let ambientGain = null;
  let cheerGain = null;
  let cheerFilter = null;
  let roarGain = null;

  let currentIntensity = 0.22;
  let intensityTier = 'calm'; // 'calm' | 'lively' | 'electric' | 'eruption'
  let lastScheduledIntensity = -1;
  let lastScheduledTier = null;
  let lastAutomationTime = -Infinity;

  function ensureContext() {
    if (!enabled) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      ctx = new AudioCtx();
      startCrowdLayers();
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function makeNoiseBuffer(seconds, pinkness = 0.04, seed = 12345) {
    const bufferSize = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    let s = seed >>> 0;
    for (let i = 0; i < bufferSize; i++) {
      s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
      const white = (s / 0x7fffffff) * 2 - 1;
      last = (last + pinkness * white) / (1 + pinkness);
      data[i] = last * 1.85;
    }
    return buffer;
  }

  function startCrowdLayers() {
    if (!ctx) return;

    // Layer 1: Low-mid stadium ambient bed (always active)
    const ambSrc = ctx.createBufferSource();
    ambSrc.buffer = makeNoiseBuffer(2.5, 0.035, 101);
    ambSrc.loop = true;
    const ambFilter = ctx.createBiquadFilter();
    ambFilter.type = 'bandpass';
    ambFilter.frequency.value = 460;
    ambFilter.Q.value = 0.7;
    ambientGain = ctx.createGain();
    ambientGain.gain.value = 0.045;
    ambSrc.connect(ambFilter);
    ambFilter.connect(ambientGain);
    ambientGain.connect(ctx.destination);
    ambSrc.start();

    // Layer 2: Mid-high crowd cheering / chanting layer (scales with crowd intensity)
    const cheerSrc = ctx.createBufferSource();
    cheerSrc.buffer = makeNoiseBuffer(2.2, 0.08, 303);
    cheerSrc.loop = true;
    cheerFilter = ctx.createBiquadFilter();
    cheerFilter.type = 'bandpass';
    cheerFilter.frequency.value = 1050;
    cheerFilter.Q.value = 1.1;
    cheerGain = ctx.createGain();
    cheerGain.gain.value = 0.01;
    cheerSrc.connect(cheerFilter);
    cheerFilter.connect(cheerGain);
    cheerGain.connect(ctx.destination);
    cheerSrc.start();

    // Layer 3: Peak stadium eruption roar (kicks in above 0.65 intensity)
    const roarSrc = ctx.createBufferSource();
    roarSrc.buffer = makeNoiseBuffer(2.0, 0.12, 707);
    roarSrc.loop = true;
    const roarFilter = ctx.createBiquadFilter();
    roarFilter.type = 'lowpass';
    roarFilter.frequency.value = 1650;
    roarGain = ctx.createGain();
    roarGain.gain.value = 0.0;
    roarSrc.connect(roarFilter);
    roarFilter.connect(roarGain);
    roarGain.connect(ctx.destination);
    roarSrc.start();
  }

  function setCrowdIntensity(level01) {
    const clamped = Math.max(0, Math.min(1, Number(level01) || 0));
    currentIntensity = clamped;
    if (clamped < 0.3) intensityTier = 'calm';
    else if (clamped < 0.58) intensityTier = 'lively';
    else if (clamped < 0.82) intensityTier = 'electric';
    else intensityTier = 'eruption';

    if (!ctx || !enabled) return;
    const now = ctx.currentTime;
    // This is called from the fixed-step game loop (60Hz). Audio automation is
    // perceptually smooth at 10Hz; coalesce tiny changes to avoid queuing four
    // parameter ramps every simulation tick.
    if (now - lastAutomationTime < 0.1
      && Math.abs(clamped - lastScheduledIntensity) < 0.012
      && intensityTier === lastScheduledTier) return;
    lastAutomationTime = now;
    lastScheduledIntensity = clamped;
    lastScheduledTier = intensityTier;
    const ambTarget = 0.035 + clamped * 0.08;
    const cheerTarget = Math.max(0, (clamped - 0.18) * 0.14);
    const roarTarget = Math.max(0, (clamped - 0.58) * 0.24);

    if (ambientGain) ambientGain.gain.setTargetAtTime(ambTarget, now, 0.25);
    if (cheerGain) cheerGain.gain.setTargetAtTime(cheerTarget, now, 0.2);
    if (cheerFilter) cheerFilter.frequency.setTargetAtTime(880 + clamped * 680, now, 0.25);
    if (roarGain) roarGain.gain.setTargetAtTime(roarTarget, now, 0.18);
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

    if (roarGain) {
      roarGain.gain.cancelScheduledValues(now);
      roarGain.gain.setValueAtTime(0.06, now);
      roarGain.gain.linearRampToValueAtTime(0.34, now + 0.22);
      roarGain.gain.exponentialRampToValueAtTime(0.04, now + 3.2);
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

  function playNearMissGasp() {
    const audio = ensureContext();
    if (!audio || !cheerGain) return;
    const now = audio.currentTime;
    cheerGain.gain.cancelScheduledValues(now);
    cheerGain.gain.setValueAtTime(0.03, now);
    cheerGain.gain.linearRampToValueAtTime(0.19, now + 0.12);
    cheerGain.gain.exponentialRampToValueAtTime(0.03, now + 1.15);
  }

  function playSaveCheer(isSpectacular = false) {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    const targetGain = isSpectacular ? roarGain : cheerGain;
    if (targetGain) {
      targetGain.gain.cancelScheduledValues(now);
      targetGain.gain.setValueAtTime(0.04, now);
      targetGain.gain.linearRampToValueAtTime(isSpectacular ? 0.28 : 0.16, now + 0.16);
      targetGain.gain.exponentialRampToValueAtTime(0.03, now + (isSpectacular ? 2.2 : 1.1));
    }
  }

  function playAnnouncementChime() {
    const audio = ensureContext();
    if (!audio) return;
    const now = audio.currentTime;
    // Two-tone stadium PA chime (C5 -> G5)
    [523.25, 783.99].forEach((freq, idx) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.14);
      gain.gain.setValueAtTime(0.001, now + idx * 0.14);
      gain.gain.linearRampToValueAtTime(0.055, now + idx * 0.14 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.14 + 0.34);
      osc.connect(gain);
      gain.connect(audio.destination);
      osc.start(now + idx * 0.14);
      osc.stop(now + idx * 0.14 + 0.36);
    });
  }

  function playStadiumIntroSwell() {
    const audio = ensureContext();
    if (!audio || !cheerGain) return;
    const now = audio.currentTime;
    cheerGain.gain.cancelScheduledValues(now);
    cheerGain.gain.setValueAtTime(0.03, now);
    cheerGain.gain.linearRampToValueAtTime(0.22, now + 1.8);
    cheerGain.gain.exponentialRampToValueAtTime(0.05, now + 5.5);
  }

  function playFinalWhistle() {
    playWhistle(false);
    setTimeout(() => playWhistle(false), 320);
    setTimeout(() => playWhistle(true), 660);
  }

  function setEnabled(flag) {
    enabled = Boolean(flag);
    if (ctx) {
      const now = ctx.currentTime;
      if (ambientGain) ambientGain.gain.setValueAtTime(enabled ? 0.045 : 0, now);
      if (cheerGain) cheerGain.gain.setValueAtTime(enabled ? 0.01 : 0, now);
      if (roarGain) roarGain.gain.setValueAtTime(0, now);
    }
  }

  function isEnabled() {
    return enabled;
  }

  return {
    ensureContext,
    setCrowdIntensity,
    getCrowdIntensity: () => currentIntensity,
    getIntensityTier: () => intensityTier,
    playKick,
    playWhistle,
    playFinalWhistle,
    playStadiumIntroSwell,
    playPostClang,
    playGoalRoar,
    playNearMissGasp,
    playSaveCheer,
    playAnnouncementChime,
    setEnabled,
    isEnabled,
  };
}
