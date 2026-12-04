import { Box } from '@mui/material';
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { appendPoint, hitStrokes, newStrokeId, type PenColor, type Stroke } from '../shared/model';
import { drawStroke, fitCanvas } from './draw';
import { themeColor } from './palette';

export type Tool = 'pen' | 'eraser';

/** Eraser radius in board pixels. */
export const ERASER_RADIUS = 10;

interface Gesture {
  kind: Tool;
  pointerId: number;
  stroke: Stroke;
  erased: Set<string>;
}

/** The drawing surface: committed strokes on one canvas, the live stroke and eraser ring on another. */
export function BoardCanvas({
  strokes,
  tool,
  color,
  width,
  onStroke,
  onErase,
  onPointerDown,
}: {
  strokes: readonly Stroke[];
  tool: Tool;
  color: PenColor;
  width: number;
  onStroke: (s: Stroke) => void;
  onErase: (ids: string[]) => void;
  onPointerDown?: () => void;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const liveRef = useRef<HTMLCanvasElement>(null);
  const strokesRef = useRef(strokes);
  const gesture = useRef<Gesture | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight });
    if (typeof ResizeObserver === 'undefined') {
      measure();
      return;
    }
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  const paintBase = useCallback(() => {
    const c = baseRef.current;
    if (!c) return;
    const g = fitCanvas(c, size.width, size.height);
    if (!g) return;
    const erased = gesture.current?.erased;
    for (const s of strokesRef.current) if (!erased?.has(s.id)) drawStroke(g, s);
  }, [size]);

  const paintLive = useCallback(
    (ring: { x: number; y: number } | null) => {
      const c = liveRef.current;
      if (!c) return;
      const g = fitCanvas(c, size.width, size.height);
      if (!g) return;
      const cur = gesture.current;
      if (cur?.kind === 'pen') drawStroke(g, cur.stroke);
      if (ring) {
        g.beginPath();
        g.arc(ring.x, ring.y, ERASER_RADIUS, 0, Math.PI * 2);
        g.strokeStyle = themeColor('--ek-ash');
        g.lineWidth = 1.5;
        g.stroke();
      }
    },
    [size],
  );

  useEffect(() => {
    strokesRef.current = strokes;
    paintBase();
  }, [strokes, paintBase]);

  useEffect(() => {
    if (tool === 'pen') paintLive(null);
  }, [tool, paintLive]);

  const point = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    // the panel may be scaled, so convert screen pixels back to board pixels
    const sx = r.width > 0 && el.clientWidth > 0 ? el.clientWidth / r.width : 1;
    const sy = r.height > 0 && el.clientHeight > 0 ? el.clientHeight / r.height : 1;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  };

  const erase = (cur: Gesture, x: number, y: number) => {
    const live = strokesRef.current.filter((s) => !cur.erased.has(s.id));
    const hits = hitStrokes(live, x, y, ERASER_RADIUS);
    if (!hits.length) return;
    for (const id of hits) cur.erased.add(id);
    paintBase();
  };

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    onPointerDown?.();
    if (e.button !== 0 || gesture.current) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const { x, y } = point(e);
    const cur: Gesture = {
      kind: tool,
      pointerId: e.pointerId,
      stroke: { id: newStrokeId(), color, width, points: [] },
      erased: new Set(),
    };
    gesture.current = cur;
    if (tool === 'pen') {
      appendPoint(cur.stroke.points, x, y);
      paintLive(null);
    } else {
      erase(cur, x, y);
      paintLive({ x, y });
    }
  };

  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const { x, y } = point(e);
    const cur = gesture.current;
    if (cur && cur.pointerId !== e.pointerId) return;
    if (tool === 'eraser') {
      if (cur) erase(cur, x, y);
      paintLive({ x, y });
      return;
    }
    if (cur && appendPoint(cur.stroke.points, x, y)) paintLive(null);
  };

  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cur = gesture.current;
    if (!cur || cur.pointerId !== e.pointerId) return;
    gesture.current = null;
    if (cur.kind === 'pen') {
      paintLive(null);
      onStroke(cur.stroke);
    } else {
      paintLive(e.type === 'pointerup' ? point(e) : null);
      if (cur.erased.size) onErase([...cur.erased]);
      else paintBase();
    }
  };

  return (
    <Box ref={boxRef} sx={{ position: 'absolute', inset: 0 }}>
      <Box
        component="canvas"
        ref={baseRef}
        sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' }}
      />
      <Box
        component="canvas"
        ref={liveRef}
        data-testid="whiteboard-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => !gesture.current && paintLive(null)}
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          cursor: tool === 'pen' ? 'crosshair' : 'none',
        }}
      />
    </Box>
  );
}
