import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CODEC_PCM16,
  CODEC_VORBIS,
  crc32,
  findSetupHeader,
  modeBlockFlags,
  oggPages,
  pcmToWav,
  readBank,
  vorbisToOgg,
  type FsbSample,
} from '../src/main/fsb';
import { AlertSounds, BANK_PATH, customSound, NO_BANK, NO_GAME, UNREADABLE } from '../src/main/sounds';
import { previewGain, soundOf } from '../src/shared/style';
import { bank, BitWriter, fsb5, fsbPackets, setupHeader, tone } from './fsb-fixture';

const temp = () => mkdtempSync(join(tmpdir(), 'divbelt-sound-'));
const bytes = (s: string) => new TextEncoder().encode(s);
const b64 = (s: string) => Buffer.from(s, 'base64');

/** Reads Ogg pages back: checks each CRC and joins the packets with their page granule. */
function readOgg(b: Uint8Array) {
  const pages: Array<{ flags: number; granule: bigint; seq: number }> = [];
  const packets: Uint8Array[] = [];
  let open: number[] = [];
  let at = 0;
  while (at < b.length) {
    expect(String.fromCharCode(...b.subarray(at, at + 4))).toBe('OggS');
    const dv = new DataView(b.buffer, b.byteOffset + at);
    const n = b[at + 26]!;
    const lacing = [...b.subarray(at + 27, at + 27 + n)];
    const size = lacing.reduce((s, x) => s + x, 0);
    const page = b.slice(at, at + 27 + n + size);
    const crc = new DataView(page.buffer).getUint32(22, true);
    page.fill(0, 22, 26);
    expect(oggCrc(page)).toBe(crc);
    pages.push({ flags: b[at + 5]!, granule: dv.getBigInt64(6, true), seq: dv.getUint32(18, true) });
    let body = at + 27 + n;
    for (const l of lacing) {
      open.push(...b.subarray(body, body + l));
      body += l;
      if (l < 255) {
        packets.push(Uint8Array.from(open));
        open = [];
      }
    }
    at = body;
  }
  return { pages, packets };
}

function oggCrc(b: Uint8Array): number {
  let c = 0;
  for (const x of b) {
    c ^= x << 24;
    for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    c >>>= 0;
  }
  return c;
}

/** An audio packet: type bit 0, then the mode number. */
const audio = (mode: number, size = 20) => {
  const p = new BitWriter().write(0, 1).write(mode, 1).done();
  const out = new Uint8Array(size).fill(0x55);
  out[0] = p[0]!;
  return out;
};

describe('reading a sound bank', () => {
  it('finds every sample in the sound chunk with its name, format and data', () => {
    const one = tone(100);
    const two = tone(300, 880);
    const samples = readBank(
      bank(
        fsb5(
          [
            { name: 'AlertSound_01', data: one, frames: 100 },
            { name: 'AlertSound_02', data: two, frames: 150, channels: 2 },
          ],
          CODEC_PCM16,
        ),
      ),
    );
    expect(samples.map((s) => [s.name, s.codec, s.rate, s.channels, s.frames])).toEqual([
      ['AlertSound_01', CODEC_PCM16, 44100, 1, 100],
      ['AlertSound_02', CODEC_PCM16, 44100, 2, 150],
    ]);
    expect([...samples[0]!.data.subarray(0, one.length)]).toEqual([...one]);
    expect([...samples[1]!.data.subarray(0, two.length)]).toEqual([...two]);
  });

  it('reads the Vorbis setup CRC of each sample', () => {
    const [s] = readBank(
      bank(fsb5([{ name: 'A', data: new Uint8Array(8), frames: 1, vorbisCrc: 0xa4f666fc }], CODEC_VORBIS)),
    );
    expect(s!.vorbisCrc).toBe(0xa4f666fc);
    expect(s!.codec).toBe(CODEC_VORBIS);
  });

  it('refuses a file that is not a bank', () => {
    expect(() => readBank(bytes('not a bank at all'))).toThrow(/not a sound bank/);
  });
});

