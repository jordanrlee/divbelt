import { Box, Typography } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { labelWidth, sliceCenter, slicePath, WHEEL, WHEEL_SIZE } from '../shared/geometry';
import { displayLabel, type WheelItem } from '../shared/layouts';
import { ICONS } from './icons';

const LABEL_H = 58;
const HUB_W = (WHEEL.inner - 12) * 2;

/** The wheel drawn in SVG: one ring slice per item, filled when hovered or selected. */
export function WheelView({
  items,
  iconsOnly,
  selected = null,
  onPick,
  hub,
}: {
  items: readonly WheelItem[];
  iconsOnly: boolean;
  selected?: number | null;
  onPick: (index: number) => void;
  /** What the middle shows, given the slice under the mouse. */
  hub: (hovered: WheelItem | null) => ReactNode;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const hot = hovered !== null && hovered < items.length ? hovered : null;
  const width = labelWidth(Math.max(2, items.length));
  const fill = (i: number) =>
    i === hot ? 'var(--ek-blood)' : i === selected ? 'var(--ek-obs4)' : 'var(--ek-obs2)';

  return (
    <Box
      data-testid="wheel"
      sx={{ position: 'relative', width: WHEEL_SIZE, height: WHEEL_SIZE, flexShrink: 0, userSelect: 'none' }}
    >
      <svg
        width={WHEEL_SIZE}
        height={WHEEL_SIZE}
        viewBox={`0 0 ${WHEEL_SIZE} ${WHEEL_SIZE}`}
        style={{ position: 'absolute', inset: 0, display: 'block' }}
      >
        <circle cx={WHEEL.cx} cy={WHEEL.cy} r={WHEEL.inner - WHEEL.gap} fill="var(--ek-obs1)" />
        {items.length >= 2 &&
          items.map((it, i) => (
            <path
              key={i}
              d={slicePath(i, items.length)}
              fill={fill(i)}
              role="button"
              aria-label={displayLabel(it)}
              aria-pressed={i === selected}
              data-testid={`wheel-slice-${i + 1}`}
              data-hot={i === hot ? 'true' : undefined}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHovered(i)}
              onMouseLeave={() => setHovered((h) => (h === i ? null : h))}
              onClick={() => onPick(i)}
            />
          ))}
      </svg>
      {items.length >= 2 &&
        items.map((it, i) => {
          const c = sliceCenter(i, items.length);
          const { Icon } = ICONS[it.icon];
          const on = i === hot;
          return (
            <Box
              key={i}
              sx={{
                position: 'absolute',
                left: c.x - width / 2,
                top: c.y - LABEL_H / 2,
                width,
                height: LABEL_H,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                pointerEvents: 'none',
                color: on ? 'var(--ek-bone)' : 'var(--ek-ash)',
              }}
            >
              <Typography
                variant="caption"
                sx={{ lineHeight: '14px', height: 14, color: 'var(--ek-ash-dim)', fontWeight: 700 }}
              >
                {i + 1}
              </Typography>
              <Icon sx={{ fontSize: iconsOnly ? 28 : 22, height: 28 }} />
              <Typography
                noWrap
                sx={{
                  width: '100%',
                  height: 16,
                  lineHeight: '16px',
                  fontSize: 12,
                  fontWeight: 700,
                  textAlign: 'center',
                  color: on ? 'var(--ek-bone)' : 'text.primary',
                  visibility: iconsOnly ? 'hidden' : 'visible',
                }}
              >
                {displayLabel(it)}
              </Typography>
            </Box>
          );
        })}
      <Box
        sx={{
          position: 'absolute',
          left: WHEEL.cx - HUB_W / 2,
          top: WHEEL.cy - HUB_W / 2,
          width: HUB_W,
          height: HUB_W,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0.25,
          textAlign: 'center',
        }}
      >
        {hub(hot !== null ? items[hot]! : null)}
      </Box>
    </Box>
  );
}
