/** A page of the app that reads the active build, and what it reads. */
export interface ToolLink {
  page: string;
  name: string;
  uses: string;
}

/** The pages that read the active build, in the order the summary lists them. */
export const BUILD_TOOLS: readonly ToolLink[] = [
  {
    page: 'tool:inventory-value/inventory',
    name: 'Inventory value',
    uses: 'Prices the worn items, jewels and socketed runes with poe.ninja',
  },
  {
    page: 'tool:passive-tree/tree',
    name: 'Passive tree',
    uses: 'Draws the allocated passives, class and ascendancy',
  },
  {
    page: 'tool:pob/pob',
    name: 'Path of Building',
    uses: 'Shows the stats, items, skills and notes',
  },
  {
    page: 'tool:compare-item/worn',
    name: 'Compare item',
    uses: 'Compares a hovered item with the worn one',
  },
  {
    page: 'tool:quick-upgrade/quick-upgrade',
    name: 'Quick upgrade',
    uses: 'Searches upgrades for the slot of a hovered item',
  },
  {
    page: 'tool:heatmap/heatmap',
    name: 'Heatmap',
    uses: 'Opens the poe.ninja heatmap of the class',
  },
  {
    page: 'tool:instilling/instilling',
    name: 'Instilling',
    uses: 'Marks the recipe of the amulet anointment',
  },
];

/** True for a page of the list, so the UI cannot open any other page. */
export const isToolPage = (page: unknown): page is string =>
  typeof page === 'string' && BUILD_TOOLS.some((t) => t.page === page);
