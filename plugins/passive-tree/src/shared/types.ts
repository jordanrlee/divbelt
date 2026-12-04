import type { NodeKind } from '@divbelt/tree';

/** One passive as the UI draws and searches it. */
export interface CompactNode {
  id: number;
  x: number;
  y: number;
  kind: NodeKind;
  name: string;
  stats: string[];
  /** Ascendancy id such as "Witch2", or null for the main tree. */
  asc: string | null;
  links: number[];
  /** Index into `CompactTree.icons`, or -1 without an icon. */
  icon: number;
}

/** A connection; `arc` is the circle a curved edge follows, with its real radius. */
export interface CompactEdge {
  from: number;
  to: number;
  arc: { cx: number; cy: number; r: number } | null;
}

export interface CompactAscendancy {
  id: string;
  name: string;
  /** The ascendancy start node, or null when the data has none. */
  start: number | null;
}

export interface CompactClass {
  /** Index of the class in the tree data. */
  index: number;
  name: string;
  start: number | null;
  ascendancies: CompactAscendancy[];
}

/** The tree in the small shape sent to the UI once per data version. */
export interface CompactTree {
  /** Short hash of the downloaded file. */
  version: string;
  fetchedAt: number;
  bounds: { minX: number; minY: number; maxX: number; maxY: number };
  classes: CompactClass[];
  nodes: CompactNode[];
  edges: CompactEdge[];
  /** Icon art paths, referenced by index. */
  icons: string[];
}

/** Why the shown tree may be old: the download failed, or the new data was unreadable. */
export type StaleReason = 'offline' | 'format';

export interface TreeStatus {
  phase: 'loading' | 'ready' | 'error';
  version: string | null;
  fetchedAt: number | null;
  stale: StaleReason | null;
  error: string | null;
  refreshing: boolean;
}

/** Node icons: one sprite sheet image and the frame of each "kind:art path" key. */
export interface TreeSprites {
  version: string;
  image: string;
  frames: Record<string, [number, number, number, number]>;
}

/** The parts of the active build the tree page shows. */
export interface ActiveBuildView {
  character: string;
  className: string;
  ascendancy: string;
  level: number;
  /** Where the build came from, such as "Path of Building". */
  source: string;
  nodes: number[];
}

/** A plan as the planner holds it; `nodes` excludes the class and ascendancy starts. */
export interface PlanState {
  classIndex: number | null;
  ascendancyId: string | null;
  nodes: number[];
}

/** A plan saved under a name; the class is kept by name so it survives data updates. */
export interface SavedPlan {
  id: string;
  name: string;
  className: string;
  ascendancyId: string | null;
  nodes: number[];
  createdAt: number;
  updatedAt: number;
}

export type PlanInput = Pick<SavedPlan, 'className' | 'ascendancyId' | 'nodes'> & { name?: string };

export const NAME_MAX = 60;
