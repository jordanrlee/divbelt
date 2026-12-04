// @vitest-environment jsdom
import { APPEARANCE_DEFAULTS, type PanelSpec } from '@divbelt/core';
import type { PanelState } from '@divbelt/plugin-api/ui';
import { ThemeRoot } from '@divbelt/ui';
import { installFakeBridge } from '@divbelt/ui/testing';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PanelFrame } from '../src/renderer/overlay/PanelFrame';

const spec: PanelSpec = {
  id: 'panel',
  title: 'Notes',
  anchor: 'center',
  defaultSize: { width: 300, height: 200 },
  interactive: true,
};

const panel = (x: number, y: number): PanelState => ({
  id: 'notes/panel',
  open: true,
  layout: { rect: { x, y, width: 300, height: 200 }, opacity: 1, scale: 1 },
  props: null,
  openCount: 1,
});

const frame = (overlayScale: number, x: number, y: number) => {
  installFakeBridge();
  render(
    <ThemeRoot transparent appearance={{ ...APPEARANCE_DEFAULTS, overlayScale }}>
      <PanelFrame panel={panel(x, y)} spec={spec} editing={false}>
        body
      </PanelFrame>
    </ThemeRoot>,
  );
  return getComputedStyle(screen.getByTestId('panel-notes/panel'));
};

describe('PanelFrame panel size', () => {
  it('draws the saved rect as it is at 100%', () => {
    const s = frame(100, 900, 700);
    expect([s.left, s.top, s.width, s.height]).toEqual(['900px', '700px', '300px', '200px']);
    expect(s.transform).not.toContain('scale');
  });

  it('scales the frame from its corner and keeps it inside the window', () => {
    // jsdom's window is 1024 by 768
    const s = frame(130, 900, 700);
    expect(s.transform).toBe('scale(1.3)');
    expect(parseFloat(s.left) + 300 * 1.3).toBeCloseTo(1024);
    expect(parseFloat(s.top) + 200 * 1.3).toBeCloseTo(768);
    expect([s.width, s.height]).toEqual(['300px', '200px']);
  });

  it('leaves a panel that fits where it is', () => {
    const s = frame(120, 40, 30);
    expect([s.left, s.top, s.transform]).toEqual(['40px', '30px', 'scale(1.2)']);
  });
});
