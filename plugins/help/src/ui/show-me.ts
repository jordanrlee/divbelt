const RING = 'ek-show-me';
const SHOW_MS = 5000;

const find = (testId: string): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-testid="${testId}"]`);

// a test id often sits on the inner part of a field or button; the ring wraps the whole control
const CONTROL = '.MuiInputBase-root, .MuiButtonBase-root';
const shapeOf = (el: HTMLElement): HTMLElement => el.closest<HTMLElement>(CONTROL) ?? el;

/** True when the control is on the page now. */
export const isOnPage = (testId: string): boolean => find(testId) !== null;

/** Scrolls the control into view and rings it for a few seconds; false when it is not on the page. */
export function ringControl(testId: string): boolean {
  const el = find(testId);
  if (!el) return false;
  const shape = shapeOf(el);
  shape.scrollIntoView({ block: 'center', inline: 'nearest' });
  document.getElementById(RING)?.remove();
  const box = shape.getBoundingClientRect();
  const ring = document.createElement('div');
  ring.id = RING;
  ring.setAttribute('data-testid', RING);
  const pad = 6;
  Object.assign(ring.style, {
    position: 'fixed',
    zIndex: '2147483000',
    pointerEvents: 'none',
    left: `${box.left - pad}px`,
    top: `${box.top - pad}px`,
    width: `${box.width + pad * 2}px`,
    height: `${box.height + pad * 2}px`,
    border: '3px solid var(--ek-accent, #ffd24a)',
    borderRadius: '12px',
    boxShadow: '0 0 0 4000px rgba(0, 0, 0, 0.45)',
    transition: 'opacity 250ms',
  });
  document.body.appendChild(ring);
  const end = () => {
    ring.remove();
    window.removeEventListener('pointerdown', end, true);
    window.removeEventListener('keydown', end, true);
  };
  window.addEventListener('pointerdown', end, true);
  window.addEventListener('keydown', end, true);
  window.setTimeout(end, SHOW_MS);
  return true;
}
