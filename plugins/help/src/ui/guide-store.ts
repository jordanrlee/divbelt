let wanted: string | null = null;

/** Asks the Help page to show this guide the next time it opens. */
export function showGuideOnHelpPage(id: string): void {
  wanted = id;
}

/** The guide the Help page should show first, if one was asked for. */
export const wantedGuide = (): string | null => wanted;

/** Forgets the asked guide once the Help page shows it. */
export function clearWantedGuide(): void {
  wanted = null;
}
