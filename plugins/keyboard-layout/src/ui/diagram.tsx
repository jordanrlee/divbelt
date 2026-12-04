import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import { invoke, useEvent, usePluginData } from '@divbelt/ui';
import { memo, useEffect, useState } from 'react';
import {
  keyMap,
  layerMods,
  layerOf,
  MODIFIERS,
  type KeyboardState,
  type KeyInfo,
  type KeyKind,
  type Layer,
  type Modifier,
  type ToolHotkey,
} from '../shared/bindings';
import { DIAGRAM_HEIGHT, DIAGRAM_WIDTH, INPUTS, MOUSE_BODY, type InputKey } from '../shared/layout';

export const PLUGIN = 'keyboard-layout';

/** The bindings from the main side; reloads when they or the app hotkeys change. */
export function useKeyboardState(): KeyboardState | null {
  const { data, reload } = usePluginData<KeyboardState>(PLUGIN, 'state', [], ['changed']);
  useEvent('hotkeys:state', () => reload());
  return data;
}

/** Tool names by plugin id, so a hotkey can say which tool it belongs to. */
export function useToolNames(): Record<string, string> {
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    let alive = true;
    invoke('plugins:list').then(
      (list) =>
        alive && setNames(Object.fromEntries((list ?? []).map((p) => [p.manifest.id, p.manifest.name]))),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, []);
  return names;
}

/** "Tool: action" for a tool hotkey. */
export const toolText = (t: ToolHotkey, names: Record<string, string>): string => {
  const name = names[t.pluginId];
  return name ? `${name}: ${t.label}` : t.label;
};

/** The fill and text color for each kind of key. */
export const FILL: Record<KeyKind | 'none' | 'held' | 'picked', { bg: string; fg: string }> = {
  none: { bg: 'var(--ek-obs2)', fg: 'var(--ek-ash-dim)' },
  held: { bg: 'var(--ek-obs3)', fg: 'var(--ek-bone)' },
  game: { bg: 'var(--ek-obs4)', fg: 'var(--ek-bone)' },
  tool: { bg: 'var(--ek-blood)', fg: 'var(--ek-bone)' },
  conflict: { bg: 'color-mix(in srgb, var(--ek-crit) 26%, var(--ek-obs2))', fg: 'var(--ek-crit)' },
  picked: { bg: 'var(--ek-bone)', fg: 'var(--ek-obs0)' },
};

const LEGEND: Array<{ kind: keyof typeof FILL; text: string }> = [
  { kind: 'game', text: 'Game binding' },
  { kind: 'tool', text: 'Tool hotkey' },
  { kind: 'conflict', text: 'Both on one key' },
  { kind: 'held', text: 'Held modifier' },
];

