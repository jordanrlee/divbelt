export interface KeySender {
  /** One Ctrl+C, or Ctrl+Alt+C for the advanced copy. */
  copy(advanced: boolean): Promise<void>;
  /** One Ctrl+V; with focusSearch, a Ctrl+F first to focus the game's search box. */
  paste(focusSearch: boolean): Promise<void>;
}

export interface ClipboardLike {
  readText(): Promise<string>;
  writeText(text: string): Promise<void>;
}

export interface CaptureOptions {
  timeoutMs?: number;
  pollMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

const realSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Copies the hovered item: one copy key press, then reads and restores the clipboard. */
export class ItemCapture {
  private busy: Promise<string | null> | null = null;

  constructor(
    private readonly keys: KeySender,
    private readonly clipboard: ClipboardLike,
    private readonly opts: CaptureOptions = {},
  ) {}

  /** The item text, or null when the game put nothing item-like on the clipboard in time. */
  capture(advanced = false): Promise<string | null> {
    // a second press while one capture runs reuses it, so one press never sends two copies
    this.busy ??= this.run(advanced).finally(() => {
      this.busy = null;
    });
    return this.busy;
  }

  async paste(text: string, focusSearch: boolean): Promise<void> {
    const sleep = this.opts.sleep ?? realSleep;
    const previous = await this.clipboard.readText();
    await this.clipboard.writeText(text);
    try {
      await this.keys.paste(focusSearch);
      await sleep(120);
    } finally {
      await this.clipboard.writeText(previous);
    }
  }

  private async run(advanced: boolean): Promise<string | null> {
    const sleep = this.opts.sleep ?? realSleep;
    const previous = await this.clipboard.readText();
    await this.clipboard.writeText('');
    try {
      await this.keys.copy(advanced);
      const deadline = (this.opts.timeoutMs ?? 600) / (this.opts.pollMs ?? 20);
      for (let i = 0; i < deadline; i++) {
        const text = await this.clipboard.readText();
        if (text) return isItemText(text) ? text : null;
        await sleep(this.opts.pollMs ?? 20);
      }
      return null;
    } finally {
      await this.clipboard.writeText(previous);
    }
  }
}

export function isItemText(text: string): boolean {
  return /^Item Class:/m.test(text) && /^Rarity:/m.test(text);
}
