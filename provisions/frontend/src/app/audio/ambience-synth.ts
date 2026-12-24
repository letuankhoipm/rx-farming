import { AmbienceConfigValues, AmbienceMix } from './ambience.config';

const NOISE_SECONDS = 4;
/** A drop: a short tone gliding up as it dies away, with a click of noise at its start. */
const DROP_HZ = { min: 1400, max: 5200 };
const DROP_DECAY_S = { min: 0.003, max: 0.011 };
const DROP_CHIRP = 0.6;
/** Below this a sound is not worth a bird. */
const SILENT = 0.01;

/**
 * Makes the sounds of the field with WebAudio: filtered noise for wind, a downpour and thunder, a loop of single drops
 * for a shower, buzzing noise for cicadas, short gliding tones for birds. Loops run all the time at their own loudness;
 * only birds are played one song at a time.
 */
export class AmbienceSynth {
  private readonly _out: GainNode;
  /** Thunder and other one-off effects go here, so the effects volume is set apart from the background. */
  private readonly _sfxOut: GainNode;
  private readonly _noise: AudioBuffer;
  private readonly _drops: AudioBuffer;
  private readonly _gains: Record<keyof AmbienceMix, GainNode>;
  private readonly _sources: AudioScheduledSourceNode[] = [];
  private _birds = 0;
  private _birdTimer: ReturnType<typeof setTimeout> | null = null;
  private _cicadaLevel = 0;
  private _buzzing = true;
  private _gate!: GainNode;
  private _music: HTMLAudioElement | null = null;
  private _cicadaTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _audio: AudioContext,
    private readonly _config: AmbienceConfigValues,
    private readonly _random: () => number = Math.random,
    musicUrl: string | null = null,
  ) {
    this._out = _audio.createGain();
    this._out.gain.value = _config.master;
    this._out.connect(_audio.destination);
    this._sfxOut = _audio.createGain();
    this._sfxOut.gain.value = _config.master;
    this._sfxOut.connect(_audio.destination);
    this._noise = this._makeNoise();
    this._drops = this._makeDrops();
    if (musicUrl) this._music = this._makeMusic(musicUrl);
    this._gains = { wind: this._wind(), rain: this._rain(), downpour: this._downpour(), cicadas: this._cicadas(), birds: this._gain(0, this._out) };
  }

  /** Player volumes, each 0..1: `master` scales both, `music` the background sounds, `effects` the thunder. */
  public setVolumes({ master, music, effects }: { master: number; music: number; effects: number }): void {
    const now = this._audio.currentTime;
    this._out.gain.setTargetAtTime(this._config.master * master * music, now, 0.05);
    this._sfxOut.gain.setTargetAtTime(this._config.master * master * effects, now, 0.05);
  }

  public setMix(mix: AmbienceMix): void {
    const now = this._audio.currentTime;
    (Object.keys(this._gains) as (keyof AmbienceMix)[]).forEach((sound) => {
      const { gain } = this._gains[sound];
      gain.cancelScheduledValues(now);
      // Reaches the new loudness within about three time constants.
      gain.setTargetAtTime(mix[sound], now, this._config.fadeMs / 3000);
    });
    this._birds = mix.birds;
    this._cicadaLevel = mix.cicadas;
    this._planSong();
    this._planBuzz();
  }

  /**
   * `power` 0..1 is how near the strike was. A near one cracks sharply first; then the thunder rolls: a deep rumble that
   * swells two or three times before it dies away. Far ones only rumble, lower and longer.
   */
  public thunder(power: number, delayMs: number): void {
    const start = this._audio.currentTime + delayMs / 1000;
    const loud = this._config.thunder * power;
    if (power > 0.45) this._crack(start, loud);
    const length = 2.6 + (1 - power) * 2.2;
    const filter = this._filter('lowpass', 160 + power * 700, 0.7);
    filter.frequency.setTargetAtTime(60, start + 0.2, length / 3);
    const gain = this._gain(0, this._sfxOut);
    const g = gain.gain;
    g.setValueAtTime(0, start);
    g.linearRampToValueAtTime(loud, start + 0.06 + (1 - power) * 0.4);
    const rolls = 2 + Math.floor(this._random() * 2);
    for (let i = 1; i <= rolls; i++) {
      const at = start + (length * i) / (rolls + 1);
      g.setTargetAtTime(loud * 0.35, at - 0.35, 0.12);
      g.setTargetAtTime(loud * (0.85 - i * 0.15), at, 0.08);
    }
    g.setTargetAtTime(0, start + length, length / 5);
    const source = this._play(this._noise, filter, start, start + length * 2);
    filter.connect(gain);
    source.onended = () => gain.disconnect();
  }

  /** The bright crack of a near strike, over in a fraction of a second. */
  private _crack(start: number, loud: number): void {
    const filter = this._filter('highpass', 1200, 0.5);
    const gain = this._gain(0, this._sfxOut);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(loud * 0.9, start + 0.005);
    gain.gain.setTargetAtTime(0, start + 0.02, 0.07);
    const source = this._play(this._noise, filter, start, start + 0.6);
    filter.connect(gain);
    source.onended = () => gain.disconnect();
  }

  public destroy(): void {
    if (this._birdTimer !== null) clearTimeout(this._birdTimer);
    this._birdTimer = null;
    if (this._cicadaTimer !== null) clearTimeout(this._cicadaTimer);
    this._cicadaTimer = null;
    this._sources.forEach((source) => source.stop());
    this._music?.pause();
    this._music = null;
    this._out.disconnect();
    this._sfxOut.disconnect();
  }

  /** The countryside tune: a looping file played through the background output, so its volume and mute follow the sounds. */
  private _makeMusic(url: string): HTMLAudioElement {
    const element = new Audio(url);
    element.loop = true;
    element.preload = 'auto';
    this._audio.createMediaElementSource(element).connect(this._gain(this._config.musicLevel, this._out));
    // Refused only if the browser blocks it; the next gesture starts a new synth anyway.
    element.play().catch(() => undefined);
    return element;
  }

  private _wind(): GainNode {
    const gain = this._gain(0, this._out);
    const filter = this._filter('lowpass', 380, 1.2);
    // Gusts: the tone of the wind slowly goes up and down, and so does its loudness.
    this._wobble(0.13, 180, filter.frequency);
    const gust = this._gain(0.7, gain);
    this._wobble(0.09, 0.3, gust.gain);
    this._loop(filter);
    filter.connect(gust);
    return gain;
  }

  /** A shower: drops falling here and there, over a faint hiss. */
  private _rain(): GainNode {
    const gain = this._gain(0, this._out);
    const low = this._filter('highpass', 900, 0.3);
    const high = this._filter('lowpass', 7500, 0.3);
    this._loop(low);
    low.connect(high).connect(this._gain(0.12, gain));
    this._loop(this._gain(0.7, gain), this._drops);
    return gain;
  }

  /**
   * A downpour: a wide, deep roar of water with sheets of rain that surge and ease, and drops so many that they run
   * together (the drop loop played twice as fast, an octave up, and again a little slower).
   */
  private _downpour(): GainNode {
    const gain = this._gain(0, this._out);
    const surge = this._gain(0.75, gain);
    this._wobble(0.07, 0.25, surge.gain);
    const roar = this._filter('bandpass', 1100, 0.35);
    this._loop(roar);
    roar.connect(this._gain(1, surge));
    const rumble = this._filter('lowpass', 260, 0.5);
    this._loop(rumble);
    rumble.connect(this._gain(1, surge));
    const hiss = this._filter('highpass', 3500, 0.4);
    this._loop(hiss);
    hiss.connect(this._gain(0.35, surge));
    [2, 1.37].forEach((rate) => (this._loop(this._gain(0.5, surge), this._drops).playbackRate.value = rate));
    return gain;
  }

  private _cicadas(): GainNode {
    const gain = this._gain(0, this._out);
    const filter = this._filter('bandpass', 4700, 9);
    // The gate opens and closes now and then, so cicadas buzz in bursts and not all the time.
    this._gate = this._gain(1, gain);
    const buzz = this._gain(0.6, this._gate);
    this._wobble(48, 0.6, buzz.gain, 'square');
    this._wobble(0.21, 0.25, buzz.gain);
    this._loop(filter);
    filter.connect(buzz);
    return gain;
  }

  /** Cicadas buzz for a few seconds, then keep quiet for a long while. */
  private _planBuzz(): void {
    if (this._cicadaLevel <= SILENT) {
      if (this._cicadaTimer !== null) clearTimeout(this._cicadaTimer);
      this._cicadaTimer = null;
      return;
    }
    if (this._cicadaTimer !== null) return;
    const { min, max } = this._buzzing ? this._config.cicadaBurstMs : this._config.cicadaGapMs;
    this._cicadaTimer = setTimeout(() => {
      this._cicadaTimer = null;
      this._buzzing = !this._buzzing;
      const now = this._audio.currentTime;
      this._gate.gain.cancelScheduledValues(now);
      this._gate.gain.setTargetAtTime(this._buzzing ? 1 : 0, now, this._buzzing ? 0.25 : 0.6);
      this._planBuzz();
    }, min + this._random() * (max - min));
  }

  /** The next song comes sooner the louder the birds are. */
  private _planSong(): void {
    if (this._birds <= SILENT) {
      if (this._birdTimer !== null) clearTimeout(this._birdTimer);
      this._birdTimer = null;
      return;
    }
    if (this._birdTimer !== null) return;
    const { min, max } = this._config.birdGapMs;
    this._birdTimer = setTimeout(
      () => {
        this._birdTimer = null;
        if (this._audio.state === 'running') this._sing();
        this._planSong();
      },
      (min + this._random() * (max - min)) / this._birds,
    );
  }

  /** A few short notes, each gliding up or down; pitch, length and number differ from bird to bird. */
  private _sing(): void {
    const notes = 2 + Math.floor(this._random() * 5);
    const pitch = 2300 + this._random() * 1900;
    const glide = (this._random() - 0.4) * 1100;
    const step = 0.09 + this._random() * 0.09;
    const loudness = 0.05 + this._random() * 0.09;
    const voice = this._audio.createOscillator();
    const gain = this._gain(0, this._gains.birds);
    const start = this._audio.currentTime + 0.02;
    for (let i = 0; i < notes; i++) {
      const at = start + i * step;
      const base = pitch + (i % 2) * 260;
      voice.frequency.setValueAtTime(base, at);
      voice.frequency.linearRampToValueAtTime(base + glide, at + step * 0.7);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(loudness, at + step * 0.2);
      gain.gain.linearRampToValueAtTime(0, at + step * 0.75);
    }
    voice.connect(gain);
    voice.onended = () => gain.disconnect();
    voice.start(start);
    voice.stop(start + notes * step);
  }

  /** A loop of single drops at random times, each with its own pitch, length and loudness. */
  private _makeDrops(): AudioBuffer {
    const { sampleRate } = this._audio;
    const buffer = this._audio.createBuffer(1, sampleRate * NOISE_SECONDS, sampleRate);
    const data = buffer.getChannelData(0);
    const count = Math.round(this._config.dropsPerSecond * NOISE_SECONDS);
    for (let n = 0; n < count; n++) {
      const at = Math.floor(this._random() * data.length);
      const hz = DROP_HZ.min + this._random() * (DROP_HZ.max - DROP_HZ.min);
      const decay = DROP_DECAY_S.min + this._random() * (DROP_DECAY_S.max - DROP_DECAY_S.min);
      // Most drops are soft; now and then a big one lands close by.
      const loud = 0.15 + Math.pow(this._random(), 3) * 0.85;
      const length = Math.min(Math.floor(decay * 6 * sampleRate), data.length);
      let phase = 0;
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t / decay);
        phase += (2 * Math.PI * hz * (1 + DROP_CHIRP * (1 - envelope))) / sampleRate;
        const click = i < sampleRate * 0.0015 ? (this._random() * 2 - 1) * 0.5 : 0;
        data[(at + i) % data.length] += loud * envelope * (Math.sin(phase) + click);
      }
    }
    return buffer;
  }

  private _makeNoise(): AudioBuffer {
    const { sampleRate } = this._audio;
    const buffer = this._audio.createBuffer(1, sampleRate * NOISE_SECONDS, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = this._random() * 2 - 1;
    return buffer;
  }

  private _gain(value: number, to: AudioNode): GainNode {
    const gain = this._audio.createGain();
    gain.gain.value = value;
    gain.connect(to);
    return gain;
  }

  private _filter(type: BiquadFilterType, frequency: number, q: number): BiquadFilterNode {
    const filter = this._audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    return filter;
  }

  private _wobble(hz: number, depth: number, target: AudioParam, type: OscillatorType = 'sine'): void {
    const wave = this._audio.createOscillator();
    wave.type = type;
    wave.frequency.value = hz;
    const amount = this._audio.createGain();
    amount.gain.value = depth;
    wave.connect(amount).connect(target);
    wave.start();
    this._sources.push(wave);
  }

  /** Each loop starts somewhere else in its buffer, so layers made of the same noise do not move in step. */
  private _loop(to: AudioNode, buffer = this._noise): AudioBufferSourceNode {
    const source = this._audio.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(to);
    source.start(0, this._random() * buffer.duration);
    this._sources.push(source);
    return source;
  }

  private _play(buffer: AudioBuffer, to: AudioNode, start: number, stop?: number): AudioBufferSourceNode {
    const source = this._audio.createBufferSource();
    source.buffer = buffer;
    source.connect(to);
    source.start(start);
    if (stop !== undefined) source.stop(stop);
    return source;
  }
}
