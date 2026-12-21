import { readFileSync } from 'node:fs';
import { type Component, getCapabilities, Image } from '@earendil-works/pi-tui';
import { ink } from './theme.ts';

/** The wordmark. Large on an empty screen, small once there is something to read. */
export class Header implements Component {
  #large: Image | undefined;
  #small: Image | undefined;
  #quiet: () => boolean;
  constructor(quiet: () => boolean) {
    this.#quiet = quiet;
  }
  /** Asked for at the first draw, when pi knows what the terminal can show. */
  #load() {
    if (this.#large || !getCapabilities().images) return;
    const png = readFileSync(new URL('../../assets/wordmark.png', import.meta.url)).toString('base64');
    const make = (rows: number) => new Image(png, 'image/png', { fallbackColor: ink }, { maxWidthCells: 60, maxHeightCells: rows });
    this.#large = make(5); this.#small = make(2);
  }
  render(width: number): string[] {
    this.#load();
    const small = this.#quiet() || width < 60 || (process.stdout.rows ?? 24) < 24;
    const image = small ? this.#small : this.#large;
    return image ? [...image.render(width), '', ''] : [ink('penguin'), '', ''];
  }
  invalidate() { this.#large?.invalidate(); this.#small?.invalidate(); }
}