describe('Vorbis setup headers', () => {
  it('computes the standard CRC32', () => {
    expect(crc32(bytes('123456789'))).toBe(0xcbf43926);
  });

  it('finds the header with the CRC among decoys in a library', () => {
    const setup = setupHeader([false, true]);
    const decoy = setupHeader([true]);
    const lib = new Uint8Array([...bytes('MZ junk'), ...decoy, 1, 2, 3, ...setup, ...bytes('tail')]);
    expect([...findSetupHeader(lib, crc32(setup))!]).toEqual([...setup]);
    expect(findSetupHeader(lib, 0x12345678)).toBeNull();
  });

  it('reads the block flag of each mode from the end of the header', () => {
    expect(modeBlockFlags(setupHeader([false, true]))).toEqual([false, true]);
    expect(modeBlockFlags(setupHeader([true, false, true]))).toEqual([true, false, true]);
    expect(modeBlockFlags(setupHeader([true]))).toEqual([true]);
  });
});

describe('rebuilding an Ogg Vorbis file', () => {
  const setup = setupHeader([false, true]);
  const sample = (packets: Uint8Array[], frames: number): FsbSample => ({
    name: 'AlertSound_01',
    codec: CODEC_VORBIS,
    rate: 44100,
    channels: 2,
    frames,
    data: fsbPackets(packets),
    vorbisCrc: crc32(setup),
  });

  it('writes the three headers, then the audio with granules from the block sizes', () => {
    const ogg = vorbisToOgg(sample([audio(1), audio(1), audio(0), audio(1)], 5000), setup);
    const { pages, packets } = readOgg(ogg);
    expect(packets).toHaveLength(7);
    expect([...packets[0]!.subarray(0, 7)]).toEqual([1, ...bytes('vorbis')]);
    expect(packets[0]![11]).toBe(2);
    expect(new DataView(packets[0]!.buffer).getUint32(12, true)).toBe(44100);
    expect(packets[0]![28]).toBe(0xb8);
    expect([...packets[1]!.subarray(0, 7)]).toEqual([3, ...bytes('vorbis')]);
    expect([...packets[2]!]).toEqual([...setup]);
    expect(pages[0]!.flags).toBe(2);
    expect(pages.at(-1)!.flags & 4).toBe(4);
    expect(pages.map((p) => p.seq)).toEqual(pages.map((_p, i) => i));
    // 2048 + 2048 gives 1024 samples, 2048 + 256 gives 576, 256 + 2048 gives 576
    expect(pages.at(-1)!.granule).toBe(2176n);
  });

  it('ends at the frame count of the sample', () => {
    const { pages } = readOgg(vorbisToOgg(sample([audio(1), audio(1), audio(1)], 1500), setup));
    expect(pages.at(-1)!.granule).toBe(1500n);
  });

  it('splits a packet longer than one page across pages', () => {
    const big = audio(1, 65_535);
    const { pages, packets } = readOgg(vorbisToOgg(sample([big, audio(1)], 0), setup));
    expect(packets[3]!.length).toBe(65_535);
    expect(pages.some((p) => p.flags & 1)).toBe(true);
    expect(pages.some((p) => p.granule === -1n)).toBe(true);
  });

  it('lays out packets whose size is a multiple of 255', () => {
    const { packets } = readOgg(
      oggPages(
        [
          { data: new Uint8Array(510).fill(7), granule: 0 },
          { data: new Uint8Array(0), granule: 1 },
        ],
        1,
        0,
      ),
    );
    expect(packets.map((p) => p.length)).toEqual([510, 0]);
  });

  it('refuses a sample with no audio', () => {
    expect(() => vorbisToOgg(sample([], 0), setup)).toThrow(/no audio/);
  });
});

describe('wrapping PCM', () => {
  it('writes a WAV header for the sample', () => {
    const data = tone(50);
    const wav = pcmToWav({
      name: 'x',
      codec: CODEC_PCM16,
      rate: 44100,
      channels: 1,
      frames: 50,
      data,
      vorbisCrc: null,
    });
    const dv = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.subarray(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.subarray(8, 16))).toBe('WAVEfmt ');
    expect(dv.getUint16(22, true)).toBe(1);
    expect(dv.getUint32(24, true)).toBe(44100);
    expect(dv.getUint32(40, true)).toBe(100);
    expect([...wav.subarray(44)]).toEqual([...data]);
  });
});

/** A game folder with an alert sound bank, and optionally the sound library. */
function gameWith(fsb: Uint8Array | null, lib?: Uint8Array): string {
  const dir = temp();
  if (fsb) {
    mkdirSync(join(dir, ...BANK_PATH.slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...BANK_PATH), bank(fsb));
  }
  if (lib) writeFileSync(join(dir, 'fmod.dll'), lib);
  return dir;
}

