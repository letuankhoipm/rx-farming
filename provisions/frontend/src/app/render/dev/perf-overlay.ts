import { Container, Text, Ticker } from 'pixi.js';
import { appFontFamily } from '../core/app-font.func';

const REFRESH_MS = 500;
const FONT_SIZE = 12;
const MARGIN = 6;

function countObjects(root: Container): number {
  let n = 0;
  const stack: Container[] = [root];
  while (stack.length) {
    const node = stack.pop()!;
    n += node.children.length;
    stack.push(...node.children);
  }
  return n;
}

/** Dev-only FPS and display-object counter. TODO(spec): Pixi v8 exposes no public draw-call counter. */
export class PerfOverlay {
  private readonly _text = new Text({ text: '', style: { fontFamily: appFontFamily(), fontSize: FONT_SIZE, fill: 0x00ff66 } });
  private _sinceRefresh = 0;
  private readonly _tick = (ticker: Ticker) => this._update(ticker);

  constructor(
    private readonly _stage: Container,
    private readonly _world: Container,
    private readonly _ticker: Ticker,
  ) {
    this._text.position.set(MARGIN, MARGIN);
    this._stage.addChild(this._text);
    this._ticker.add(this._tick);
  }

  public destroy(): void {
    this._ticker.remove(this._tick);
    this._text.destroy();
  }

  private _update(ticker: Ticker): void {
    this._sinceRefresh += ticker.deltaMS;
    if (this._sinceRefresh < REFRESH_MS) return;
    this._sinceRefresh = 0;
    this._text.text = `FPS ${ticker.FPS.toFixed(0)}  objects ${countObjects(this._world)}`;
  }
}
