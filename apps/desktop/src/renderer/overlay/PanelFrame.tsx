import CloseRounded from '@mui/icons-material/CloseRounded';
import DragIndicatorRounded from '@mui/icons-material/DragIndicatorRounded';
import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import { scaledRect, type PanelSpec, type Rect } from '@divbelt/core';
import type { PanelState } from '@divbelt/plugin-api/ui';
import { invoke, RADIUS, useAppearance } from '@divbelt/ui';
import { useEffect, useRef, useState, type ReactNode, type PointerEvent as ReactPointerEvent } from 'react';

const HEADER = 36;

/** An overlay panel: positioned from its saved layout, draggable by its header, click-through unless interactive. */
export function PanelFrame({
  panel,
  spec,
  editing,
  children,
}: {
  panel: PanelState;
  spec: PanelSpec;
  editing: boolean;
  children: ReactNode;
}) {
  const [live, setLive] = useState<Rect | null>(null);
  const drag = useRef<{ mode: 'move' | 'resize'; x: number; y: number; start: Rect } | null>(null);
  const rect = live ?? panel.layout.rect;
  const scale = panel.layout.scale;
  // the appearance panel size scales the whole frame from its corner and keeps it on screen
  const ui = useAppearance().overlayScale / 100;
  const view = useViewport();
  const shown = ui === 1 ? rect : scaledRect(rect, ui, { x: 0, y: 0, ...view });
  const showFrame = spec.framed || editing;
  const card = !spec.bare || editing;
  const takesMouse = spec.interactive || editing;

  useEffect(() => {
    return () => {
      void invoke('overlay:interactive', null);
    };
  }, []);

  const begin = (mode: 'move' | 'resize', e: ReactPointerEvent) => {
    e.preventDefault();
    (e.target as Element).setPointerCapture(e.pointerId);
    drag.current = { mode, x: e.clientX, y: e.clientY, start: { ...rect, x: shown.x, y: shown.y } };
  };
  const onMove = (e: ReactPointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    const [rx, ry] = [dx / ui, dy / ui];
    setLive(
      d.mode === 'move'
        ? { ...d.start, x: d.start.x + dx, y: d.start.y + dy }
        : { ...d.start, width: Math.max(160, d.start.width + rx), height: Math.max(80, d.start.height + ry) },
    );
  };
  const end = () => {
    if (!drag.current) return;
    drag.current = null;
    if (live) void invoke('overlay:layout', panel.id, { rect: live }).finally(() => setLive(null));
  };

  return (
    <Box
      data-testid={`panel-${panel.id}`}
      onMouseEnter={() => takesMouse && void invoke('overlay:interactive', panel.id)}
      onMouseLeave={() => takesMouse && !drag.current && void invoke('overlay:interactive', null)}
      onMouseOver={(e) => {
        // in a click-through panel, only elements marked data-ek-hit take the mouse
        if (!takesMouse && (e.target as Element).closest('[data-ek-hit]'))
          void invoke('overlay:interactive', panel.id);
      }}
      onMouseOut={(e) => {
        if (!takesMouse && !(e.relatedTarget as Element | null)?.closest?.('[data-ek-hit]'))
          void invoke('overlay:interactive', null);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && spec.transient) void invoke('overlay:close', panel.id);
      }}
      sx={{
        position: 'absolute',
        left: shown.x,
        top: shown.y,
        width: shown.width / ui,
        height: shown.height / ui,
        transform: ui === 1 ? undefined : `scale(${ui})`,
        transformOrigin: 'top left',
        opacity: panel.layout.opacity,
        pointerEvents: takesMouse ? 'auto' : 'none',
        '& [data-ek-hit]': { pointerEvents: 'auto' },
        display: 'flex',
        flexDirection: 'column',
        bgcolor: card ? 'var(--ek-overlay-surface)' : 'transparent',
        border: card ? 1 : 0,
        borderColor: editing ? 'var(--ek-line-strong)' : 'var(--ek-line)',
        borderRadius: card ? `${RADIUS.panel}px` : 0,
        overflow: 'hidden',
        color: 'text.primary',
        boxShadow: card ? '0 12px 32px rgba(0,0,0,0.45)' : 'none',
      }}
    >
      {showFrame && (
        <Box
          onPointerDown={(e) => begin('move', e)}
          onPointerMove={onMove}
          onPointerUp={end}
          sx={{
            height: HEADER,
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            gap: 0.5,
            pl: 1,
            pr: 0.5,
            cursor: 'move',
            userSelect: 'none',
          }}
        >
          <DragIndicatorRounded fontSize="small" sx={{ color: 'text.secondary' }} />
          <Typography variant="body2" noWrap sx={{ flex: 1, fontWeight: 800 }} title={spec.title}>
            {spec.title}
          </Typography>
          <Tooltip title="Close">
            <IconButton
              size="small"
              aria-label="Close"
              data-testid={`panel-close-${panel.id}`}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => void invoke('overlay:close', panel.id)}
            >
              <CloseRounded fontSize="small" />
            </IconButton>
          </Tooltip>
        </Box>
      )}
      <Box sx={{ flex: 1, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
        <Box
          sx={{
            width: `${100 / scale}%`,
            height: `${100 / scale}%`,
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            overflow: 'auto',
          }}
        >
          {children}
        </Box>
      </Box>
      {(spec.resizable || editing) && (
        <Box
          onPointerDown={(e) => begin('resize', e)}
          onPointerMove={onMove}
          onPointerUp={end}
          aria-label="Resize"
          sx={{ position: 'absolute', right: 0, bottom: 0, width: 18, height: 18, cursor: 'nwse-resize' }}
        />
      )}
    </Box>
  );
}

/** The overlay page size, kept current as the window resizes. */
function useViewport(): { width: number; height: number } {
  const [size, setSize] = useState(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const on = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}
