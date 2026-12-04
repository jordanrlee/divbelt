import { GETTING_STARTED } from '../shared/getting-started';
import { buildGuides, guideFromMarkdown, type Guide } from '../shared/guides';

// the tool specs are bundled as text at build time
const FILES = import.meta.glob<string>('../../../../docs/features/*.md', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export const GETTING_STARTED_GUIDE: Guide = guideFromMarkdown('getting-started', GETTING_STARTED);

/** A guide per tool, sorted by title. */
export const TOOL_GUIDES: Guide[] = buildGuides(FILES);

/** Getting started first, then every tool guide. */
export const ALL_GUIDES: Guide[] = [GETTING_STARTED_GUIDE, ...TOOL_GUIDES];
