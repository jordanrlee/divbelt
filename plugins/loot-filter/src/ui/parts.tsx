import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Tooltip, Typography } from '@mui/material';
import { IconAction } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import {
  beamOf,
  cssColor,
  DEFAULT_BACKGROUND,
  DEFAULT_TEXT,
  fontSizeOf,
  minimapIconOf,
  NAMED_RGB,
  parseColor,
  soundOf,
} from '../shared/style';
import type { SampleRarity } from '../shared/types';
import { SoundButton } from './sound';

export { PLUGIN } from './sound';

export const dialogPaper = { paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2.5 } } };

export function DialogHead({ title, sub, onClose }: { title: string; sub?: string; onClose: () => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5, minHeight: 40 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Typography variant="h3" noWrap>
          {title}
        </Typography>
        {sub && (
          <Typography variant="caption" color="text.secondary" noWrap component="div">
            {sub}
          </Typography>
        )}
      </Box>
      <IconAction title="Close" onClick={onClose} testId="loot-filter-dialog-close">
        <CloseRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

const named = (c: string) => NAMED_RGB[c] ?? NAMED_RGB.White!;

const SHAPES: Record<string, string> = {
  Circle: 'M8 2a6 6 0 1 0 0 12A6 6 0 0 0 8 2Z',
  Diamond: 'M8 1 15 8 8 15 1 8Z',
  Hexagon: 'M4.5 2h7L15 8l-3.5 6h-7L1 8Z',
  Square: 'M2.5 2.5h11v11h-11Z',
  Star: 'M8 1l2 4.6 5 .4-3.8 3.3 1.2 4.9L8 11.6 3.6 14.2l1.2-4.9L1 6l5-.4Z',
  Triangle: 'M8 1.5 15 14H1Z',
  Cross: 'M6 1.5h4v4.5h4.5v4H10v4.5H6V10H1.5V6H6Z',
  Moon: 'M10.5 1.5a6.5 6.5 0 1 0 4 11.6A5.2 5.2 0 0 1 10.5 1.5Z',
  Raindrop: 'M8 1C8 1 3 7.2 3 10a5 5 0 0 0 10 0C13 7.2 8 1 8 1Z',
  Kite: 'M8 1 13 6 8 15 3 6Z',
  Pentagon: 'M8 1.5 14.7 6.4 12.1 14.3H3.9L1.3 6.4Z',
  UpsideDownHouse: 'M2 2h12v6l-6 6.5L2 8Z',
};

/** A minimap icon drawn from its size, named color and shape. */
export function MinimapGlyph({ size, color, shape }: { size: string; color: string; shape: string }) {
  const px = size === '0' ? 18 : size === '1' ? 15 : 12;
  return (
    <Tooltip title={`Minimap icon: ${shape}, ${color}`}>
      <svg width={px} height={px} viewBox="0 0 16 16" aria-label="Minimap icon" role="img">
        <path d={SHAPES[shape] ?? SHAPES.Circle} fill={cssColor(named(color))} />
      </svg>
    </Tooltip>
  );
}

/** A light beam drawn as a thin column that fades upward. */
export function BeamGlyph({ color, temp }: { color: string; temp: boolean }) {
  const c = named(color);
  const id = `beam-${color}-${temp ? 't' : 'p'}`;
  return (
    <Tooltip title={`${temp ? 'Short beam' : 'Beam'}: ${color}`}>
      <svg width={10} height={22} viewBox="0 0 10 22" aria-label="Beam" role="img">
        <defs>
          <linearGradient id={id} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor={cssColor(c)} stopOpacity={1} />
            <stop offset="1" stopColor={cssColor(c)} stopOpacity={temp ? 0 : 0.25} />
          </linearGradient>
        </defs>
        <rect x={3} y={0} width={4} height={22} rx={2} fill={`url(#${id})`} />
      </svg>
    </Tooltip>
  );
}

/** How an item label looks in the game, drawn from a rule's style on a neutral ground. */
export function LabelPreview({
  style,
  name,
  rarity,
  scale = 0.5,
  hidden = false,
  testId,
}: {
  style: Record<string, string[]>;
  name: string;
  rarity: SampleRarity;
  scale?: number;
  hidden?: boolean;
  testId?: string;
}) {
  const text = parseColor(style.SetTextColor) ?? [...DEFAULT_TEXT[rarity], 255];
  const bg = parseColor(style.SetBackgroundColor) ?? DEFAULT_BACKGROUND;
  const border = parseColor(style.SetBorderColor);
  const font = fontSizeOf(style) * scale;
  const icon = minimapIconOf(style);
  const beam = beamOf(style);
  const sound = soundOf(style);
  return (
    <Box
      data-testid={testId}
      sx={{ display: 'inline-flex', alignItems: 'center', gap: 0.75, minWidth: 0, maxWidth: '100%' }}
    >
      <Box sx={{ width: 18, display: 'flex', justifyContent: 'center', flexShrink: 0 }}>
        {icon && <MinimapGlyph {...icon} />}
      </Box>
      <Box
        data-testid={testId ? `${testId}-label` : undefined}
        sx={{
          minWidth: 0,
          px: `${Math.max(3, font * 0.4)}px`,
          py: `${Math.max(1, font * 0.12)}px`,
          lineHeight: 1.15,
          fontWeight: 600,
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          opacity: hidden ? 0.45 : 1,
        }}
        style={{
          fontSize: `${font}px`,
          color: cssColor(text),
          backgroundColor: cssColor(bg),
          border: `${Math.max(1, Math.round(font / 12))}px solid ${border ? cssColor(border) : 'transparent'}`,
        }}
      >
        {name}
      </Box>
      <Box sx={{ width: 10, display: 'flex', flexShrink: 0 }}>{beam && <BeamGlyph {...beam} />}</Box>
      <Box sx={{ width: 18, display: 'flex', flexShrink: 0 }}>
        {sound && (
          <SoundButton sound={sound} variant="speaker" testId={testId ? `${testId}-sound` : undefined} />
        )}
      </Box>
    </Box>
  );
}

/** A dark ground behind label previews, like the floor of a zone. */
export function Ground({ height, children }: { height: number; children: ReactNode }) {
  return (
    <Box
      sx={{
        height,
        px: 1.5,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        bgcolor: 'var(--ek-void)',
        borderRadius: 'var(--ek-r-inner)',
        overflow: 'hidden',
      }}
    >
      {children}
    </Box>
  );
}

/** A fixed-height list that renders only the rows in view; rows have one fixed height. */
export function VirtualList<T>({
  items,
  rowHeight,
  height,
  render,
  testId,
  overscan = 6,
}: {
  items: readonly T[];
  rowHeight: number;
  height: number;
  render: (item: T, index: number) => ReactNode;
  testId?: string;
  overscan?: number;
}) {
  const [top, setTop] = useState(0);
  const first = Math.max(0, Math.floor(top / rowHeight) - overscan);
  const last = Math.min(items.length, Math.ceil((top + height) / rowHeight) + overscan);
  return (
    <Box
      data-testid={testId}
      onScroll={(e) => setTop(e.currentTarget.scrollTop)}
      sx={{ height, overflowY: 'auto', overflowX: 'hidden', position: 'relative' }}
    >
      <Box sx={{ height: items.length * rowHeight, position: 'relative' }}>
        {items.slice(first, last).map((item, k) => (
          <Box
            key={first + k}
            sx={{ position: 'absolute', left: 0, right: 0, top: (first + k) * rowHeight, height: rowHeight }}
          >
            {render(item, first + k)}
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export { errorText } from './errors';
