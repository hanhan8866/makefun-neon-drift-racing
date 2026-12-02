// Sound, all synthesised with WebAudio — no audio files. An engine hum whose pitch
// follows speed, a filtered-noise skid, countdown beeps and a finish jingle.
// Everything is created lazily on the first user gesture and guarded, so a headless
// browser or a muted tab never breaks the game.
export function createAudio() {
  let ctx = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let skidSource = null;
  let skidGain = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 700;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter).connect(engineGain).connect(ctx.destination);
      engineOsc.start();
      const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      skidSource = ctx.createBufferSource();
      skidSource.buffer = noise;
      skidSource.loop = true;
      const skidFilter = ctx.createBiquadFilter();
      skidFilter.type = 'bandpass';
      skidFilter.frequency.value = 900;
      skidGain = ctx.createGain();
      skidGain.gain.value = 0;
      skidSource.connect(skidFilter).connect(skidGain).connect(ctx.destination);
      skidSource.start();
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function beep(freq, when, duration, volume) {
    if (!ctx || muted) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, ctx.currentTime + when);
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + when + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + when + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(ctx.currentTime + when);
    osc.stop(ctx.currentTime + when + duration + 0.05);
  }

  return {
    /** Call from any user gesture (key / click) so the context is allowed to start. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    toggleMute() {
      muted = !muted;
      if (engineGain) engineGain.gain.value = 0;
      if (skidGain) skidGain.gain.value = 0;
      return muted;
    },
    get muted() {
      return muted;
    },
    /** Per-frame engine + skid levels from the player's speed and drift state. */
    update(speedRatio, drifting, racing) {
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      const target = racing ? 0.045 + speedRatio * 0.05 : 0;
      engineGain.gain.setTargetAtTime(target, t, 0.08);
      engineOsc.frequency.setTargetAtTime(58 + speedRatio * 175, t, 0.08);
      engineFilter.frequency.setTargetAtTime(500 + speedRatio * 1400, t, 0.1);
      skidGain.gain.setTargetAtTime(drifting && racing ? 0.05 : 0, t, 0.06);
    },
    countBeep(final) {
      if (!ensure()) return;
      beep(final ? 880 : 440, 0, final ? 0.5 : 0.16, 0.18);
    },
    finishJingle() {
      if (!ensure()) return;
      [523, 659, 784, 1047].forEach((freq, i) => beep(freq, i * 0.13, 0.32, 0.16));
    },
  };
}
