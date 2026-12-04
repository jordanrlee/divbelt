import { afterEach } from 'vitest';

// jsdom tests mount React trees; unmount them so tests never see each other's output
afterEach(async () => {
  if (!('document' in globalThis)) return;
  const { cleanup } = await import('@testing-library/react');
  cleanup();
});
