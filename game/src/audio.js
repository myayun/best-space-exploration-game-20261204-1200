// Tiny synthesized sound: no audio files, just WebAudio oscillators. A scan that answers, a
// discovery that lands, a warning when the tank runs dry. Created on the first input (browsers
// require a gesture), silent until then, and M mutes it.

export function createAudio() {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      return true;
    } catch {
      return false;
    }
  }

  function tone(freq, seconds, type, gain, when) {
    if (muted || !ensure()) return;
    const t0 = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    amp.gain.setValueAtTime(gain || 0.08, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds);
  }

  return {
    unlock() { if (ensure() && ctx.state === 'suspended') ctx.resume(); },
    toggleMute() { muted = !muted; return muted; },
    scanStart() { tone(520, 0.18, 'sine', 0.06); tone(780, 0.22, 'sine', 0.05, 0.08); },
    discovery() { tone(660, 0.16, 'triangle', 0.09); tone(880, 0.2, 'triangle', 0.09, 0.1); tone(1320, 0.34, 'triangle', 0.08, 0.2); },
    hit() { tone(110, 0.22, 'sawtooth', 0.1); },
    lowFuel() { tone(330, 0.16, 'square', 0.05); tone(330, 0.16, 'square', 0.05, 0.22); },
    win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.4, 'triangle', 0.09, i * 0.13)); },
    lose() { [392, 311, 233, 155].forEach((f, i) => tone(f, 0.45, 'sine', 0.09, i * 0.16)); },
  };
}
