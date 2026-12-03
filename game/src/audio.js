// All sound is synthesised with WebAudio — no audio files, no network.
// An engine hum whose pitch follows the player's speed, a nitro whoosh, a
// lap chime and a finish fanfare. The context is created on the first user
// gesture (browsers refuse sound before one); shot scenes stay silent.

export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let muted = false;
  let lastNitroAt = -10;

  function ensure() {
    if (context !== null) return true;
    try {
      const Ctor = window.AudioContext ?? window.webkitAudioContext;
      if (Ctor === undefined) return false;
      context = new Ctor();
      engineOsc = context.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain = context.createGain();
      engineGain.gain.value = 0;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 900;
      engineOsc.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(context.destination);
      engineOsc.start();
      return true;
    } catch {
      return false;
    }
  }

  function note(freq, at, dur, type, vol) {
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(vol, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, at + dur);
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start(at);
    osc.stop(at + dur + 0.05);
  }

  return {
    /** Call from a user gesture (start key, click) so sound is allowed. */
    unlock() {
      if (ensure() && context.state === 'suspended') void context.resume();
    },
    /** Engine hum follows speed 0..1; silent when muted or not started. */
    engine(speed01, racing) {
      if (context === null || engineGain === null) return;
      const target = muted || !racing ? 0 : 0.035 + speed01 * 0.05;
      engineGain.gain.setTargetAtTime(target, context.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + speed01 * 165, context.currentTime, 0.06);
    },
    nitro(now) {
      if (context === null || muted) return;
      if (now - lastNitroAt < 0.9) return;
      lastNitroAt = now;
      const dur = 0.55;
      const buffer = context.createBuffer(1, Math.floor(context.sampleRate * dur), context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      const src = context.createBufferSource();
      src.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(500, context.currentTime);
      filter.frequency.exponentialRampToValueAtTime(3200, context.currentTime + dur);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.22, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + dur);
      src.connect(filter);
      filter.connect(gain);
      gain.connect(context.destination);
      src.start();
    },
    lap() {
      if (context === null || muted) return;
      const at = context.currentTime;
      note(660, at, 0.16, 'sine', 0.16);
      note(880, at + 0.12, 0.22, 'sine', 0.16);
    },
    finish() {
      if (context === null || muted) return;
      const at = context.currentTime;
      note(523, at, 0.2, 'triangle', 0.18);
      note(659, at + 0.16, 0.2, 'triangle', 0.18);
      note(784, at + 0.32, 0.34, 'triangle', 0.2);
    },
    click() {
      if (context === null || muted) return;
      note(440, context.currentTime, 0.07, 'square', 0.06);
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
