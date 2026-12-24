import { InjectionToken } from '@angular/core';
import { PanConfig, PanKeyEvent } from '@interfaces/pan.types';
import { DEFAULT_PAN_CONFIG } from './pan.config';

/** Where key events come from. Each method returns the function that stops listening. */
export interface KeyInputSource {
  onKeyDown(handler: (event: PanKeyEvent) => void): () => void;
  onKeyUp(handler: (event: PanKeyEvent) => void): () => void;
  /** Window blur or a hidden tab: held keys can no longer be trusted. */
  onFocusLost(handler: () => void): () => void;
}

export interface FrameScheduler {
  /** Calls back with a timestamp in ms; returns an id for `cancel`. */
  request(callback: (timeMs: number) => void): number;
  cancel(id: number): void;
}

export interface ViewportSize {
  width(): number;
}

const listen = (target: EventTarget, type: string, handler: (event: Event) => void): (() => void) => {
  target.addEventListener(type, handler);
  return () => target.removeEventListener(type, handler);
};

export const KEY_INPUT = new InjectionToken<KeyInputSource>('KEY_INPUT', {
  providedIn: 'root',
  factory: () => ({
    onKeyDown: (handler) => listen(window, 'keydown', (event) => handler(event as KeyboardEvent)),
    onKeyUp: (handler) => listen(window, 'keyup', (event) => handler(event as KeyboardEvent)),
    onFocusLost: (handler) => {
      const stopBlur = listen(window, 'blur', () => handler());
      const stopHidden = listen(document, 'visibilitychange', () => {
        if (document.hidden) handler();
      });
      return () => {
        stopBlur();
        stopHidden();
      };
    },
  }),
});

export const FRAME_SCHEDULER = new InjectionToken<FrameScheduler>('FRAME_SCHEDULER', {
  providedIn: 'root',
  factory: () => ({
    request: (callback) => requestAnimationFrame(callback),
    cancel: (id) => cancelAnimationFrame(id),
  }),
});

export const VIEWPORT_SIZE = new InjectionToken<ViewportSize>('VIEWPORT_SIZE', {
  providedIn: 'root',
  factory: () => ({ width: () => window.innerWidth }),
});

export const PAN_CONFIG = new InjectionToken<Partial<PanConfig>>('PAN_CONFIG', {
  providedIn: 'root',
  factory: () => DEFAULT_PAN_CONFIG,
});
