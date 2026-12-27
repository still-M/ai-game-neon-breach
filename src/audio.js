(function attachAudio(root) {
  const MUSIC = {
    title: {
      tick: 155,
      bass: [45, 0, 45, 0, 52, 0, 48, 0, 43, 0, 43, 0, 50, 0, 47, 0],
      lead: [69, 0, 72, 76, 0, 72, 69, 0, 67, 0, 71, 74, 0, 71, 67, 0],
      wave: "square",
    },
    contact: {
      tick: 142,
      bass: [40, 0, 40, 47, 0, 40, 45, 0, 38, 0, 38, 45, 0, 38, 43, 0],
      lead: [64, 67, 71, 67, 64, 0, 62, 64, 67, 0, 66, 64, 62, 0, 59, 0],
      wave: "square",
    },
    siege: {
      tick: 132,
      bass: [38, 0, 38, 38, 45, 0, 43, 0, 36, 0, 36, 36, 43, 0, 41, 0],
      lead: [62, 65, 69, 0, 72, 69, 65, 0, 60, 64, 67, 0, 69, 67, 64, 0],
      wave: "sawtooth",
    },
    meltdown: {
      tick: 122,
      bass: [36, 0, 43, 0, 38, 0, 45, 0, 34, 0, 41, 0, 36, 0, 43, 0],
      lead: [72, 71, 69, 67, 64, 67, 69, 0, 70, 69, 67, 64, 62, 64, 67, 0],
      wave: "square",
    },
    boss: {
      tick: 112,
      bass: [33, 0, 33, 40, 0, 36, 0, 40, 32, 0, 32, 39, 0, 35, 0, 39],
      lead: [69, 72, 76, 72, 71, 0, 69, 67, 64, 67, 71, 0, 72, 71, 69, 0],
      wave: "sawtooth",
    },
  };

  class AudioEngine {
    constructor() {
      this.context = null;
      this.master = null;
      this.sfxBus = null;
      this.musicBus = null;
      this.muted = false;
      this.musicTimer = null;
      this.musicPaused = false;
      this.musicStep = 0;
      this.musicTheme = "title";
      this.noiseBuffer = null;
      this.lastPlayed = new Map();
    }

    async init() {
      if (this.context) {
        if (this.context.state === "suspended") await this.context.resume();
        return true;
      }
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) return false;
      try {
        this.context = new Context();
        this.master = this.context.createGain();
        this.sfxBus = this.context.createGain();
        this.musicBus = this.context.createGain();
        const compressor = this.context.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.knee.value = 14;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.18;
        this.master.gain.value = this.muted ? 0 : 0.72;
        this.sfxBus.gain.value = 0.9;
        this.musicBus.gain.value = 0.34;
        this.sfxBus.connect(compressor);
        this.musicBus.connect(compressor);
        compressor.connect(this.master);
        this.master.connect(this.context.destination);
        this.noiseBuffer = this.createNoiseBuffer(1);
        if (this.context.state === "suspended") await this.context.resume();
        this.startMusic(this.musicTheme);
        return true;
      } catch {
        this.context = null;
        return false;
      }
    }

    createNoiseBuffer(seconds) {
      const length = Math.floor(this.context.sampleRate * seconds);
      const buffer = this.context.createBuffer(1, length, this.context.sampleRate);
      const channel = buffer.getChannelData(0);
      for (let index = 0; index < length; index += 1) {
        channel[index] = Math.random() * 2 - 1;
      }
      return buffer;
    }

    setMuted(muted) {
      this.muted = Boolean(muted);
      if (!this.master || !this.context) return;
      const now = this.context.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.72, now, 0.02);
    }

    setMusicPaused(paused) {
      this.musicPaused = Boolean(paused);
    }

    startMusic(theme = "title") {
      this.musicTheme = MUSIC[theme] ? theme : "title";
      if (this.musicTimer) {
        window.clearInterval(this.musicTimer);
        this.musicTimer = null;
      }
      this.musicStep = 0;
      this.musicTimer = window.setInterval(() => this.musicTick(), MUSIC[this.musicTheme].tick);
    }

    setMusicTheme(theme) {
      if (!MUSIC[theme] || theme === this.musicTheme) return;
      this.startMusic(theme);
    }

    stopMusic() {
      if (this.musicTimer) window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }

    musicTick() {
      if (
        !this.context ||
        this.context.state !== "running" ||
        this.musicPaused ||
        this.muted
      ) {
        return;
      }
      const theme = MUSIC[this.musicTheme] || MUSIC.title;
      const step = this.musicStep % 16;
      const bassNote = theme.bass[step];
      const leadNote = theme.lead[step];
      if (bassNote) {
        this.tone({
          frequency: this.midi(bassNote),
          endFrequency: this.midi(bassNote) * 0.97,
          duration: (theme.tick / 1000) * 1.8,
          type: "triangle",
          volume: 0.085,
          destination: this.musicBus,
          attack: 0.008,
        });
      }
      if (leadNote) {
        this.tone({
          frequency: this.midi(leadNote),
          endFrequency: this.midi(leadNote),
          duration: (theme.tick / 1000) * 1.15,
          type: theme.wave,
          volume: 0.03,
          destination: this.musicBus,
          attack: 0.004,
        });
      }
      if (step % 4 === 0) this.musicPercussion(95, 0.024, "sine");
      if (step % 4 === 2) this.musicPercussion(900, 0.011, "highpass");
      this.musicStep += 1;
    }

    musicPercussion(frequency, volume, filterType) {
      if (filterType === "highpass") {
        this.noise({
          duration: 0.025,
          volume,
          filter: "highpass",
          startFrequency: frequency,
          endFrequency: frequency,
          destination: this.musicBus,
        });
      } else {
        this.tone({
          frequency: 115,
          endFrequency: 44,
          duration: 0.085,
          type: "sine",
          volume,
          destination: this.musicBus,
          attack: 0.002,
        });
      }
    }

    midi(note) {
      return 440 * Math.pow(2, (note - 69) / 12);
    }

    tone(options) {
      if (!this.context) return;
      const {
        frequency,
        endFrequency = frequency,
        duration = 0.1,
        type = "square",
        volume = 0.05,
        delay = 0,
        destination = this.sfxBus,
        attack = 0.004,
      } = options;
      const now = this.context.currentTime + delay;
      const oscillator = this.context.createOscillator();
      const envelope = this.context.createGain();
      oscillator.type = type;
      oscillator.frequency.setValueAtTime(Math.max(1, frequency), now);
      oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
      envelope.gain.setValueAtTime(0.0001, now);
      envelope.gain.linearRampToValueAtTime(volume, now + Math.min(attack, duration * 0.35));
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      oscillator.connect(envelope);
      envelope.connect(destination);
      oscillator.start(now);
      oscillator.stop(now + duration + 0.025);
    }

    noise(options) {
      if (!this.context || !this.noiseBuffer) return;
      const {
        duration = 0.1,
        volume = 0.05,
        delay = 0,
        filter = "lowpass",
        startFrequency = 1200,
        endFrequency = 300,
        q = 0.8,
        destination = this.sfxBus,
      } = options;
      const now = this.context.currentTime + delay;
      const source = this.context.createBufferSource();
      const filterNode = this.context.createBiquadFilter();
      const envelope = this.context.createGain();
      source.buffer = this.noiseBuffer;
      filterNode.type = filter;
      filterNode.Q.value = q;
      filterNode.frequency.setValueAtTime(startFrequency, now);
      filterNode.frequency.exponentialRampToValueAtTime(Math.max(20, endFrequency), now + duration);
      envelope.gain.setValueAtTime(volume, now);
      envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      source.connect(filterNode);
      filterNode.connect(envelope);
      envelope.connect(destination);
      source.start(now, Math.random() * 0.5);
      source.stop(now + duration + 0.02);
    }

    play(name) {
      if (!this.context || this.muted) return;
      const now = performance.now();
      const throttle = name === "hit" ? 28 : name === "kill" ? 36 : 0;
      if (throttle && now - (this.lastPlayed.get(name) || 0) < throttle) return;
      this.lastPlayed.set(name, now);
      switch (name) {
        case "ui":
          this.tone({ frequency: 520, endFrequency: 680, duration: 0.055, type: "square", volume: 0.035 });
          break;
        case "select":
          this.tone({ frequency: 420, endFrequency: 590, duration: 0.075, type: "square", volume: 0.045 });
          break;
        case "start":
          [220, 330, 440, 660].forEach((frequency, index) => {
            this.tone({
              frequency,
              endFrequency: frequency * 1.03,
              duration: 0.11,
              type: "square",
              volume: 0.048,
              delay: index * 0.075,
            });
          });
          break;
        case "pulse":
          this.tone({ frequency: 520, endFrequency: 245, duration: 0.065, type: "square", volume: 0.05 });
          this.noise({ duration: 0.025, volume: 0.018, startFrequency: 2500, endFrequency: 700 });
          break;
        case "scatter":
          this.noise({ duration: 0.14, volume: 0.085, startFrequency: 1600, endFrequency: 180 });
          this.tone({ frequency: 155, endFrequency: 58, duration: 0.13, type: "triangle", volume: 0.075 });
          break;
        case "rail":
          this.tone({ frequency: 860, endFrequency: 105, duration: 0.19, type: "sawtooth", volume: 0.06 });
          this.tone({ frequency: 1320, endFrequency: 360, duration: 0.09, type: "square", volume: 0.025, delay: 0.015 });
          break;
        case "hit":
          this.tone({ frequency: 185, endFrequency: 105, duration: 0.045, type: "triangle", volume: 0.03 });
          break;
        case "crit":
          this.tone({ frequency: 880, endFrequency: 1260, duration: 0.065, type: "square", volume: 0.035 });
          break;
        case "kill":
          this.noise({ duration: 0.085, volume: 0.04, startFrequency: 800, endFrequency: 90 });
          this.tone({ frequency: 175, endFrequency: 62, duration: 0.085, type: "square", volume: 0.035 });
          break;
        case "hurt":
          this.tone({ frequency: 155, endFrequency: 44, duration: 0.25, type: "sawtooth", volume: 0.105 });
          this.noise({ duration: 0.12, volume: 0.055, startFrequency: 500, endFrequency: 90 });
          break;
        case "shield":
          this.tone({ frequency: 720, endFrequency: 260, duration: 0.16, type: "triangle", volume: 0.06 });
          break;
        case "dash":
          this.noise({ duration: 0.13, volume: 0.06, filter: "highpass", startFrequency: 1400, endFrequency: 450 });
          this.tone({ frequency: 300, endFrequency: 720, duration: 0.11, type: "triangle", volume: 0.035 });
          break;
        case "charge":
          this.tone({ frequency: 240, endFrequency: 430, duration: 0.32, type: "sawtooth", volume: 0.028 });
          break;
        case "spawn":
          this.tone({ frequency: 170, endFrequency: 330, duration: 0.2, type: "triangle", volume: 0.028 });
          break;
        case "enemyShot":
          this.tone({ frequency: 270, endFrequency: 170, duration: 0.085, type: "sawtooth", volume: 0.028 });
          break;
        case "explosion":
          this.noise({ duration: 0.37, volume: 0.12, startFrequency: 1100, endFrequency: 55 });
          this.tone({ frequency: 78, endFrequency: 24, duration: 0.32, type: "sawtooth", volume: 0.1 });
          break;
        case "emp":
          this.tone({ frequency: 95, endFrequency: 27, duration: 0.65, type: "sawtooth", volume: 0.13 });
          this.noise({ duration: 0.42, volume: 0.1, filter: "highpass", startFrequency: 1800, endFrequency: 90 });
          this.tone({ frequency: 720, endFrequency: 1460, duration: 0.32, type: "square", volume: 0.04 });
          break;
        case "ready":
          [520, 780, 1040].forEach((frequency, index) => {
            this.tone({
              frequency,
              endFrequency: frequency,
              duration: 0.12,
              type: "square",
              volume: 0.045,
              delay: index * 0.085,
            });
          });
          break;
        case "upgrade":
        case "clear":
          [330, 440, 550, 830].forEach((frequency, index) => {
            this.tone({
              frequency,
              endFrequency: frequency * 1.02,
              duration: 0.16,
              type: "square",
              volume: 0.045,
              delay: index * 0.075,
            });
          });
          break;
        case "boss":
          this.tone({ frequency: 68, endFrequency: 31, duration: 0.95, type: "sawtooth", volume: 0.13 });
          this.noise({ duration: 0.75, volume: 0.08, startFrequency: 420, endFrequency: 45 });
          break;
        case "phase":
          this.tone({ frequency: 105, endFrequency: 35, duration: 0.7, type: "square", volume: 0.11 });
          this.tone({ frequency: 540, endFrequency: 1080, duration: 0.38, type: "sawtooth", volume: 0.045, delay: 0.14 });
          break;
        case "victory":
          [262, 330, 392, 523, 659, 784].forEach((frequency, index) => {
            this.tone({
              frequency,
              endFrequency: frequency,
              duration: 0.26,
              type: "square",
              volume: 0.055,
              delay: index * 0.115,
            });
          });
          break;
        case "defeat":
          [330, 262, 220, 147].forEach((frequency, index) => {
            this.tone({
              frequency,
              endFrequency: frequency * 0.87,
              duration: 0.34,
              type: "sawtooth",
              volume: 0.055,
              delay: index * 0.17,
            });
          });
          break;
        default:
          break;
      }
    }
  }

  root.PBAudio = { AudioEngine };
})(typeof globalThis !== "undefined" ? globalThis : window);
