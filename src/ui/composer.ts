import { CustomEditor, type KeybindingsManager } from '@earendil-works/pi-coding-agent';
import type { AutocompleteItem, EditorTheme, TUI, TuiMouseEvent } from '@earendil-works/pi-tui';
import { frame, INSET, type Bar, type Zone } from './frame.ts';
import { listLines, windowOf } from './list.ts';

export type Actions = {
  bar(): Bar;
  /** Return true to keep the text away from pi. */
  submit(text: string): boolean;
  act(id: Zone['id']): void;
};

/** pi's editor keeps the text, history, paste and completion. This class only draws it the Arch way. */
export class Composer extends CustomEditor {
  /** Hands text to pi without looking at it, for pi's own commands. */
  direct?: (text: string) => void;
  #actions: Actions;
  #keys: KeybindingsManager;
  #zones: Zone[] = [];
  #textY = 0;
  #barY = 0;
  #listY = -1;

  constructor(tui: TUI, theme: EditorTheme, keys: KeybindingsManager, actions: Actions) {
    super(tui, theme, keys, { paddingX: 0 });
    this.#actions = actions;
    this.#keys = keys;
    // pi puts its own handler here once the editor is in place. Penguin looks at the text first.
    Object.defineProperty(this, 'onSubmit', {
      configurable: true,
      get: () => this.direct && ((text: string) => { if (!this.#actions.submit(text)) return this.direct!(text); }),
      set: (fn) => { this.direct = fn; },
    });
  }

  override setPaddingX() {}

  /** The open completion list, read from the base class. */
  get #open(): { filteredItems: AutocompleteItem[]; selectedIndex: number } | undefined {
    const self = this as any;
    return self.autocompleteState ? self.autocompleteList : undefined;
  }

  get listOpen() { return !!this.#open; }

  override handleInput(data: string) {
    if (this.#keys.matches(data, 'app.thinking.cycle')) return this.#actions.act('mode');
    if (this.#keys.matches(data, 'app.model.select')) return this.#actions.act('model');
    super.handleInput(data);
  }

  override render(width: number): string[] {
    const inner = Math.max(8, width - INSET * 2);
    const raw = super.render(inner);
    const count = (this as any).renderedVisibleLineCount as number;
    const out: string[] = [];
    const open = this.#open;
    this.#listY = -1;
    if (open) {
      out.push('');
      this.#listY = out.length;
      const slash = this.getText().trimStart().startsWith('/') && !this.getText().includes(' ');
      out.push(...listLines(open.filteredItems.map((i) => ({ name: (slash ? '/' : '') + i.label, note: i.description })), open.selectedIndex, width), '');
    }
    const box = frame(width, raw.slice(1, 1 + count), this.#actions.bar());
    this.#zones = box.zones;
    this.#textY = out.length + box.textAt;
    this.#barY = out.length + box.barAt;
    return [...out, ...box.lines];
  }

  override handleMouse(event: TuiMouseEvent) {
    const click = event.type === 'click' && event.button === 'left';
    const open = this.#open;
    if (open && this.#listY >= 0 && event.y >= this.#listY) {
      const { from, to } = windowOf(open.filteredItems.length, open.selectedIndex);
      const index = from + event.y - this.#listY;
      if (index < to) {
        if (click) { open.selectedIndex = index; super.handleInput('\r'); }
        return click ? { handled: true, focus: true } : undefined;
      }
    }
    if (click && Math.abs(event.y - this.#barY) <= 1) {
      const zone = this.#zones.find((z) => event.x >= z.from - 1 && event.x <= z.to && (event.y === this.#barY || z.id === 'send'));
      if (zone?.id === 'send') super.handleInput('\r');
      else if (zone) this.#actions.act(zone.id);
      return { handled: true, focus: true };
    }
    return super.handleMouse({ ...event, x: Math.max(0, event.x - INSET), y: event.y - this.#textY + 1, width: Math.max(8, event.width - INSET * 2) });
  }
}
