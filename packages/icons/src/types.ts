import type { SvgIconComponent } from '@mui/icons-material';

/** One icon of a pack: a ready SVG component, one that loads on first use, or an image. */
export interface PackIcon {
  /** Lowercase a-z, 0-9 and "_"; unique within its pack. */
  name: string;
  /** Extra search words, such as game terms. */
  words: string;
  Svg?: SvgIconComponent;
  load?: () => Promise<SvgIconComponent>;
  /** An image URL; images keep their own colors. */
  src?: string;
}

/** A set of icons with its license; see the package README to add one. */
export interface IconPack {
  /** Lowercase a-z, 0-9 and "-"; part of every icon key outside the default pack. */
  id: string;
  name: string;
  license: string;
  url?: string;
  icons: readonly PackIcon[];
}