describe('the built-in alert sounds', () => {
  it('plays a PCM sound from the bank as WAV and keeps it', async () => {
    const dir = gameWith(fsb5([{ name: 'AlertSound_01', data: tone(100), frames: 100 }], CODEC_PCM16));
    const sounds = new AlertSounds(async () => dir);
    const file = await sounds.get(1);
    expect(file.mime).toBe('audio/wav');
    expect(b64(file.data).subarray(0, 4).toString()).toBe('RIFF');
    expect(await sounds.get(1)).toBe(file);
  });

  it('rebuilds a Vorbis sound with the setup header from the game library', async () => {
    const setup = setupHeader([false, true]);
    const fsb = fsb5(
      [
        {
          name: 'AlertSound_03',
          data: fsbPackets([audio(1), audio(1)]),
          frames: 1024,
          vorbisCrc: crc32(setup),
        },
      ],
      CODEC_VORBIS,
    );
    const file = await new AlertSounds(async () => gameWith(fsb, new Uint8Array([9, ...setup, 9]))).get(3);
    expect(file.mime).toBe('audio/ogg');
    expect(b64(file.data).subarray(0, 4).toString()).toBe('OggS');
  });

  it('says why a sound cannot play', async () => {
    await expect(new AlertSounds(async () => null).get(1)).rejects.toThrow(NO_GAME);
    await expect(new AlertSounds(async () => gameWith(null)).get(1)).rejects.toThrow(NO_BANK);
    const pcm = gameWith(fsb5([{ name: 'AlertSound_01', data: tone(10), frames: 10 }], CODEC_PCM16));
    await expect(new AlertSounds(async () => pcm).get(2)).rejects.toThrow(NO_BANK);
    await expect(new AlertSounds(async () => pcm).get(17)).rejects.toThrow(/1 to 16/);
    const vorbis = gameWith(
      fsb5([{ name: 'AlertSound_01', data: fsbPackets([audio(0)]), frames: 1, vorbisCrc: 7 }], CODEC_VORBIS),
    );
    await expect(new AlertSounds(async () => vorbis).get(1)).rejects.toThrow(UNREADABLE);
    const broken = temp();
    mkdirSync(join(broken, ...BANK_PATH.slice(0, -1)), { recursive: true });
    writeFileSync(join(broken, ...BANK_PATH), 'RIFF....FEV ');
    await expect(new AlertSounds(async () => broken).get(1)).rejects.toThrow(UNREADABLE);
  });
});

describe('custom alert sounds', () => {
  it('reads a file relative to the filter folder, or from an absolute path', async () => {
    const folder = temp();
    mkdirSync(join(folder, 'sounds'));
    writeFileSync(join(folder, 'sounds', 'drop.mp3'), 'ID3 fake mp3');
    const file = await customSound(folder, 'sounds/drop.mp3');
    expect(file.mime).toBe('audio/mpeg');
    expect(b64(file.data).toString()).toBe('ID3 fake mp3');
    const wav = join(temp(), 'Alert.WAV');
    writeFileSync(wav, 'RIFF');
    expect((await customSound(null, wav)).mime).toBe('audio/wav');
  });

  it('says why a file cannot play', async () => {
    const folder = temp();
    await expect(customSound(folder, 'missing.mp3')).rejects.toThrow(/was not found/);
    await expect(customSound(folder, 'notes.txt')).rejects.toThrow(/MP3 and WAV/);
    await expect(customSound(null, 'drop.mp3')).rejects.toThrow(/filter folder was not found/);
    mkdirSync(join(folder, 'dir.mp3'));
    await expect(customSound(folder, 'dir.mp3')).rejects.toThrow(/was not found/);
  });
});

describe('alert volume', () => {
  it('keeps a volume of 0 and maps 300 to full gain', () => {
    expect(soundOf({ PlayAlertSound: ['3', '0'] })).toMatchObject({ id: '3', volume: 0 });
    expect(soundOf({ PlayAlertSound: ['3'] })).toMatchObject({ volume: 300 });
    expect(soundOf({ CustomAlertSound: ['a.mp3', '150'] })).toMatchObject({ file: 'a.mp3', volume: 150 });
    expect(soundOf({ PlayAlertSoundPositional: ['2', '999'] })).toMatchObject({
      volume: 300,
      positional: true,
    });
    expect(previewGain(300)).toBe(1);
    expect(previewGain(150)).toBe(0.5);
    expect(previewGain(0)).toBe(0);
    expect(previewGain(500)).toBe(1);
  });
});
