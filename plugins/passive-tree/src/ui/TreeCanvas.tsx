import { Box, Typography } from '@mui/material';
import { Trunc, useAppearance } from '@divbelt/ui';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type Ref,
} from 'react';
import type { CompactNode, CompactTree } from '../shared/types';
import { drawRadius, drawTree, readPalette, type Palette, type Scene, type SpriteSheet } from './render';
import {
  cardPosition,
  centreOn,
  fitCamera,
  NodeGrid,
  panBy,
  toWorld,
  zoomAt,
  ZOOM_STEP,
  type Camera,
  type Size,
} from './view';

export interface TreeCanvasHandle {
  fit(): void;
  zoom(factor: number): void;
  /** Centres the view on a node and zooms in to it. */
  focus(id: number): void;
}

export const KIND_LABEL: Record<CompactNode['kind'], string> = {
  normal: 'Passive',
  attribute: 'Attribute',
  notable: 'Notable',
  keystone: 'Keystone',
  jewel: 'Jewel socket',
  mastery: 'Mastery',
  classStart: 'Class start',
  ascendancyStart: 'Ascendancy start',
};

const DRAG_PX = 4;
const CARD_WIDTH = 300;
const PAN_KEY_PX = 120;

interface Props {
  tree: CompactTree;
  allocated: ReadonlySet<number>;
  matches: ReadonlySet<number>;
  area: string | null;
  sprites: SpriteSheet | null;
  /** The nodes a click on a node would add. */
  previewFor?: (id: number) => number[];
  /** One dim line under the stats, such as what a click does. */
  hintFor?: (id: number) => string | null;
  onNodeClick?: (id: number) => void;
  handle?: Ref<TreeCanvasHandle>;
}

