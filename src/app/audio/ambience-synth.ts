import { AmbienceConfigValues, AmbienceMix } from './ambience.config';

const NOISE_SECONDS = 4;
/** Below this a sound is not worth a bird. */
const SILENT = 0.01;

/**
 * Makes the sounds of the field with WebAudio: filtered noise for wind, rain and thunder, buzzing noise for cicadas, short
 * gliding tones for birds. Loops run all the time at their own loudness; only birds are played one song at a time.
 */
export class AmbienceSynth {
  private readonly _out: GainNode;
  private readonly _noise: AudioBuffer;
  private readonly _gains: Record<keyof AmbienceMix, GainNode>;
  private readonly _sources: AudioScheduledSourceNode[] = [];
  private _birds = 0;
  private _birdTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private readonly _audio: AudioContext,
    private readonly _config: AmbienceConfigValues,
    private readonly _random: () => number = Math.random,
  ) {
    this._out = _audio.createGain();
    this._out.gain.value = _config.master;
    this._out.connect(_audio.destination);
    this._noise = this._makeNoise();
    this._gains = { wind: this._wind(), rain: this._rain(), cicadas: this._cicadas(), birds: this._gain(0, this._out) };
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
    this._planSong();
  }

  /** `power` 0..1 is how near the strike was: near ones are louder and sharper. */
  public thunder(power: number, delayMs: number): void {
    const start = this._audio.currentTime + delayMs / 1000;
    const length = 1.8 + (1 - power) * 1.5;
    const filter = this._filter('lowpass', 120 + power * 500, 0.5);
    filter.frequency.setTargetAtTime(70, start, length / 4);
    const gain = this._gain(0, this._out);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(this._config.thunder * power, start + 0.04);
    gain.gain.setTargetAtTime(0, start + 0.1, length / 4);
    const source = this._play(this._noise, filter, start, start + length * 1.5);
    filter.connect(gain);
    source.onended = () => gain.disconnect();
  }

  public destroy(): void {
    if (this._birdTimer !== null) clearTimeout(this._birdTimer);
    this._birdTimer = null;
    this._sources.forEach((source) => source.stop());
    this._out.disconnect();
  }

  private _wind(): GainNode {
    const gain = this._gain(0, this._out);
    const filter = this._filter('lowpass', 380, 1.2);
    // Gusts: the tone of the wind slowly goes up and down.
    this._wobble(0.13, 180, filter.frequency);
    this._loop(filter);
    filter.connect(gain);
    return gain;
  }

  private _rain(): GainNode {
    const gain = this._gain(0, this._out);
    const low = this._filter('highpass', 900, 0.3);
    const high = this._filter('lowpass', 7500, 0.3);
    this._loop(low);
    low.connect(high).connect(this._gain(0.5, gain));
    return gain;
  }

  private _cicadas(): GainNode {
    const gain = this._gain(0, this._out);
    const filter = this._filter('bandpass', 4700, 9);
    const buzz = this._gain(0.6, gain);
    this._wobble(48, 0.6, buzz.gain, 'square');
    this._wobble(0.21, 0.25, buzz.gain);
    this._loop(filter);
    filter.connect(buzz);
    return gain;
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

  private _loop(to: AudioNode): void {
    const source = this._play(this._noise, to, 0);
    source.loop = true;
    this._sources.push(source);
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
