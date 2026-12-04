// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeRoot } from '@divbelt/ui';
import { installFakeBridge, renderWithTheme } from '@divbelt/ui/testing';
import { errorText } from '../src/ui/errors';
import { LabelPreview } from '../src/ui/parts';
import { player } from '../src/ui/sound';
import { StyleEditor } from '../src/ui/StyleEditor';

/** A stand-in for the Web Audio API; the player keeps one context, so the record is shared. */
class FakeAudio {
  static failDecode = false;
  static gains: number[] = [];
  static started = 0;
  static stopped = 0;
  static sources: Array<{ onended: (() => void) | null }> = [];
  static lastGain: { gain: { value: number } } | null = null;
  state = 'running';
  destination = {};

  async decodeAudioData() {
    if (FakeAudio.failDecode) throw new Error('bad data');
    return { duration: 1 };
  }

  createGain() {
    FakeAudio.lastGain = { gain: { value: 1 }, connect: vi.fn() } as never;
    return FakeAudio.lastGain;
  }

  createBufferSource() {
    let gain: { gain: { value: number } } | null = null;
    const s = {
      buffer: null,
      onended: null as (() => void) | null,
      connect: (g: { gain: { value: number } }) => (gain = g),
      start: () => {
        FakeAudio.started++;
        FakeAudio.gains.push(gain!.gain.value);
      },
      stop: () => FakeAudio.stopped++,
    };
    FakeAudio.sources.push(s);
    return s;
  }

  async resume() {}
}

const WAV = btoa('RIFFdata');

beforeEach(() => {
  FakeAudio.failDecode = false;
  FakeAudio.gains = [];
  FakeAudio.started = 0;
  FakeAudio.stopped = 0;
  FakeAudio.sources = [];
  vi.stubGlobal('AudioContext', FakeAudio);
});

afterEach(() => {
  act(() => player.stop());
  vi.unstubAllGlobals();
});

const editor = (style: Record<string, string[]>) =>
  renderWithTheme(<StyleEditor style={style} onPatch={() => {}} />);

describe('error messages', () => {
  it('drops the prefixes the bridge adds', () => {
    const msg = "Error invoking remote method 'plugin:invoke': Error: The file was not found.";
    expect(errorText(new Error(msg))).toBe('The file was not found.');
    expect(errorText(new Error('Plain words: with a colon.'))).toBe('Plain words: with a colon.');
    expect(errorText('TypeError: bad')).toBe('bad');
  });
});