/** Explains the key fills. */
export function Legend() {
  return (
    <Box data-testid="kb-legend" sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'nowrap' }}>
      {LEGEND.map((l) => (
        <Box key={l.kind} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
          <Box sx={{ width: 14, height: 14, borderRadius: '4px', bgcolor: FILL[l.kind].bg, flexShrink: 0 }} />
          <Typography variant="caption" noWrap sx={{ color: 'text.secondary' }}>
            {l.text}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

/** Ctrl, Alt and Shift switches that pick a layer; `hit` lets them take clicks in a click-through panel. */
export function LayerSwitch({
  value,
  onChange,
  hit,
  testPrefix = 'kb-layer',
}: {
  value: Layer;
  onChange: (layer: Layer) => void;
  hit?: boolean;
  testPrefix?: string;
}) {
  const held = new Set<Modifier>(layerMods(value));
  const flip = (m: Modifier) => {
    const next = new Set(held);
    if (next.has(m)) next.delete(m);
    else next.add(m);
    onChange(layerOf(next));
  };
  return (
    <Box sx={{ display: 'flex', gap: 0.5 }}>
      {MODIFIERS.map((m) => {
        const on = held.has(m);
        return (
          <Tooltip key={m} title={on ? `Stop holding ${m}` : `Hold ${m}`}>
            <ButtonBase
              {...(hit ? { 'data-ek-hit': '' } : {})}
              aria-pressed={on}
              aria-label={m}
              data-testid={`${testPrefix}-${m}`}
              onClick={() => flip(m)}
              sx={{
                width: 56,
                height: 30,
                borderRadius: 'var(--ek-radius)',
                fontSize: 13,
                fontWeight: 800,
                bgcolor: on ? 'var(--ek-obs4)' : 'var(--ek-control)',
                color: on ? 'var(--ek-bone)' : 'var(--ek-ash)',
                '&:hover': { bgcolor: on ? 'var(--ek-obs4)' : 'var(--ek-obs3)' },
              }}
            >
              {m}
            </ButtonBase>
          </Tooltip>
        );
      })}
    </Box>
  );
}

/** What a key shows: the game action first, else the first tool hotkey. */
export function keyText(info: KeyInfo | undefined, names: Record<string, string>): string {
  if (!info) return '';
  if (info.game) return info.game.action;
  const first = info.tools[0];
  return first ? toolText(first, names) : '';
}

/** Every line a key tooltip shows. */
export function keyLines(info: KeyInfo | undefined, names: Record<string, string>): string[] {
  if (!info) return [];
  const lines: string[] = [];
  if (info.game) lines.push(info.game.note ? `${info.game.action} (${info.game.note})` : info.game.action);
  for (const t of info.tools) lines.push(toolText(t, names));
  return lines;
}

const HELD: Record<Modifier, string[]> = {
  Ctrl: ['CtrlLeft', 'CtrlRight'],
  Alt: ['AltLeft', 'AltRight'],
  Shift: ['ShiftLeft', 'ShiftRight'],
};

const pct = (n: number, of: number) => `${(n / of) * 100}%`;
/** A length in diagram units, scaled to the diagram's width. */
const unit = (n: number) => `calc(100cqw * ${n / DIAGRAM_WIDTH})`;

/** The keyboard and mouse with each key filled by what it does on one layer. */
export function Diagram({
  state,
  layer,
  names,
  picked,
  onPick,
  width = '100%',
  testId = 'kb-diagram',
}: {
  state: KeyboardState | null;
  layer: Layer;
  names: Record<string, string>;
  picked?: string | null;
  onPick?: (key: string) => void;
  width?: string;
  testId?: string;
}) {
  const map = state ? keyMap(state, layer) : new Map<string, KeyInfo>();
  const held = new Set(layerMods(layer).flatMap((m) => HELD[m]));
  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'relative',
        width,
        aspectRatio: `${DIAGRAM_WIDTH} / ${DIAGRAM_HEIGHT}`,
        containerType: 'inline-size',
      }}
    >
      <Box
        sx={{
          position: 'absolute',
          left: pct(MOUSE_BODY.x, DIAGRAM_WIDTH),
          top: pct(MOUSE_BODY.y, DIAGRAM_HEIGHT),
          width: pct(MOUSE_BODY.w, DIAGRAM_WIDTH),
          height: pct(MOUSE_BODY.h, DIAGRAM_HEIGHT),
          borderRadius: 'var(--ek-r-panel)',
          bgcolor: 'var(--ek-well)',
        }}
      />
      {INPUTS.map((key) => {
        const info = map.get(key.id);
        const kind = key.id === picked ? 'picked' : (info?.kind ?? (held.has(key.id) ? 'held' : 'none'));
        return (
          <KeyCap
            key={key.id}
            input={key}
            kind={kind}
            text={keyText(info, names)}
            extra={info ? info.tools.length + (info.game ? 1 : 0) - 1 : 0}
            lines={keyLines(info, names)}
            onPick={onPick}
          />
        );
      })}
    </Box>
  );
}

const KeyCap = memo(function KeyCap({
  input,
  kind,
  text,
  extra,
  lines,
  onPick,
}: {
  input: InputKey;
  kind: keyof typeof FILL;
  text: string;
  extra: number;
  lines: string[];
  onPick?: ((key: string) => void) | undefined;
}) {
  const fill = FILL[kind];
  const label = text ? `${input.name}: ${lines.join(', ')}` : input.name;
  const body = (
    <Box
      sx={{
        width: '100%',
        height: '100%',
        borderRadius: '8px',
        bgcolor: fill.bg,
        color: fill.fg,
        px: unit(0.08),
        py: unit(0.06),
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        textAlign: 'left',
        overflow: 'hidden',
      }}
    >
      <Box
        component="span"
        sx={{
          width: '100%',
          display: 'flex',
          gap: unit(0.08),
          fontSize: unit(0.25),
          lineHeight: 1.2,
          fontWeight: 700,
          opacity: text ? 0.75 : 1,
          whiteSpace: 'nowrap',
        }}
      >
        <Box component="span" sx={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {input.cap}
        </Box>
        {extra > 0 && (
          <Box component="span" sx={{ flexShrink: 0 }}>
            {`+${extra}`}
          </Box>
        )}
      </Box>
      <Box
        component="span"
        data-testid={`kb-key-text-${input.id}`}
        sx={{
          width: '100%',
          fontSize: unit(0.25),
          lineHeight: 1.15,
          fontWeight: 800,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: input.h > 1 ? 4 : 2,
          overflowWrap: 'anywhere',
        }}
      >
        {text}
      </Box>
    </Box>
  );
  const place = {
    position: 'absolute',
    left: pct(input.x, DIAGRAM_WIDTH),
    top: pct(input.y, DIAGRAM_HEIGHT),
    width: pct(input.w, DIAGRAM_WIDTH),
    height: pct(input.h, DIAGRAM_HEIGHT),
    p: unit(0.04),
  } as const;
  return (
    <Tooltip title={lines.length ? `${input.name}: ${lines.join('; ')}` : input.name} enterDelay={300}>
      {onPick ? (
        <ButtonBase
          data-testid={`kb-key-${input.id}`}
          data-kind={kind}
          aria-label={label}
          onClick={() => onPick(input.id)}
          sx={{ ...place, display: 'block', borderRadius: '8px' }}
        >
          {body}
        </ButtonBase>
      ) : (
        <Box data-testid={`kb-key-${input.id}`} data-kind={kind} aria-label={label} sx={place}>
          {body}
        </Box>
      )}
    </Tooltip>
  );
});
