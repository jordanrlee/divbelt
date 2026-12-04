// @vitest-environment jsdom
import { useTheme } from '@mui/material/styles';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { installFakeBridge } from '../src/testing';
import { LiveThemeRoot, useAppearance } from '../src/theme/ThemeRoot';
import { ACCENT_PRESETS } from '../src/theme/tokens';

function Probe() {
  const t = useTheme();
  const a = useAppearance();
  return (
    <div data-testid="probe">
      {t.palette.primary.main} {a.overlayScale} {String(a.reducedMotion)}
    </div>
  );
}

const rootVar = (name: string) => {
  const css = [...document.querySelectorAll('style')].map((s) => s.textContent).join('\n');
  const all = [...css.matchAll(new RegExp(`${name}:\\s*([^;]+);`, 'g'))];
  return all.at(-1)?.[1]?.trim();
};

describe('LiveThemeRoot', () => {
  it('draws with the stored appearance and follows changes without a reload', async () => {
    const fake = installFakeBridge({ 'settings:get': () => ({ accent: 'azure', overlayScale: 120 }) });
    render(
      <LiveThemeRoot>
        <Probe />
      </LiveThemeRoot>,
    );
    expect((await screen.findByTestId('probe')).textContent).toBe(`${ACCENT_PRESETS.azure.main} 120 false`);
    expect(fake.calls).toContainEqual(['settings:get', ['appearance']]);
    expect(rootVar('--ek-accent')).toBe(ACCENT_PRESETS.azure.main);

    act(() =>
      fake.emit('settings:changed', {
        pluginId: 'appearance',
        values: { accent: 'violet', overlayScale: 100, reducedMotion: true },
      }),
    );
    expect(screen.getByTestId('probe').textContent).toBe(`${ACCENT_PRESETS.violet.main} 100 true`);
    expect(rootVar('--ek-scarlet')).toBe(ACCENT_PRESETS.violet.light);

    // other plugins' settings leave the theme alone
    act(() => fake.emit('settings:changed', { pluginId: 'notes', values: { accent: 'gold' } }));
    expect(screen.getByTestId('probe').textContent).toBe(`${ACCENT_PRESETS.violet.main} 100 true`);
  });

  it('falls back to the stock look for bad stored values', async () => {
    installFakeBridge({ 'settings:get': () => ({ accent: 'neon', overlayScale: 'big' }) });
    render(
      <LiveThemeRoot>
        <Probe />
      </LiveThemeRoot>,
    );
    expect((await screen.findByTestId('probe')).textContent).toBe(`${ACCENT_PRESETS.crimson.main} 100 false`);
  });
});
