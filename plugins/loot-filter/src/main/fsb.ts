// Reads sound samples from an FMOD Studio bank (an FSB5 sound bank inside a RIFF file) and rewraps them
// as files a browser decodes: Vorbis as Ogg, PCM as WAV.

export const CODEC_PCM16 = 2;
export const CODEC_VORBIS = 15;

const RATES: Record<number, number> = {
  0: 4000,
  1: 8000,
  2: 11000,
  3: 11025,
  4: 16000,
  5: 22050,
  6: 24000,
  7: 32000,
  8: 44100,
  9: 48000,
  10: 96000,
};
const CHANNELS = [1, 2, 6, 8];
const CHUNK_CHANNELS = 1;
const CHUNK_RATE = 2;
const CHUNK_VORBIS = 11;

export interface FsbSample {
  name: string;
  codec: number;
  rate: number;
  channels: number;
  /** Length in sample frames. */
  frames: number;
  data: Uint8Array;
  /** CRC32 of the Vorbis setup header the sample needs; null for other codecs. */
  vorbisCrc: number | null;
}

const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);

/** Byte ranges of the sound data chunks in a bank; a plain FSB5 file is one range. */
function soundRanges(bank: Uint8Array): Array<[number, number]> {
  if (bank.length >= 4 && ascii(bank, 0, 4) === 'FSB5') return [[0, bank.length]];
  if (bank.length < 12 || ascii(bank, 0, 4) !== 'RIFF') throw new Error('This is not a sound bank.');
  const dv = view(bank);
  const out: Array<[number, number]> = [];
  const walk = (from: number, to: number) => {
    let at = from;
    while (at + 8 <= to) {
      const id = ascii(bank, at, 4);
      const size = dv.getUint32(at + 4, true);
      const end = Math.min(to, at + 8 + size);
      if (id === 'RIFF' || id === 'LIST') walk(at + 12, end);
      else if (id === 'SND ') out.push([at + 8, end]);
      at = at + 8 + size + (size & 1);
    }
  };
  walk(12, bank.length);
  return out;
}

/** Parses one FSB5 sound bank that starts at `at`. */
function parseFsb5(b: Uint8Array, at: number): FsbSample[] {
  const dv = view(b);
  const version = dv.getUint32(at + 4, true);
  const count = dv.getUint32(at + 8, true);
  const headersSize = dv.getUint32(at + 12, true);
  const namesSize = dv.getUint32(at + 16, true);
  const dataSize = dv.getUint32(at + 20, true);
  const codec = dv.getUint32(at + 24, true);
  const headerAt = at + (version === 0 ? 0x40 : 0x3c);
  const namesAt = headerAt + headersSize;
  const dataAt = namesAt + namesSize;
  if (dataAt + dataSize > b.length) throw new Error('The sound bank is cut short.');
  const raw: Array<Omit<FsbSample, 'name' | 'data'> & { offset: number }> = [];
  let p = headerAt;
  for (let i = 0; i < count; i++) {
    const lo = dv.getUint32(p, true);
    const hi = dv.getUint32(p + 4, true);
    p += 8;
    let more = (lo & 1) === 1;
    let rate = RATES[(lo >>> 1) & 0xf] ?? 44100;
    let channels = CHANNELS[(lo >>> 5) & 0x3]!;
    // the offset is bits 7-33 in units of 32 bytes; the frame count is bits 34-63
    const offset = ((lo >>> 7) + (hi & 0x3) * 2 ** 25) * 32;
    const frames = hi >>> 2;
    let vorbisCrc: number | null = null;
    while (more) {
      const head = dv.getUint32(p, true);
      more = (head & 1) === 1;
      const size = (head >>> 1) & 0xffffff;
      const type = (head >>> 25) & 0x7f;
      const body = p + 4;
      if (type === CHUNK_CHANNELS) channels = b[body]!;
      else if (type === CHUNK_RATE) rate = dv.getUint32(body, true);
      else if (type === CHUNK_VORBIS) vorbisCrc = dv.getUint32(body, true);
      p = body + size;
    }
    raw.push({ codec, rate, channels, frames, vorbisCrc, offset });
  }
  const ends = [...raw.map((r) => r.offset), dataSize].sort((x, y) => x - y);
  return raw.map((r, i) => {
    const end = ends.find((e) => e > r.offset) ?? dataSize;
    const nameOff = namesSize ? dv.getUint32(namesAt + i * 4, true) : -1;
    let name = '';
    if (nameOff >= 0) {
      const from = namesAt + nameOff;
      const zero = b.indexOf(0, from);
      name = ascii(b, from, (zero < 0 ? namesAt + namesSize : zero) - from);
    }
    const { offset: _o, ...rest } = r;
    return { ...rest, name, data: b.subarray(dataAt + r.offset, dataAt + end) };
  });
}