/** The tree on a 2D canvas: wheel zoom at the cursor, drag to pan, keys to zoom, a hover card. */
export function TreeCanvas({
  tree,
  allocated,
  matches,
  area,
  sprites,
  previewFor,
  hintFor,
  onNodeClick,
  handle,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const size = useRef<Size>({ width: 0, height: 0 });
  const cam = useRef<Camera | null>(null);
  const frame = useRef(0);
  const palette = useRef<Palette | null>(null);
  const cursor = useRef({ x: 0, y: 0 });
  const drag = useRef<{ id: number; x: number; y: number; moved: boolean } | null>(null);
  const [hover, setHover] = useState<CompactNode | null>(null);
  const [preview, setPreview] = useState<ReadonlySet<number>>(new Set());

  const byId = useMemo(() => new Map(tree.nodes.map((n) => [n.id, n])), [tree]);
  const grid = useMemo(() => new NodeGrid(tree.nodes), [tree]);
  const scene = useRef<Scene | null>(null);
  const next: Scene = {
    nodes: tree.nodes,
    byId,
    edges: tree.edges,
    icons: tree.icons,
    allocated,
    preview,
    matches,
    hovered: hover?.id ?? null,
    area,
    sprites,
  };

  const paint = useCallback(() => {
    frame.current = 0;
    const c = canvasRef.current;
    const s = size.current;
    if (!c || !cam.current || !scene.current || s.width === 0 || s.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(s.width * dpr));
    const h = Math.max(1, Math.round(s.height * dpr));
    if (c.width !== w) c.width = w;
    if (c.height !== h) c.height = h;
    const g = c.getContext('2d');
    if (!g) return;
    palette.current ??= readPalette();
    drawTree(g, scene.current, cam.current, s, dpr, palette.current);
  }, []);

  const request = useCallback(() => {
    if (!frame.current) frame.current = requestAnimationFrame(paint);
  }, [paint]);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // a new accent repaints with the new theme colors
  const { accent } = useAppearance();
  useLayoutEffect(() => {
    palette.current = null;
    request();
  }, [accent, request]);

  const fit = useCallback(() => {
    if (size.current.width === 0) return;
    cam.current = fitCamera(tree.bounds, size.current);
    request();
  }, [tree, request]);

  // a new data version gets a fresh fitted view
  useEffect(() => {
    cam.current = null;
    if (size.current.width > 0) fit();
  }, [fit]);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      size.current = { width: box.clientWidth, height: box.clientHeight };
      if (!cam.current) fit();
      else request();
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    // a move to a screen with another pixel ratio needs a sharper backing store
    const mq = window.matchMedia?.(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mq?.addEventListener?.('change', request);
    return () => {
      ro.disconnect();
      mq?.removeEventListener?.('change', request);
    };
  }, [fit, request]);

  // the latest scene for the next frame; drawing never waits on React
  useLayoutEffect(() => {
    scene.current = next;
    request();
  });

  const zoom = useCallback(
    (factor: number, sx = size.current.width / 2, sy = size.current.height / 2) => {
      if (!cam.current) return;
      cam.current = zoomAt(cam.current, size.current, tree.bounds, factor, sx, sy);
      request();
    },
    [tree, request],
  );

  useImperativeHandle(
    handle,
    () => ({
      fit,
      zoom: (f: number) => zoom(f),
      focus: (id: number) => {
        const n = byId.get(id);
        if (!n || !cam.current) return;
        cam.current = centreOn(cam.current, n.x, n.y);
        request();
      },
    }),
    [fit, zoom, byId, request],
  );

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      zoom(Math.pow(ZOOM_STEP, -e.deltaY / 120), e.clientX - r.left, e.clientY - r.top);
    };
    c.addEventListener('wheel', onWheel, { passive: false });
    return () => c.removeEventListener('wheel', onWheel);
  }, [zoom]);

  const placeCard = useCallback(() => {
    const card = cardRef.current;
    if (!card) return;
    const pos = cardPosition(
      cursor.current,
      { width: card.offsetWidth || CARD_WIDTH, height: card.offsetHeight },
      size.current,
    );
    card.style.left = `${pos.left}px`;
    card.style.top = `${pos.top}px`;
  }, []);

  useLayoutEffect(placeCard, [hover, placeCard]);

  const setHovered = (n: CompactNode | null) => {
    if (n?.id === hover?.id) return;
    setHover(n);
    const path = n && previewFor ? previewFor(n.id) : [];
    setPreview(path.length || preview.size ? new Set(path) : preview);
  };

  const local = (e: ReactPointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const hitAt = (sx: number, sy: number) => {
    if (!cam.current) return null;
    const w = toWorld(cam.current, size.current, sx, sy);
    const n = grid.hit(w.x, w.y, 6 / cam.current.scale);
    return n &&
      Math.hypot(n.x - w.x, n.y - w.y) <= Math.max(drawRadius(n, cam.current.scale), 6 / cam.current.scale)
      ? n
      : null;
  };

  const down = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const p = local(e);
    drag.current = { id: e.pointerId, x: p.x, y: p.y, moved: false };
  };

  const move = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const p = local(e);
    const d = drag.current;
    if (d && d.id === e.pointerId) {
      if (!d.moved && Math.hypot(p.x - d.x, p.y - d.y) > DRAG_PX) {
        d.moved = true;
        setHovered(null);
        e.currentTarget.style.cursor = 'grabbing';
      }
      if (d.moved && cam.current) {
        cam.current = panBy(cam.current, p.x - cursor.current.x, p.y - cursor.current.y);
        request();
      }
      cursor.current = p;
      return;
    }
    cursor.current = p;
    const n = hitAt(p.x, p.y);
    e.currentTarget.style.cursor = n ? 'pointer' : 'grab';
    setHovered(n);
    if (n) placeCard();
  };

  const up = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    e.currentTarget.style.cursor = 'grab';
    if (d.moved || e.type !== 'pointerup') return;
    const n = hitAt(d.x, d.y);
    if (n && onNodeClick) {
      onNodeClick(n.id);
      setHover(null);
      setPreview(new Set());
    }
  };

  const keys = (e: ReactKeyboardEvent) => {
    const steps: Record<string, () => void> = {
      '+': () => zoom(ZOOM_STEP),
      '=': () => zoom(ZOOM_STEP),
      '-': () => zoom(1 / ZOOM_STEP),
      _: () => zoom(1 / ZOOM_STEP),
      '0': fit,
      ArrowLeft: () => cam.current && (cam.current = panBy(cam.current, PAN_KEY_PX, 0)),
      ArrowRight: () => cam.current && (cam.current = panBy(cam.current, -PAN_KEY_PX, 0)),
      ArrowUp: () => cam.current && (cam.current = panBy(cam.current, 0, PAN_KEY_PX)),
      ArrowDown: () => cam.current && (cam.current = panBy(cam.current, 0, -PAN_KEY_PX)),
    };
    const fn = steps[e.key];
    if (!fn || e.ctrlKey || e.altKey || e.metaKey) return;
    e.preventDefault();
    fn();
    request();
  };

  const hint = hover && hintFor ? hintFor(hover.id) : null;

  return (
    <Box
      ref={boxRef}
      tabIndex={0}
      onKeyDown={keys}
      aria-label="Passive tree. Plus and minus zoom, 0 fits, arrow keys pan."
      data-testid="tree-view"
      sx={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: 'var(--ek-well)',
        outline: 'none',
        '&:focus-visible': { boxShadow: '0 0 0 2px var(--ek-line-strong)' },
      }}
    >
      <Box
        component="canvas"
        ref={canvasRef}
        data-testid="tree-canvas"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={() => !drag.current && setHovered(null)}
        sx={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          display: 'block',
          touchAction: 'none',
          cursor: 'grab',
        }}
      />
      {hover && (
        <Box
          ref={cardRef}
          data-testid="tree-hover-card"
          sx={{
            position: 'absolute',
            width: CARD_WIDTH,
            p: 1.5,
            pointerEvents: 'none',
            bgcolor: 'var(--ek-obs1)',
            border: 1,
            borderColor: 'divider',
            borderRadius: 'var(--ek-r-inner)',
            display: 'flex',
            flexDirection: 'column',
            gap: 0.5,
          }}
        >
          <Trunc sx={{ fontWeight: 700 }}>{hover.name || KIND_LABEL[hover.kind]}</Trunc>
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 700 }}>
            {KIND_LABEL[hover.kind]}
          </Typography>
          {hover.stats.map((s, i) => (
            <Typography key={i} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
              {s}
            </Typography>
          ))}
          {hint && (
            <Typography variant="caption" sx={{ color: 'text.secondary', mt: 0.5 }}>
              {hint}
            </Typography>
          )}
        </Box>
      )}
    </Box>
  );
}
