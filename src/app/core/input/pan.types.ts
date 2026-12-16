/** Where the layout content moves while the key is held. */
export type PanDirection = 'left' | 'right' | 'up' | 'down';

export interface PanConfig {
  /** `KeyboardEvent.code` → direction, so bindings work on any keyboard layout. */
  bindings: Record<string, PanDirection>;
  /** Speed is `viewportWidth × factor` px/s; the factor ramps from min to max while a key stays held. */
  minSpeedFactor: number;
  maxSpeedFactor: number;
  /** Time a held key takes to reach `maxSpeedFactor`; 0 means max at once. */
  rampMs: number;
  /** Flips every direction (camera-style panning). */
  invertDirection: boolean;
  /** A frame longer than this counts as this long, so a stalled tab never makes the layout jump. */
  maxDtMs: number;
}

export interface PanState {
  offsetX: number;
  offsetY: number;
  /** How long the current hold has lasted. */
  heldMs: number;
}

/** Optional limits of the offset. */
export interface PanBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface PanStep {
  state: PanState;
  /** Movement of this tick in px; x grows to the right and y downward. */
  dx: number;
  dy: number;
}

/** What the shell needs to know of a key event, so specs need no real DOM event. */
export interface PanKeyEvent {
  code: string;
  repeat: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  target: unknown;
  preventDefault(): void;
}