/** Every sample in a bank, with its name from the bank's name table. */
export function readBank(bank: Uint8Array): FsbSample[] {
  const out: FsbSample[] = [];
  for (const [from, to] of soundRanges(bank)) {
    // the sound data chunk pads its start for alignment
    let at = from;
    while (at + 4 <= to && ascii(bank, at, 4) !== 'FSB5') at++;
    if (at + 4 <= to) out.push(...parseFsb5(bank.subarray(0, to), at));
  }
  if (!out.length) throw new Error('The sound bank holds no readable sounds.');
  return out;
}

const CRC32 = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

/** Standard CRC32 (as zip and zlib use it). */
export function crc32(b: Uint8Array): number {
  let c = 0xffffffff;
  for (const x of b) c = CRC32[(c ^ x) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const SETUP_MARK = [0x05, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73];
const SETUP_MAX = 1 << 16;

/** Finds the Vorbis setup header with a CRC32 in a binary; banks name it, the game's sound library holds it. */
export function findSetupHeader(lib: Uint8Array, crc: number): Uint8Array | null {
  let at = lib.indexOf(SETUP_MARK[0]!);
  while (at >= 0 && at + SETUP_MARK.length <= lib.length) {
    if (SETUP_MARK.every((m, i) => lib[at + i] === m)) {
      let c = 0xffffffff;
      const end = Math.min(lib.length, at + SETUP_MAX);
      for (let i = at; i < end; i++) {
        c = CRC32[(c ^ lib[i]!) & 0xff]! ^ (c >>> 8);
        if ((c ^ 0xffffffff) >>> 0 === crc) return lib.slice(at, i + 1);
      }
    }
    at = lib.indexOf(SETUP_MARK[0]!, at + 1);
  }
  return null;
}

/** The block flag of each Vorbis mode, read backwards from the end of the setup header. */
export function modeBlockFlags(setup: Uint8Array): boolean[] {
  const n = setup.length * 8;
  // bit i counts from the last bit of the packet backwards
  const bit = (i: number) => (setup[setup.length - 1 - (i >> 3)]! >> (7 - (i & 7))) & 1;
  const bits = (from: number, count: number) => {
    let v = 0;
    for (let k = 0; k < count; k++) v = v * 2 + bit(from + k);
    return v;
  };
  let pos = 0;
  while (pos < n - 97 && !bit(pos)) pos++;
  pos++;
  const framing = pos;
  let modes = 0;
  let found = 0;
  while (n - pos >= 97) {
    if (bits(pos, 8) > 63 || bits(pos + 8, 16) || bits(pos + 24, 16)) break;
    pos += 41;
    modes++;
    if (modes > 64) break;
    if (bits(pos, 6) === modes - 1) found = modes;
  }
  if (!found) throw new Error('The Vorbis setup header has no modes.');
  const flags: boolean[] = new Array<boolean>(found);
  pos = framing;
  for (let i = found - 1; i >= 0; i--) {
    pos += 40;
    flags[i] = bit(pos) === 1;
    pos++;
  }
  return flags;
}

const OGG_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n << 24;
    for (let k = 0; k < 8; k++) c = c & 0x80000000 ? (c << 1) ^ 0x04c11db7 : c << 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function oggCrc(b: Uint8Array): number {
  let c = 0;
  for (const x of b) c = ((c << 8) ^ OGG_CRC[((c >>> 24) ^ x) & 0xff]!) >>> 0;
  return c;
}

interface Packet {
  data: Uint8Array;
  /** Granule position after this packet, or -1 when none applies. */
  granule: number;
}

const BOS = 2;
const EOS = 4;
const CONTINUED = 1;

/** Lays packets out as Ogg pages; a header packet ends its page so audio starts on a fresh one. */
export function oggPages(packets: Packet[], serial: number, headers: number): Uint8Array {
  const pages: Uint8Array[] = [];
  let seq = 0;
  let segs: number[] = [];
  let body: Uint8Array[] = [];
  let granule = -1;
  let continued = false;
  let nextContinued = false;
  const flush = (last: boolean) => {
    const size = body.reduce((s, x) => s + x.length, 0);
    const page = new Uint8Array(27 + segs.length + size);
    const dv = view(page);
    page.set([0x4f, 0x67, 0x67, 0x53], 0);
    page[5] = (continued ? CONTINUED : 0) | (seq === 0 ? BOS : 0) | (last ? EOS : 0);
    dv.setBigInt64(6, BigInt(granule), true);
    dv.setUint32(14, serial, true);
    dv.setUint32(18, seq++, true);
    page[26] = segs.length;
    page.set(segs, 27);
    let at = 27 + segs.length;
    for (const part of body) {
      page.set(part, at);
      at += part.length;
    }
    dv.setUint32(22, oggCrc(page), true);
    pages.push(page);
    segs = [];
    body = [];
    granule = -1;
    continued = nextContinued;
  };
  packets.forEach((pk, i) => {
    let left = pk.data.length;
    let from = 0;
    for (;;) {
      const lace = Math.min(255, left);
      segs.push(lace);
      body.push(pk.data.subarray(from, from + lace));
      from += lace;
      left -= lace;
      const done = lace < 255;
      if (done) granule = pk.granule;
      if (segs.length === 255) {
        nextContinued = !done;
        if (!done || i < packets.length - 1) flush(false);
        nextContinued = false;
      }
      if (done) break;
    }
    const size = body.reduce((s, x) => s + x.length, 0);
    if (segs.length && (i < headers || size >= 4096 || i === packets.length - 1))
      flush(i === packets.length - 1);
  });
  if (segs.length) flush(true);
  const out = new Uint8Array(pages.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of pages) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

function vorbisId(channels: number, rate: number): Uint8Array {
  const b = new Uint8Array(30);
  const dv = view(b);
  b.set([0x01, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73], 0);
  dv.setUint32(7, 0, true);
  b[11] = channels;
  dv.setUint32(12, rate, true);
  // FSB5 Vorbis always uses blocks of 256 and 2048 samples
  b[28] = 0xb8;
  b[29] = 1;
  return b;
}

function vorbisComment(): Uint8Array {
  const vendor = new TextEncoder().encode('divbelt');
  const b = new Uint8Array(7 + 4 + vendor.length + 4 + 1);
  const dv = view(b);
  b.set([0x03, 0x76, 0x6f, 0x72, 0x62, 0x69, 0x73], 0);
  dv.setUint32(7, vendor.length, true);
  b.set(vendor, 11);
  b[b.length - 1] = 1;
  return b;
}

/** Rebuilds a playable Ogg Vorbis file from an FSB5 Vorbis sample and its setup header. */
export function vorbisToOgg(sample: FsbSample, setup: Uint8Array): Uint8Array {
  const flags = modeBlockFlags(setup);
  const modeBits = Math.max(0, Math.ceil(Math.log2(flags.length)));
  const packets: Packet[] = [
    { data: vorbisId(sample.channels, sample.rate), granule: 0 },
    { data: vorbisComment(), granule: 0 },
    { data: setup, granule: 0 },
  ];
  const dv = view(sample.data);
  let at = 0;
  let prev = 0;
  let total = 0;
  while (at + 2 <= sample.data.length) {
    const size = dv.getUint16(at, true);
    if (size === 0 || at + 2 + size > sample.data.length) break;
    const data = sample.data.subarray(at + 2, at + 2 + size);
    at += 2 + size;
    if (data[0]! & 1) continue;
    let mode = 0;
    for (let k = 0; k < modeBits; k++) mode |= ((data[(k + 1) >> 3]! >> ((k + 1) & 7)) & 1) << k;
    const block = flags[mode] ? 2048 : 256;
    if (prev) total += (prev + block) / 4;
    prev = block;
    packets.push({ data, granule: total });
  }
  if (packets.length === 3) throw new Error('The sound has no audio.');
  const last = packets[packets.length - 1]!;
  if (sample.frames > 0 && sample.frames < last.granule) last.granule = sample.frames;
  return oggPages(packets, 0x656b6974, 3);
}

/** Wraps 16-bit PCM in a WAV file. */
export function pcmToWav(sample: FsbSample): Uint8Array {
  const bytes = Math.min(sample.data.length, sample.frames * sample.channels * 2 || sample.data.length);
  const b = new Uint8Array(44 + bytes);
  const dv = view(b);
  b.set([0x52, 0x49, 0x46, 0x46], 0);
  dv.setUint32(4, 36 + bytes, true);
  b.set([0x57, 0x41, 0x56, 0x45, 0x66, 0x6d, 0x74, 0x20], 8);
  dv.setUint32(16, 16, true);
  dv.setUint16(20, 1, true);
  dv.setUint16(22, sample.channels, true);
  dv.setUint32(24, sample.rate, true);
  dv.setUint32(28, sample.rate * sample.channels * 2, true);
  dv.setUint16(32, sample.channels * 2, true);
  dv.setUint16(34, 16, true);
  b.set([0x64, 0x61, 0x74, 0x61], 36);
  dv.setUint32(40, bytes, true);
  b.set(sample.data.subarray(0, bytes), 44);
  return b;
}
