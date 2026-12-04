// Builds small FMOD banks for tests, so no game audio is needed.
import { pcmToWav } from '../src/main/fsb';

export interface FixtureSample {
  name: string;
  /** 16-bit PCM frames, or raw Vorbis data when `vorbisCrc` is set. */
  data: Uint8Array;
  channels?: number;
  frames: number;
  vorbisCrc?: number;
}

const u32 = (n: number) => {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n >>> 0, true);
  return b;
};
const text = (s: string) => new TextEncoder().encode(s);
const join = (parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
};

/** An FSB5 sound bank at 44.1 kHz; codec 2 is 16-bit PCM, 15 is Vorbis. */
export function fsb5(samples: FixtureSample[], codec: number): Uint8Array {
  const headers: Uint8Array[] = [];
  const datas: Uint8Array[] = [];
  let offset = 0;
  for (const s of samples) {
    const ch = (s.channels ?? 1) === 2 ? 1 : 0;
    const lo =
      1 * (s.vorbisCrc !== undefined ? 1 : 0) + (8 << 1) + (ch << 5) + ((offset / 32) % 2 ** 25) * 2 ** 7;
    const hi = Math.floor(offset / 32 / 2 ** 25) + s.frames * 4;
    headers.push(u32(lo), u32(hi));
    if (s.vorbisCrc !== undefined) headers.push(u32((4 << 1) | (11 << 25)), u32(s.vorbisCrc));
    const padded = new Uint8Array(Math.ceil(s.data.length / 32) * 32);
    padded.set(s.data);
    datas.push(padded);
    offset += padded.length;
  }
  const head = join(headers);
  const offsets = samples.map(() => 0);
  const names: Uint8Array[] = [];
  let nameAt = samples.length * 4;
  samples.forEach((s, i) => {
    offsets[i] = nameAt;
    names.push(text(`${s.name}\0`));
    nameAt += s.name.length + 1;
  });
  const nameTable = join([...offsets.map(u32), ...names]);
  const data = join(datas);
  return join([
    text('FSB5'),
    u32(1),
    u32(samples.length),
    u32(head.length),
    u32(nameTable.length),
    u32(data.length),
    u32(codec),
    new Uint8Array(0x3c - 28),
    head,
    nameTable,
    data,
  ]);
}

/** A Studio bank: a RIFF file whose sound chunk holds the FSB5 after some padding. */
export function bank(fsb: Uint8Array): Uint8Array {
  const chunk = (id: string, body: Uint8Array) => join([text(id), u32(body.length), body]);
  const snd = chunk('SND ', join([new Uint8Array(12), fsb]));
  const list = join([text('LIST'), u32(4 + 12), text('PROJ'), chunk('BNKI', u32(7))]);
  const body = join([text('FEV '), chunk('FMT ', new Uint8Array(8)), list, snd]);
  return join([text('RIFF'), u32(body.length), body]);
}

/** A short 16-bit mono sine tone at 44.1 kHz. */
export function tone(frames = 4410, hz = 440, level = 8000): Uint8Array {
  const b = new Uint8Array(frames * 2);
  const dv = new DataView(b.buffer);
  for (let i = 0; i < frames; i++)
    dv.setInt16(i * 2, Math.round(Math.sin((i * hz * 2 * Math.PI) / 44100) * level), true);
  return b;
}

/** A mono 44.1 kHz WAV file of 16-bit PCM. */
export const wavFile = (data: Uint8Array, frames: number): Uint8Array =>
  pcmToWav({ name: '', codec: 2, rate: 44100, channels: 1, frames, data, vorbisCrc: null });

/** Writes bits LSB-first, as Vorbis packs them. */
export class BitWriter {
  private bytes: number[] = [];
  private bit = 0;

  write(value: number, count: number): this {
    for (let k = 0; k < count; k++) {
      if (this.bit % 8 === 0) this.bytes.push(0);
      if ((value >> k) & 1) this.bytes[this.bytes.length - 1]! |= 1 << (this.bit % 8);
      this.bit++;
    }
    return this;
  }

  done(): Uint8Array {
    return Uint8Array.from(this.bytes);
  }
}

/** A stand-in setup header whose tail holds the given modes, as the mode reader needs. */
export function setupHeader(blockFlags: boolean[]): Uint8Array {
  const w = new BitWriter();
  for (const c of [0x05, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73]) w.write(c, 8);
  for (let i = 0; i < 24; i++) w.write(0xff, 8);
  w.write(blockFlags.length - 1, 6);
  blockFlags.forEach((f, i) =>
    w
      .write(f ? 1 : 0, 1)
      .write(0, 16)
      .write(0, 16)
      .write(i % blockFlags.length, 8),
  );
  w.write(1, 1);
  return w.done();
}

/** FSB Vorbis data: each packet with a 16-bit size before it. */
export function fsbPackets(packets: Uint8Array[]): Uint8Array {
  const parts: Uint8Array[] = [];
  for (const p of packets) {
    const size = new Uint8Array(2);
    new DataView(size.buffer).setUint16(0, p.length, true);
    parts.push(size, p);
  }
  return join(parts);
}
