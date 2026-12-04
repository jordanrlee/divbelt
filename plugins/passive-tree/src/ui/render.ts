import type { CompactEdge, CompactNode, TreeSprites } from '../shared/types';
import { NODE_RADIUS, toWorld, type Camera, type Size } from './view';

/** Colors the canvas uses, read from the theme variables. */
export interface Palette {
  bg: string;
  edge: string;
  edgeLit: string;
  edgePreview: string;
  node: string;
  nodeLine: string;
  nodeLineStrong: string;
  lit: string;
  litLine: string;
  preview: string;
  match: string;
  hover: string;
}

const VARS: Record<keyof Palette, string> = {
  bg: '--ek-well',
  edge: '--ek-obs4',
  edgeLit: '--ek-crimson',
  edgePreview: '--ek-ash-dim',
  node: '--ek-obs2',
  nodeLine: '--ek-ash-dim',
  nodeLineStrong: '--ek-ash',
  lit: '--ek-blood',
  litLine: '--ek-scarlet',
  preview: '--ek-obs4',
  match: '--ek-warn',
  hover: '--ek-bone',
};

/** Reads the palette from the document's theme variables. */
export function readPalette(): Palette {
  const css = getComputedStyle(document.documentElement);
  const out = {} as Palette;
  for (const [k, v] of Object.entries(VARS) as Array<[keyof Palette, string]>)
    out[k] = css.getPropertyValue(v).trim() || 'gray';
  return out;
}

export interface SpriteSheet {
  image: CanvasImageSource;
  frames: TreeSprites['frames'];
}

export interface Scene {
  nodes: readonly CompactNode[];
  byId: ReadonlyMap<number, CompactNode>;
  edges: readonly CompactEdge[];
  icons: readonly string[];
  allocated: ReadonlySet<number>;
  /** Nodes a click would add. */
  preview: ReadonlySet<number>;
  matches: ReadonlySet<number>;
  hovered: number | null;
  /** The ascendancy area in use; other ascendancy areas draw dim. */
  area: string | null;
  sprites: SpriteSheet | null;
}

const DIM_ALPHA = 0.35;
/** Smallest drawn node radius in screen pixels, by importance. */
const MIN_PX = { small: 1.1, notable: 2.2, keystone: 3.4 } as const;
/** Screen radius of a normal node under which nodes draw as plain dots. */
const FAR_PX = 3;
/** Screen radius from which node icons are drawn. */
const ICON_PX = 9;

const minPx = (n: CompactNode) =>
  n.kind === 'keystone' || n.kind === 'classStart'
    ? MIN_PX.keystone
    : n.kind === 'notable' || n.kind === 'jewel'
      ? MIN_PX.notable
      : MIN_PX.small;

/** Drawn radius of a node in world units at a scale. */
export const drawRadius = (n: CompactNode, scale: number) => Math.max(NODE_RADIUS[n.kind], minPx(n) / scale);

const SPRITE_PREFIX: Record<string, string[]> = {
  keystone: ['keystoneActive', 'notableActive', 'normalActive'],
  notable: ['notableActive', 'keystoneActive', 'normalActive'],
};
const DEFAULT_PREFIX = ['normalActive', 'notableActive', 'keystoneActive'];

function frameOf(sheet: SpriteSheet, n: CompactNode, path: string) {
  for (const p of SPRITE_PREFIX[n.kind] ?? DEFAULT_PREFIX) {
    const f = sheet.frames[`${p}:${path}`];
    if (f) return f;
  }
  return null;
}

function traceEdge(g: CanvasRenderingContext2D, e: CompactEdge, a: CompactNode, b: CompactNode) {
  g.moveTo(a.x, a.y);
  if (!e.arc) {
    g.lineTo(b.x, b.y);
    return;
  }
  const { cx, cy, r } = e.arc;
  const t0 = Math.atan2(a.y - cy, a.x - cx);
  const t1 = Math.atan2(b.y - cy, b.x - cx);
  let d = t1 - t0;
  if (d > Math.PI) d -= Math.PI * 2;
  else if (d < -Math.PI) d += Math.PI * 2;
  g.arc(cx, cy, r, t0, t1, d < 0);
}

function traceNode(g: CanvasRenderingContext2D, n: CompactNode, r: number) {
  if (n.kind === 'jewel') {
    g.moveTo(n.x, n.y - r);
    g.lineTo(n.x + r, n.y);
    g.lineTo(n.x, n.y + r);
    g.lineTo(n.x - r, n.y);
    g.closePath();
    return;
  }
  g.moveTo(n.x + r, n.y);
  g.arc(n.x, n.y, r, 0, Math.PI * 2);
}

type NodeState = 'lit' | 'preview' | 'base';

interface Bucket {
  fill: string;
  line: string;
  width: number;
  alpha: number;
  nodes: CompactNode[];
}

