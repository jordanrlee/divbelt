import type { Rarity } from '@divbelt/item-parser';
import type { SearchSpec } from '@divbelt/trade';

export interface Folder {
  id: number;
  name: string;
  /** The parent folder; folders nest one level at most. */
  parentId: number | null;
}

export interface TradeLink {
  id: number;
  name: string;
  url: string;
  /** The search the link was built from, when it came from an item. */
  spec: SearchSpec | null;
  folderId: number | null;
  favorite: boolean;
  createdAt: number;
  usedAt: number | null;
}

export interface LinkList {
  folders: Folder[];
  links: TradeLink[];
}

export interface LinkInput {
  name: string;
  url: string;
  folderId?: number | null;
  favorite?: boolean;
  spec?: SearchSpec | null;
}

export type LinkPatch = Partial<Pick<TradeLink, 'name' | 'url' | 'folderId' | 'favorite'>>;

/** A result the UI shows: the value on success, a user-facing sentence on failure. */
export type Outcome<T> = { ok: true; value: T } | { ok: false; error: string };

export interface ImportReport {
  added: Array<{ name: string; url: string }>;
  skipped: Array<{ name: string; reason: string }>;
}

/** The link the save panel shows, from the hovered item to the saved link. */
export interface Draft {
  /** Increases with every capture, so the panel can tell drafts apart. */
  id: number;
  state: 'loading' | 'ready' | 'saving' | 'saved' | 'error';
  error: string | null;
  item: { name: string | null; baseType: string; rarity: Rarity } | null;
  league: string;
  name: string;
  spec: SearchSpec | null;
  /** The saved link, once the user saves. */
  linkId: number | null;
  url: string | null;
}
