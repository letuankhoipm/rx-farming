const FALLBACK = 'Lilita One, sans-serif';

/** The game font as declared by `--app-font` in `src/styles/_typography.scss`, for text drawn by Pixi on the canvas. */
export function appFontFamily(): string {
  if (typeof document === 'undefined') return FALLBACK;
  const value = getComputedStyle(document.documentElement).getPropertyValue('--app-font').trim();
  return value || FALLBACK;
}
