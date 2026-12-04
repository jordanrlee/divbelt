/** One key or mouse button on the diagram, in key units (1 = one letter key). */
export interface InputKey {
  id: string;
  /** Short text printed on the key cap. */
  cap: string;
  /** Full name for lists and tooltips. */
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  device: 'keyboard' | 'mouse';
}

type Cell = { id: string; cap: string; name?: string; w?: number; h?: number } | { gap: number };

const k = (id: string, cap = id, w = 1, name = cap): Cell => ({ id, cap, w, name });
const tall = (id: string, cap: string, name: string): Cell => ({ id, cap, name, h: 2 });
const gap = (n: number): Cell => ({ gap: n });

/** Rows of a US ANSI full-size keyboard: start x, y, then cells left to right. */
export const KEYBOARD_ROWS: ReadonlyArray<{ x: number; y: number; cells: Cell[] }> = [
  {
    x: 0,
    y: 0,
    cells: [
      k('Escape', 'Esc', 1, 'Escape'),
      gap(1),
      ...['F1', 'F2', 'F3', 'F4'].map((f) => k(f)),
      gap(0.5),
      ...['F5', 'F6', 'F7', 'F8'].map((f) => k(f)),
      gap(0.5),
      ...['F9', 'F10', 'F11', 'F12'].map((f) => k(f)),
    ],
  },
  {
    x: 0,
    y: 1.5,
    cells: [
      k('`'),
      ...'1234567890'.split('').map((d) => k(d)),
      k('-'),
      k('='),
      k('Backspace', 'Backspace', 2),
    ],
  },
  {
    x: 0,
    y: 2.5,
    cells: [
      k('Tab', 'Tab', 1.5),
      ...'QWERTYUIOP'.split('').map((c) => k(c)),
      k('['),
      k(']'),
      k('\\', '\\', 1.5),
    ],
  },
  {
    x: 0,
    y: 3.5,
    cells: [
      k('CapsLock', 'Caps', 1.75, 'Caps Lock'),
      ...'ASDFGHJKL'.split('').map((c) => k(c)),
      k(';'),
      k("'"),
      k('Enter', 'Enter', 2.25),
    ],
  },
  {
    x: 0,
    y: 4.5,
    cells: [
      k('ShiftLeft', 'Shift', 2.25, 'Left Shift'),
      ...'ZXCVBNM'.split('').map((c) => k(c)),
      k(','),
      k('.'),
      k('/'),
      k('ShiftRight', 'Shift', 2.75, 'Right Shift'),
    ],
  },
  {
    x: 0,
    y: 5.5,
    cells: [
      k('CtrlLeft', 'Ctrl', 1.25, 'Left Ctrl'),
      k('MetaLeft', 'Win', 1.25, 'Left Windows'),
      k('AltLeft', 'Alt', 1.25, 'Left Alt'),
      k('Space', 'Space', 6.25),
      k('AltRight', 'Alt', 1.25, 'Right Alt'),
      k('MetaRight', 'Win', 1.25, 'Right Windows'),
      k('Menu', 'Menu', 1.25),
      k('CtrlRight', 'Ctrl', 1.25, 'Right Ctrl'),
    ],
  },
  {
    x: 15.25,
    y: 0,
    cells: [
      k('PrintScreen', 'PrtSc', 1, 'Print Screen'),
      k('ScrollLock', 'ScrLk', 1, 'Scroll Lock'),
      k('Pause', 'Pause'),
    ],
  },
  {
    x: 15.25,
    y: 1.5,
    cells: [k('Insert', 'Ins', 1, 'Insert'), k('Home'), k('PageUp', 'PgUp', 1, 'Page Up')],
  },
  {
    x: 15.25,
    y: 2.5,
    cells: [k('Delete', 'Del', 1, 'Delete'), k('End'), k('PageDown', 'PgDn', 1, 'Page Down')],
  },
  { x: 16.25, y: 4.5, cells: [k('Up', 'Up', 1, 'Up arrow')] },
  {
    x: 15.25,
    y: 5.5,
    cells: [
      k('Left', 'Left', 1, 'Left arrow'),
      k('Down', 'Down', 1, 'Down arrow'),
      k('Right', 'Right', 1, 'Right arrow'),
    ],
  },
  {
    x: 18.5,
    y: 1.5,
    cells: [
      k('NumLock', 'Num', 1, 'Num Lock'),
      k('NumDivide', '/', 1, 'Num /'),
      k('NumMultiply', '*', 1, 'Num *'),
      k('NumSubtract', '-', 1, 'Num -'),
    ],
  },
  {
    x: 18.5,
    y: 2.5,
    cells: [
      k('num7', '7', 1, 'Num 7'),
      k('num8', '8', 1, 'Num 8'),
      k('num9', '9', 1, 'Num 9'),
      tall('NumAdd', '+', 'Num +'),
    ],
  },
  {
    x: 18.5,
    y: 3.5,
    cells: [k('num4', '4', 1, 'Num 4'), k('num5', '5', 1, 'Num 5'), k('num6', '6', 1, 'Num 6')],
  },
  {
    x: 18.5,
    y: 4.5,
    cells: [
      k('num1', '1', 1, 'Num 1'),
      k('num2', '2', 1, 'Num 2'),
      k('num3', '3', 1, 'Num 3'),
      tall('NumEnter', 'Enter', 'Num Enter'),
    ],
  },
  { x: 18.5, y: 5.5, cells: [k('num0', '0', 2, 'Num 0'), k('NumDecimal', '.', 1, 'Num .')] },
];