describe('playing alert sounds', () => {
  it('plays the picked built-in sound at its volume, and a second click stops it', async () => {
    const alert = vi.fn(async () => ({ mime: 'audio/ogg', data: WAV }));
    installFakeBridge({}, { 'alert-sound': alert });
    const view = editor({ PlayAlertSound: ['5', '150'] });
    const play = screen.getByTestId('loot-filter-style-play');
    expect(play.getAttribute('aria-label')).toBe('Play sound 5');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('playing'));
    expect(alert).toHaveBeenCalledWith(5);
    expect(FakeAudio.gains).toEqual([0.5]);
    expect(FakeAudio.started).toBe(1);
    expect(play.getAttribute('aria-label')).toBe('Stop');
    view.rerender(
      <ThemeRoot>
        <StyleEditor style={{ PlayAlertSound: ['5', '60'] }} onPatch={() => {}} />
      </ThemeRoot>,
    );
    expect(FakeAudio.lastGain!.gain.value).toBeCloseTo(0.2);
    fireEvent.click(play);
    expect(FakeAudio.stopped).toBe(1);
    expect(play.getAttribute('data-state')).toBe('idle');
  });

  it('goes back to idle when the sound ends, and keeps a decoded built-in sound', async () => {
    const alert = vi.fn(async () => ({ mime: 'audio/ogg', data: WAV }));
    installFakeBridge({}, { 'alert-sound': alert });
    editor({ PlayAlertSound: ['2', '300'] });
    const play = screen.getByTestId('loot-filter-style-play');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('playing'));
    act(() => FakeAudio.sources.at(-1)!.onended!());
    expect(play.getAttribute('data-state')).toBe('idle');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('playing'));
    expect(alert).toHaveBeenCalledTimes(1);
  });

  it('plays a custom file by its name in the filter', async () => {
    const custom = vi.fn(async () => ({ mime: 'audio/mpeg', data: WAV }));
    installFakeBridge({}, { 'custom-sound': custom });
    editor({ CustomAlertSound: ['sounds/drop.mp3', '0'] });
    const play = screen.getByTestId('loot-filter-style-play');
    expect(play.getAttribute('aria-label')).toBe('Play sound file sounds/drop.mp3');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('playing'));
    expect(custom).toHaveBeenCalledWith('sounds/drop.mp3');
    expect(FakeAudio.gains).toEqual([0]);
  });

  it('shows why a sound cannot play', async () => {
    installFakeBridge(
      {},
      {
        'alert-sound': async () => {
          throw new Error('Path of Exile 2 was not found, so its alert sounds cannot play here.');
        },
      },
    );
    editor({ PlayAlertSound: ['9'] });
    const play = screen.getByTestId('loot-filter-style-play');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('error'));
    expect(await screen.findByRole('tooltip')).toHaveProperty(
      'textContent',
      'Path of Exile 2 was not found, so its alert sounds cannot play here.',
    );
  });

  it('says so when the file does not decode', async () => {
    installFakeBridge({}, { 'custom-sound': async () => ({ mime: 'audio/mpeg', data: WAV }) });
    editor({ CustomAlertSound: ['broken.mp3'] });
    FakeAudio.failDecode = true;
    const play = screen.getByTestId('loot-filter-style-play');
    fireEvent.click(play);
    await waitFor(() => expect(play.getAttribute('data-state')).toBe('error'));
    expect(await screen.findByRole('tooltip')).toHaveProperty(
      'textContent',
      'This sound file cannot be played.',
    );
  });

  it('keeps a positional sound positional when another sound is picked', async () => {
    installFakeBridge({}, {});
    const onPatch = vi.fn();
    renderWithTheme(<StyleEditor style={{ PlayAlertSoundPositional: ['2', '0'] }} onPatch={onPatch} />);
    const input = screen.getByTestId('loot-filter-style-sound');
    fireEvent.mouseDown(within(input.parentElement!).getByRole('combobox'));
    fireEvent.click(within(await screen.findByRole('listbox')).getByRole('option', { name: 'Sound 4' }));
    expect(onPatch).toHaveBeenCalledWith(
      expect.objectContaining({ PlayAlertSoundPositional: ['4', '0'], PlayAlertSound: null }),
    );
  });

  it('hides the play button while the rule has no sound', () => {
    installFakeBridge({}, {});
    editor({});
    const play = screen.getByTestId('loot-filter-style-play');
    expect(getComputedStyle(play.parentElement!).visibility).toBe('hidden');
  });

  it('plays from the speaker beside a label preview without picking the row', async () => {
    const alert = vi.fn(async () => ({ mime: 'audio/ogg', data: WAV }));
    installFakeBridge({}, { 'alert-sound': alert });
    const row = vi.fn();
    renderWithTheme(
      <div onClick={row}>
        <LabelPreview
          style={{ PlayAlertSound: ['1', '300'] }}
          name="Divine Orb"
          rarity="currency"
          testId="p"
        />
      </div>,
    );
    const speaker = screen.getByTestId('p-sound');
    expect(speaker.getAttribute('aria-label')).toBe('Play sound 1');
    fireEvent.click(speaker);
    await waitFor(() => expect(speaker.getAttribute('data-state')).toBe('playing'));
    expect(alert).toHaveBeenCalledWith(1);
    expect(row).not.toHaveBeenCalled();
  });
});
