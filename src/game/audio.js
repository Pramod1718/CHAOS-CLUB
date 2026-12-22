const AudioContextClass = window.AudioContext || window.webkitAudioContext;

export function createAudioSystem() {
  let context = null;
  let master = null;
  let musicGain = null;
  let musicNodes = [];
  let muted = false;

  function unlock() {
    if (!AudioContextClass) return;
    if (!context) {
      context = new AudioContextClass();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.72;
      master.connect(context.destination);
    }
    if (context.state === "suspended") context.resume().catch(() => {});
  }

  function setMuted(value) {
    muted = Boolean(value);
    if (master && context) {
      master.gain.setTargetAtTime(muted ? 0 : 0.72, context.currentTime, 0.025);
    }
    return muted;
  }

  function toggle() {
    unlock();
    return setMuted(!muted);
  }

  function tone(frequency, duration, options = {}) {
    if (!context || muted) return;
    const now = context.currentTime;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = options.type || "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    if (options.endFrequency) {
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(30, options.endFrequency), now + duration);
    }
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(options.volume || 0.16, now + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(envelope);
    envelope.connect(master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.025);
  }

  function play(name) {
    if (!context || muted) return;
    const sounds = {
      jump: () => tone(360, 0.16, { endFrequency: 690, type: "triangle", volume: 0.12 }),
      dash: () => tone(520, 0.13, { endFrequency: 180, type: "sawtooth", volume: 0.075 }),
      warning: () => {
        tone(640, 0.12, { endFrequency: 470, type: "square", volume: 0.07 });
        window.setTimeout(() => tone(760, 0.12, { endFrequency: 560, type: "square", volume: 0.07 }), 145);
      },
      drop: () => tone(190, 0.22, { endFrequency: 65, type: "triangle", volume: 0.13 }),
      hazard: () => tone(250, 0.2, { endFrequency: 390, type: "sawtooth", volume: 0.07 }),
      dodge: () => tone(480, 0.12, { endFrequency: 780, type: "triangle", volume: 0.08 }),
      win: () => {
        [523, 659, 784].forEach((frequency, index) => {
          window.setTimeout(() => tone(frequency, 0.34, { type: "triangle", volume: 0.13 }), index * 115);
        });
      },
      lose: () => tone(260, 0.48, { endFrequency: 75, type: "triangle", volume: 0.15 })
    };
    sounds[name]?.();
  }

  function startMusic() {
    unlock();
    if (!context || musicNodes.length) return;
    musicGain = context.createGain();
    musicGain.gain.value = 0.0001;
    musicGain.connect(master);
    musicGain.gain.setTargetAtTime(0.22, context.currentTime, 0.8);
    [110, 164.81, 220].forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const voiceGain = context.createGain();
      oscillator.type = index === 1 ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      voiceGain.gain.value = index === 0 ? 0.11 : 0.055;
      oscillator.connect(voiceGain);
      voiceGain.connect(musicGain);
      oscillator.start();
      musicNodes.push(oscillator, voiceGain);
    });
  }

  function pause() {
    if (context && context.state === "running") context.suspend().catch(() => {});
  }

  function resume() {
    if (context && context.state === "suspended") context.resume().catch(() => {});
  }

  function stopMusic() {
    if (!context || !musicNodes.length) return;
    const now = context.currentTime;
    const oldGain = musicGain;
    const oldNodes = musicNodes.filter((node) => node instanceof OscillatorNode);
    oldGain.gain.setTargetAtTime(0.0001, now, 0.12);
    musicNodes = [];
    musicGain = null;
    window.setTimeout(() => {
      oldNodes.forEach((node) => { try { node.stop(); } catch {} });
      oldGain.disconnect();
    }, 550);
  }

  function dispose() {
    stopMusic();
    if (context) context.close().catch(() => {});
  }

  return { unlock, setMuted, toggle, play, startMusic, pause, resume, stopMusic, dispose, get muted() { return muted; } };
}
