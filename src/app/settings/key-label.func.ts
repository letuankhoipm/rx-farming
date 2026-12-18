const NAMES: Record<string, string> = {
  Escape: 'Esc',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backslash: '\\',
};

/** What a `KeyboardEvent.code` looks like on a key cap: `KeyW` is `W`, `Digit1` is `1`, `Numpad1` is `Num 1`. */
export function keyLabel(code: string | null): string {
  if (!code) return '';
  if (code in NAMES) return NAMES[code];
  const letter = /^Key([A-Z])$/.exec(code);
  if (letter) return letter[1];
  const digit = /^Digit(\d)$/.exec(code);
  if (digit) return digit[1];
  const numpad = /^Numpad(\d)$/.exec(code);
  if (numpad) return `Num ${numpad[1]}`;
  return code;
}

/** `Numpad1` presses what `Digit1` does, as the toolbar always allowed; every other code stays as it is. */
export function normalizeCode(code: string): string {
  return code.replace(/^Numpad(\d)$/, 'Digit$1');
}