/** Width of the alphanumeric block every main row fills. */
export const MAIN_WIDTH = 15;
export const KEYBOARD_WIDTH = 22.5;
export const DIAGRAM_HEIGHT = 6.5;
/** Space between the keyboard and the mouse. */
export const MOUSE_GAP = 0.75;
export const MOUSE_WIDTH = 6.25;
export const DIAGRAM_WIDTH = KEYBOARD_WIDTH + MOUSE_GAP + MOUSE_WIDTH;

function place(): InputKey[] {
  const keys: InputKey[] = [];
  for (const row of KEYBOARD_ROWS) {
    let x = row.x;
    for (const c of row.cells) {
      if ('gap' in c) {
        x += c.gap;
        continue;
      }
      const w = c.w ?? 1;
      keys.push({
        id: c.id,
        cap: c.cap,
        name: c.name ?? c.cap,
        x,
        y: row.y,
        w,
        h: c.h ?? 1,
        device: 'keyboard',
      });
      x += w;
    }
  }
  return keys;
}

export const KEYBOARD_KEYS: readonly InputKey[] = place();

const MX = KEYBOARD_WIDTH + MOUSE_GAP;
const mouse = (
  id: string,
  cap: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
): InputKey => ({
  id,
  cap,
  name,
  x: MX + x,
  y,
  w,
  h,
  device: 'mouse',
});

/** The mouse body the buttons sit on, in diagram units. */
export const MOUSE_BODY = { x: MX + 1.25, y: 0, w: 5, h: DIAGRAM_HEIGHT } as const;

export const MOUSE_BUTTONS: readonly InputKey[] = [
  mouse('Mouse1', 'Left', 'Left mouse button', 1.25, 0, 2, 3),
  mouse('WheelUp', 'Up', 'Wheel up', 3.25, 0, 1, 1),
  mouse('Mouse3', 'Mid', 'Middle mouse button', 3.25, 1, 1, 1),
  mouse('WheelDown', 'Down', 'Wheel down', 3.25, 2, 1, 1),
  mouse('Mouse2', 'Right', 'Right mouse button', 4.25, 0, 2, 3),
  mouse('Mouse5', 'Fwd', 'Forward side button', 0, 3.5, 1, 1),
  mouse('Mouse4', 'Back', 'Back side button', 0, 4.5, 1, 1),
];

export const INPUTS: readonly InputKey[] = [...KEYBOARD_KEYS, ...MOUSE_BUTTONS];

const BY_ID = new Map(INPUTS.map((i) => [i.id, i]));

export const inputById = (id: string): InputKey | undefined => BY_ID.get(id);

/** The full name of a key or mouse button, or the id itself when it is not on the diagram. */
export const inputName = (id: string): string => BY_ID.get(id)?.name ?? id;

/** Diagram key for a canonical hotkey key name, such as "K", "F1", "num4" or "Plus". */
export function keyIdForHotkeyKey(key: string): string | null {
  if (key === 'Plus') return '=';
  const hit = BY_ID.get(key);
  return hit && hit.device === 'keyboard' ? hit.id : null;
}
