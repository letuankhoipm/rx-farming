import { TestBed } from '@angular/core/testing';
import { AmbienceSynth } from './ambience-synth';
import { AmbienceConfig } from './ambience.config';
import { AmbienceService, AUDIO_CONTEXT_FACTORY, MUSIC_URL } from './ambience.service';

const SPRING = { from: 'spring', to: 'summer', t: 0 } as const;

describe('AmbienceService', () => {
  let contexts: AudioContext[];
  const gesture = () => document.dispatchEvent(new Event('pointerdown'));
  const make = (create: () => AudioContext | null = () => {
    const context = new AudioContext();
    spyOn(context, 'resume').and.resolveTo();
    spyOn(context, 'suspend').and.resolveTo();
    contexts.push(context);
    return context;
  }) => {
    TestBed.configureTestingModule({ providers: [AmbienceService, { provide: AUDIO_CONTEXT_FACTORY, useValue: create }, { provide: MUSIC_URL, useValue: null }] });
    return TestBed.inject(AmbienceService);
  };

  beforeEach(() => {
    contexts = [];
    localStorage.removeItem('rxf.sound.muted');
  });

  afterEach(() => localStorage.removeItem('rxf.sound.muted'));

  it('waits for the first click or key, then starts once with the scene it was given', () => {
    const setMix = spyOn(AmbienceSynth.prototype, 'setMix');
    const service = make();
    service.setScene(SPRING, 'sunny', false);
    expect(contexts.length).toBe(0);
    gesture();
    gesture();
    expect(contexts.length).toBe(1);
    expect(setMix.calls.mostRecent().args[0].birds).toBe(AmbienceConfig.seasons.spring.birds);
    service.setScene(SPRING, 'rainy', false);
    expect(setMix.calls.mostRecent().args[0].rain).toBeGreaterThan(0);
  });

  it('muted: makes no sound, pauses what plays and is remembered', () => {
    const service = make();
    gesture();
    service.toggleMuted();
    expect(service.muted()).toBeTrue();
    expect(contexts[0].suspend).toHaveBeenCalled();
    TestBed.resetTestingModule();

    const next = make();
    expect(next.muted()).toBeTrue();
    gesture();
    expect(contexts.length).toBe(1);
    next.toggleMuted();
    expect(contexts.length).toBe(2);
  });

  it('is silent while the tab is hidden', () => {
    make();
    gesture();
    const hide = (hidden: boolean) => {
      Object.defineProperty(document, 'hidden', { configurable: true, value: hidden });
      document.dispatchEvent(new Event('visibilitychange'));
    };
    hide(true);
    expect(contexts[0].suspend).toHaveBeenCalledTimes(1);
    hide(false);
    delete (document as { hidden?: boolean }).hidden;
    expect(contexts[0].resume).toHaveBeenCalledTimes(2);
  });

  it('the game goes on without sound where the browser has no audio', () => {
    const service = make(() => null);
    gesture();
    expect(() => {
      service.setScene(SPRING, 'stormy', true);
      service.thunder(1, 0);
    }).not.toThrow();
  });

  it('hands the volumes of the settings to the synth, also those set before the first click', () => {
    const setVolumes = spyOn(AmbienceSynth.prototype, 'setVolumes');
    const service = make();
    service.setVolumes({ master: 0.5, music: 0.2, effects: 0.8 });
    expect(setVolumes).not.toHaveBeenCalled();
    gesture();
    expect(setVolumes.calls.mostRecent().args[0]).toEqual({ master: 0.5, music: 0.2, effects: 0.8 });
    service.setVolumes({ master: 1, music: 1, effects: 0 });
    expect(setVolumes.calls.mostRecent().args[0]).toEqual({ master: 1, music: 1, effects: 0 });
  });
});

describe('AmbienceSynth', () => {
  const RATE = 22_050;
  const FADED = { ...AmbienceConfig, fadeMs: 30 };
  const SILENCE = { birds: 0, cicadas: 0, wind: 0, rain: 0, downpour: 0 };

  /** Renders one second without a speaker and measures how loud it is. */
  async function loudness(play: (synth: AmbienceSynth) => void): Promise<number> {
    const offline = new OfflineAudioContext(1, RATE, RATE);
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const synth = new AmbienceSynth(offline as unknown as AudioContext, FADED, random);
    play(synth);
    const data = (await offline.startRendering()).getChannelData(0);
    synth.destroy();
    return Math.sqrt(data.reduce((sum, v) => sum + v * v, 0) / data.length);
  }

  it('is silent when every sound is', async () => {
    expect(await loudness((synth) => synth.setMix(SILENCE))).toBeLessThan(1e-4);
  });

  it('really makes wind, rain, a downpour, cicadas and thunder, none of them too loud', async () => {
    const plays: Record<string, (synth: AmbienceSynth) => void> = {
      wind: (synth) => synth.setMix({ ...SILENCE, wind: 1 }),
      rain: (synth) => synth.setMix({ ...SILENCE, rain: 1 }),
      downpour: (synth) => synth.setMix({ ...SILENCE, downpour: 1 }),
      cicadas: (synth) => synth.setMix({ ...SILENCE, cicadas: 1 }),
      thunder: (synth) => synth.thunder(1, 0),
    };
    for (const [name, play] of Object.entries(plays)) {
      const level = await loudness(play);
      expect(level).withContext(name).toBeGreaterThan(0.005);
      expect(level).withContext(name).toBeLessThan(0.4);
    }
  });

  it('a downpour is much louder than a shower at the same level, and a near strike than a far one', async () => {
    const shower = await loudness((synth) => synth.setMix({ ...SILENCE, rain: 1 }));
    const downpour = await loudness((synth) => synth.setMix({ ...SILENCE, downpour: 1 }));
    expect(downpour).toBeGreaterThan(shower * 1.5);
    const near = await loudness((synth) => synth.thunder(1, 0));
    const far = await loudness((synth) => synth.thunder(0.2, 0));
    expect(far).toBeGreaterThan(0.001);
    expect(near).toBeGreaterThan(far * 2);
  });

  it('sings now and then while there are birds, and stops when they are gone', () => {
    jasmine.clock().install();
    try {
      const offline = new OfflineAudioContext(1, RATE, RATE);
      Object.defineProperty(offline, 'state', { value: 'running' });
      const synth = new AmbienceSynth(offline as unknown as AudioContext, FADED);
      const voices = spyOn(offline, 'createOscillator').and.callThrough();
      synth.setMix({ ...SILENCE, birds: 1 });
      jasmine.clock().tick(AmbienceConfig.birdGapMs.max * 3);
      const songs = voices.calls.count();
      expect(songs).toBeGreaterThanOrEqual(2);
      synth.setMix(SILENCE);
      jasmine.clock().tick(60_000);
      expect(voices.calls.count()).toBe(songs);
      synth.destroy();
    } finally {
      jasmine.clock().uninstall();
    }
  });

});
