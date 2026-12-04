import { readFile, stat } from 'node:fs/promises';
import { extname, isAbsolute, join, resolve } from 'node:path';
import type { SoundFile } from '../shared/types';
import {
  CODEC_PCM16,
  CODEC_VORBIS,
  findSetupHeader,
  pcmToWav,
  readBank,
  vorbisToOgg,
  type FsbSample,
} from './fsb';

/** Where the game keeps its filter alert sounds, relative to the install folder. */
export const BANK_PATH = ['FMOD', 'Desktop', 'Four_ItemFilter.bank'];
const SOUND_LIBS = ['fmod.dll', 'fmodL.dll'];
export const SOUND_COUNT = 16;
const CUSTOM_TYPES: Record<string, string> = { '.mp3': 'audio/mpeg', '.wav': 'audio/wav' };
const CUSTOM_MAX = 16 * 1024 * 1024;

export const NO_GAME = 'Path of Exile 2 was not found, so its alert sounds cannot play here.';
export const NO_BANK = "The game's alert sounds were not found in its install folder.";
export const UNREADABLE = 'This game version keeps its alert sounds in a form DivBelt cannot read.';

const encode = (mime: string, bytes: Uint8Array): SoundFile => ({
  mime,
  data: Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64'),
});

/** The game's built-in alert sounds, read from the user's own install and kept for the session. */
export class AlertSounds {
  private loaded: { key: string; dir: string; samples: Map<string, FsbSample> } | null = null;
  private files = new Map<string, SoundFile>();
  private setups = new Map<number, Uint8Array>();

  constructor(private readonly gameFolder: () => Promise<string | null>) {}

  async get(id: number): Promise<SoundFile> {
    if (!Number.isInteger(id) || id < 1 || id > SOUND_COUNT) throw new Error('Pick a sound from 1 to 16.');
    const { key, dir, samples } = await this.load();
    const name = `AlertSound_${String(id).padStart(2, '0')}`;
    const cached = this.files.get(`${key}|${name}`);
    if (cached) return cached;
    const sample = samples.get(name.toLowerCase());
    if (!sample) throw new Error(NO_BANK);
    const file = await this.convert(dir, sample);
    this.files.set(`${key}|${name}`, file);
    return file;
  }

  private async load() {
    const dir = await this.gameFolder();
    if (!dir) throw new Error(NO_GAME);
    const path = join(dir, ...BANK_PATH);
    let key: string;
    try {
      const s = await stat(path);
      key = `${path}|${s.size}|${s.mtimeMs}`;
    } catch {
      throw new Error(NO_BANK);
    }
    if (this.loaded?.key !== key) {
      let samples: FsbSample[];
      try {
        samples = readBank(await readFile(path));
      } catch {
        throw new Error(UNREADABLE);
      }
      this.loaded = { key, dir, samples: new Map(samples.map((s) => [s.name.toLowerCase(), s])) };
      this.files.clear();
      this.setups.clear();
    }
    return this.loaded;
  }

  private async convert(dir: string, sample: FsbSample): Promise<SoundFile> {
    if (sample.codec === CODEC_PCM16) return encode('audio/wav', pcmToWav(sample));
    if (sample.codec !== CODEC_VORBIS || sample.vorbisCrc === null) throw new Error(UNREADABLE);
    const setup = this.setups.get(sample.vorbisCrc) ?? (await this.findSetup(dir, sample.vorbisCrc));
    this.setups.set(sample.vorbisCrc, setup);
    return encode('audio/ogg', vorbisToOgg(sample, setup));
  }

  private async findSetup(dir: string, crc: number): Promise<Uint8Array> {
    for (const lib of SOUND_LIBS) {
      const bytes = await readFile(join(dir, lib)).catch(() => null);
      const setup = bytes && findSetupHeader(bytes, crc);
      if (setup) return setup;
    }
    throw new Error(UNREADABLE);
  }
}

/** Resolves a custom sound like the game: relative to the filter folder, or an absolute path. */
export function customSoundPath(folder: string | null, file: string): string {
  if (!file.trim() || /[\0"]/.test(file)) throw new Error('That is not a sound file name.');
  if (!(extname(file).toLowerCase() in CUSTOM_TYPES))
    throw new Error('The game plays MP3 and WAV sound files.');
  if (isAbsolute(file)) return file;
  if (!folder) throw new Error('The filter folder was not found. Set it in Settings.');
  return resolve(folder, file);
}

/** A custom alert sound file from disk. */
export async function customSound(folder: string | null, file: string): Promise<SoundFile> {
  const path = customSoundPath(folder, file);
  const missing = () => new Error(`"${file}" was not found in the filter folder.`);
  const size = await stat(path).then(
    (s) => (s.isFile() ? s.size : null),
    () => null,
  );
  if (size === null) throw missing();
  if (size > CUSTOM_MAX) throw new Error(`"${file}" is larger than 16 MB.`);
  const bytes = await readFile(path).catch(() => {
    throw missing();
  });
  return encode(CUSTOM_TYPES[extname(path).toLowerCase()]!, bytes);
}
