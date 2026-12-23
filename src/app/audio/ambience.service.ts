import { Injectable, InjectionToken, NgZone, OnDestroy, inject, signal } from '@angular/core';
import { SeasonBlend, Weather } from '@farming/index';
import { ambienceMix } from './ambience-mix.func';
import { AmbienceSynth } from './ambience-synth';
import { AmbienceConfig } from './ambience.config';

const MUTED_KEY = 'rxf.sound.muted';
/** Browsers let a page make sound only after one of these. */
const GESTURES = ['pointerdown', 'keydown'] as const;

/** Makes the audio context; returns null where the browser has none. */
export const AUDIO_CONTEXT_FACTORY = new InjectionToken<() => AudioContext | null>('AUDIO_CONTEXT_FACTORY', {
  providedIn: 'root',
  factory: () => () => (typeof AudioContext === 'undefined' ? null : new AudioContext()),
});

/** Countryside tune "Bama Country" by Kevin MacLeod (CC BY 4.0, instrumental country guitar), see `assets/audio/CREDITS.md`; null: no music. */
export const MUSIC_URL = new InjectionToken<string | null>('MUSIC_URL', {
  providedIn: 'root',
  factory: () => 'assets/audio/countryside-music.mp3',
});

/** What the player set in the settings panel, each 0..1. */
export interface AmbienceVolumes {
  master: number;
  music: number;
  effects: number;
}

interface Scene {
  blend: SeasonBlend;
  weather: Weather;
  isNight: boolean;
}

/**
 * Sound of the season and the weather. It starts with the player's first click or key, is silent in a hidden tab, and
 * remembers being muted.
 */
@Injectable()
export class AmbienceService implements OnDestroy {
  private readonly _createContext = inject(AUDIO_CONTEXT_FACTORY);
  private readonly _zone = inject(NgZone);
  private readonly _musicUrl = inject(MUSIC_URL);
  private readonly _muted = signal(readMuted());
  private _audio: AudioContext | null = null;
  private _synth: AmbienceSynth | null = null;
  private _scene: Scene | null = null;
  private _volumes: AmbienceVolumes = { master: 1, music: 1, effects: 1 };

  public readonly muted = this._muted.asReadonly();

  constructor() {
    // Outside the zone: neither the gestures nor the bird timers change anything on screen.
    this._zone.runOutsideAngular(() => {
      GESTURES.forEach((name) => document.addEventListener(name, this._onGesture, true));
      document.addEventListener('visibilitychange', this._onVisibility);
    });
  }

  public setScene(blend: SeasonBlend, weather: Weather, isNight: boolean): void {
    this._scene = { blend, weather, isNight };
    this._applyScene();
  }

  /** Volumes from the settings panel; kept for a synth that starts later (the first click). */
  public setVolumes(volumes: AmbienceVolumes): void {
    this._volumes = volumes;
    this._zone.runOutsideAngular(() => this._synth?.setVolumes(volumes));
  }

  public thunder(power: number, delayMs: number): void {
    if (this._audio?.state === 'running') this._synth?.thunder(power, delayMs);
  }

  public toggleMuted(): void {
    this._muted.update((muted) => !muted);
    writeMuted(this._muted());
    this._onGesture();
    this._onVisibility();
  }

  public ngOnDestroy(): void {
    this._dropGestures();
    document.removeEventListener('visibilitychange', this._onVisibility);
    this._synth?.destroy();
    void this._audio?.close();
    this._audio = this._synth = null;
  }

  private readonly _onGesture = (): void => {
    if (this._muted()) return;
    this._dropGestures();
    if (this._audio) return;
    this._zone.runOutsideAngular(() => {
      this._audio = this._createContext();
      if (!this._audio) return;
      this._synth = new AmbienceSynth(this._audio, AmbienceConfig, Math.random, this._musicUrl);
      this._synth.setVolumes(this._volumes);
      this._applyScene();
      this._onVisibility();
    });
  };

  private readonly _onVisibility = (): void => {
    if (!this._audio) return;
    const change = document.hidden || this._muted() ? this._audio.suspend() : this._audio.resume();
    // Refused only while the page is closing.
    change.catch(() => undefined);
  };

  private _applyScene(): void {
    if (!this._scene) return;
    const { blend, weather, isNight } = this._scene;
    const mix = ambienceMix(AmbienceConfig, blend, weather, isNight);
    this._zone.runOutsideAngular(() => this._synth?.setMix(mix));
  }

  private _dropGestures(): void {
    GESTURES.forEach((name) => document.removeEventListener(name, this._onGesture, true));
  }
}

/** Storage may be blocked; the game then just forgets the choice. */
function readMuted(): boolean {
  try {
    return localStorage.getItem(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function writeMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTED_KEY, muted ? '1' : '0');
  } catch {
    // See readMuted.
  }
}