/** Paints the tree onto a context sized `size` in CSS pixels at device ratio `dpr`. */
export function drawTree(
  g: CanvasRenderingContext2D,
  scene: Scene,
  cam: Camera,
  size: Size,
  dpr: number,
  pal: Palette,
): void {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.globalAlpha = 1;
  g.fillStyle = pal.bg;
  g.fillRect(0, 0, size.width, size.height);
  const k = cam.scale * dpr;
  g.setTransform(
    k,
    0,
    0,
    k,
    dpr * (size.width / 2 - cam.x * cam.scale),
    dpr * (size.height / 2 - cam.y * cam.scale),
  );
  const px = 1 / cam.scale;
  const pad = 120 + 8 * px;
  const tl = toWorld(cam, size, 0, 0);
  const br = toWorld(cam, size, size.width, size.height);
  const inView = (x: number, y: number, m = pad) =>
    x > tl.x - m && x < br.x + m && y > tl.y - m && y < br.y + m;
  const dim = (n: CompactNode) => n.asc !== null && n.asc !== scene.area;
  const { allocated, preview } = scene;

  // edges, culled by the box of their two ends
  const sets: Record<'base' | 'dim' | 'lit' | 'preview', CompactEdge[]> = {
    base: [],
    dim: [],
    lit: [],
    preview: [],
  };
  for (const e of scene.edges) {
    const a = scene.byId.get(e.from);
    const b = scene.byId.get(e.to);
    if (!a || !b) continue;
    const m = e.arc ? pad + e.arc.r * 0.3 : pad;
    if (Math.max(a.x, b.x) < tl.x - m || Math.min(a.x, b.x) > br.x + m) continue;
    if (Math.max(a.y, b.y) < tl.y - m || Math.min(a.y, b.y) > br.y + m) continue;
    const litA = allocated.has(a.id);
    const litB = allocated.has(b.id);
    if (litA && litB) sets.lit.push(e);
    else if ((preview.has(a.id) || litA) && (preview.has(b.id) || litB)) sets.preview.push(e);
    else sets[dim(a) ? 'dim' : 'base'].push(e);
  }
  const strokeEdges = (list: CompactEdge[], color: string, width: number, alpha: number) => {
    if (!list.length) return;
    g.globalAlpha = alpha;
    g.beginPath();
    for (const e of list) traceEdge(g, e, scene.byId.get(e.from)!, scene.byId.get(e.to)!);
    g.strokeStyle = color;
    g.lineWidth = width;
    g.lineCap = 'round';
    g.stroke();
  };
  const thin = Math.max(6, 1 * px);
  strokeEdges(sets.dim, pal.edge, thin, DIM_ALPHA);
  strokeEdges(sets.base, pal.edge, thin, 1);
  strokeEdges(sets.preview, pal.edgePreview, Math.max(8, 1.5 * px), 1);
  strokeEdges(sets.lit, pal.edgeLit, Math.max(10, 2 * px), 1);

  // nodes, grouped by look so each group is one path
  const buckets = new Map<string, Bucket>();
  const far = NODE_RADIUS.normal * cam.scale < FAR_PX;
  const visible: CompactNode[] = [];
  for (const n of scene.nodes) {
    if (!inView(n.x, n.y)) continue;
    visible.push(n);
    const state: NodeState = allocated.has(n.id) ? 'lit' : preview.has(n.id) ? 'preview' : 'base';
    const strong = n.kind === 'notable' || n.kind === 'keystone' || n.kind === 'classStart';
    const faded = state === 'base' && dim(n);
    const key = `${state}|${strong ? 1 : 0}|${faded ? 1 : 0}|${n.kind === 'classStart' ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      // far out, nodes are dots without an outline
      const base = far ? (strong ? pal.nodeLine : pal.edge) : pal.node;
      const fill = state === 'lit' ? pal.litLine : state === 'preview' ? pal.edgePreview : base;
      const nearFill = state === 'lit' ? pal.lit : state === 'preview' ? pal.preview : base;
      const line = state === 'lit' ? pal.litLine : strong ? pal.nodeLineStrong : pal.nodeLine;
      const width = (strong ? 2 : 1.25) * px * (state === 'lit' ? 1.4 : 1);
      b = {
        fill: far ? fill : nearFill,
        line,
        width: far && n.kind !== 'classStart' ? 0 : width,
        alpha: faded ? DIM_ALPHA : 1,
        nodes: [],
      };
      buckets.set(key, b);
    }
    b.nodes.push(n);
  }
  for (const [key, b] of buckets) {
    if (key.endsWith('|1')) continue; // class starts are rings only
    g.globalAlpha = b.alpha;
    g.beginPath();
    for (const n of b.nodes) traceNode(g, n, drawRadius(n, cam.scale));
    g.fillStyle = b.fill;
    g.fill();
  }

  const sheet = scene.sprites;
  if (sheet) {
    for (const n of visible) {
      const r = drawRadius(n, cam.scale);
      if (n.icon < 0 || r * cam.scale < ICON_PX || n.kind === 'classStart') continue;
      const f = frameOf(sheet, n, scene.icons[n.icon] ?? '');
      if (!f) continue;
      g.globalAlpha = allocated.has(n.id) ? 1 : dim(n) ? DIM_ALPHA * 0.6 : 0.55;
      g.save();
      g.beginPath();
      g.arc(n.x, n.y, r * 0.86, 0, Math.PI * 2);
      g.clip();
      const s = r * 1.72;
      g.drawImage(sheet.image, f[0], f[1], f[2], f[3], n.x - s / 2, n.y - s / 2, s, s);
      g.restore();
    }
  }

  for (const b of buckets.values()) {
    if (!b.width) continue;
    g.globalAlpha = b.alpha;
    g.beginPath();
    for (const n of b.nodes) traceNode(g, n, drawRadius(n, cam.scale));
    g.strokeStyle = b.line;
    g.lineWidth = b.width;
    g.stroke();
  }

  const ring = (ids: Iterable<number>, color: string, width: number) => {
    g.globalAlpha = 1;
    g.beginPath();
    let any = false;
    for (const id of ids) {
      const n = scene.byId.get(id);
      if (!n || !inView(n.x, n.y)) continue;
      traceNode(g, n, drawRadius(n, cam.scale) + 5 * px);
      any = true;
    }
    if (!any) return;
    g.strokeStyle = color;
    g.lineWidth = width * px;
    g.stroke();
  };
  ring(scene.matches, pal.match, 2.5);
  if (scene.hovered !== null) ring([scene.hovered], pal.hover, 2);
  g.globalAlpha = 1;
}
