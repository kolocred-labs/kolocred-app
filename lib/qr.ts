/**
 * Pure TypeScript ISO/IEC 18004 QR Code encoder (Byte mode, ECC Level M,
 * Versions 1-10, up to 213 UTF-8 bytes) and scanned-payload parser.
 * Zero external dependencies so web and Android bundles stay minimal.
 */
import { circleFromLink } from "@/lib/saved-circles";

export interface QrMatrix {
  version: number;
  size: number;
  /** `modules[row][col]` is `true` for a dark module, `false` for light. */
  modules: boolean[][];
}

export type ScanParseResult =
  | { ok: true; address: string }
  | { ok: false; reason: "empty" | "not_a_circle" };

/** Parses a scanned QR string or pasted link/address into a KoloCred circle contract ID. */
export function parseScannedCircle(raw: string): ScanParseResult {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  const address = circleFromLink(trimmed);
  if (!address) return { ok: false, reason: "not_a_circle" };
  return { ok: true, address };
}

// Level M capacity & RS block specs for Versions 1..10:
// [totalCodewords, eccPerBlock, group1Blocks, group1Data, group2Blocks, group2Data]
const VERSION_SPECS: readonly (readonly [number, number, number, number, number, number])[] = [
  [26, 10, 1, 16, 0, 0],     // V1 (14 bytes)
  [44, 16, 1, 28, 0, 0],     // V2 (26 bytes)
  [70, 26, 1, 44, 0, 0],     // V3 (42 bytes)
  [100, 18, 2, 32, 0, 0],    // V4 (62 bytes)
  [134, 24, 2, 43, 0, 0],    // V5 (84 bytes)
  [172, 16, 4, 27, 0, 0],    // V6 (106 bytes)
  [196, 18, 4, 31, 0, 0],    // V7 (122 bytes)
  [242, 22, 2, 38, 2, 39],   // V8 (152 bytes)
  [292, 22, 3, 36, 2, 37],   // V9 (180 bytes)
  [346, 26, 4, 43, 1, 44],   // V10 (213 bytes)
];

const ALIGNMENT_CENTERS: readonly (readonly number[])[] = [
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

// GF(256) with primitive polynomial 0x11d (x^8 + x^4 + x^3 + x^2 + 1)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]!;
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j++) {
      next[j] = next[j]! ^ poly[j]!;
      next[j + 1] = next[j + 1]! ^ gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, eccLen: number): Uint8Array {
  const gen = rsGenerator(eccLen);
  const res = new Uint8Array(eccLen);
  for (const byte of data) {
    const factor = byte ^ res[0]!;
    for (let i = 0; i < eccLen - 1; i++) res[i] = res[i + 1]!;
    res[eccLen - 1] = 0;
    for (let i = 0; i < eccLen; i++) res[i] = res[i]! ^ gfMul(gen[i + 1]!, factor);
  }
  return res;
}

function utf8Bytes(text: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < text.length; i++) {
    let code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff && i + 1 < text.length) {
      const next = text.charCodeAt(++i);
      code = 0x10000 + ((code - 0xd800) << 10) + (next - 0xdc00);
    }
    if (code < 0x80) out.push(code);
    else if (code < 0x800) out.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    else if (code < 0x10000) out.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    else out.push(0xf0 | (code >> 18), 0x80 | ((code >> 12) & 0x3f), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
  }
  return new Uint8Array(out);
}

function selectVersion(byteLen: number): number {
  for (let v = 1; v <= VERSION_SPECS.length; v++) {
    const [, , g1b, g1d, g2b, g2d] = VERSION_SPECS[v - 1]!;
    const dataCapBits = (g1b * g1d + g2b * g2d) * 8;
    const countBits = v <= 9 ? 8 : 16;
    if (4 + countBits + byteLen * 8 <= dataCapBits) return v;
  }
  throw new Error("QR payload exceeds supported length (213 bytes)");
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [, eccLen, g1b, g1d, g2b, g2d] = VERSION_SPECS[version - 1]!;
  const totalData = g1b * g1d + g2b * g2d;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, version <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  const terminator = Math.min(4, totalData * 8 - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(totalData);
  const dataBytes = bits.length / 8;
  for (let i = 0; i < dataBytes; i++) {
    let v = 0;
    for (let b = 0; b < 8; b++) v = (v << 1) | bits[i * 8 + b]!;
    data[i] = v;
  }
  const pad = [0xec, 0x11];
  for (let i = dataBytes; i < totalData; i++) data[i] = pad[(i - dataBytes) % 2]!;

  const dataBlocks: Uint8Array[] = [];
  const eccBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1b; i++) {
    const blk = data.slice(offset, offset + g1d);
    offset += g1d;
    dataBlocks.push(blk);
    eccBlocks.push(rsRemainder(blk, eccLen));
  }
  for (let i = 0; i < g2b; i++) {
    const blk = data.slice(offset, offset + g2d);
    offset += g2d;
    dataBlocks.push(blk);
    eccBlocks.push(rsRemainder(blk, eccLen));
  }

  const out: number[] = [];
  const maxDataLen = Math.max(g1d, g2d);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]!);
  }
  for (let i = 0; i < eccLen; i++) {
    for (const blk of eccBlocks) out.push(blk[i]!);
  }
  return new Uint8Array(out);
}

function formatBits(mask: number): number {
  // ECC Level M = 0b00
  const data = (0b00 << 3) | mask;
  let rem = data << 10;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version: number): number {
  let rem = version << 12;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= 0x1f25 << (i - 12);
  }
  return (version << 12) | rem;
}

function maskBit(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(grid: boolean[][]): number {
  const n = grid.length;
  let score = 0;
  for (let r = 0; r < n; r++) {
    let run = 1;
    for (let c = 1; c < n; c++) {
      if (grid[r]![c] === grid[r]![c - 1]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let c = 0; c < n; c++) {
    let run = 1;
    for (let r = 1; r < n; r++) {
      if (grid[r]![c] === grid[r - 1]![c]) run++;
      else {
        if (run >= 5) score += 3 + (run - 5);
        run = 1;
      }
    }
    if (run >= 5) score += 3 + (run - 5);
  }
  for (let r = 0; r < n - 1; r++) {
    for (let c = 0; c < n - 1; c++) {
      const v = grid[r]![c];
      if (v === grid[r]![c + 1] && v === grid[r + 1]![c] && v === grid[r + 1]![c + 1]) score += 3;
    }
  }
  return score;
}

/** Encodes `text` as a QR Code matrix (Byte mode, ECC Level M). */
export function encodeQr(text: string): QrMatrix {
  if (!text) throw new Error("QR payload cannot be empty");
  const bytes = utf8Bytes(text);
  const version = selectVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const isFunc = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const base = Array.from({ length: size }, () => Array<boolean>(size).fill(false));
  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    isFunc[r]![c] = true;
    base[r]![c] = dark;
  };

  // Finder patterns + separators
  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const dark =
          dr >= 0 &&
          dr <= 6 &&
          dc >= 0 &&
          dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(top + dr, left + dc, dark);
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = ALIGNMENT_CENTERS[version - 1]!;
  for (const r of centers) {
    for (const c of centers) {
      if (isFunc[r]![c]) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i++) {
    setFunc(8, size - 1 - i, false);
    setFunc(size - 1 - i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info for V7+
  if (version >= 7) {
    const vBits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((vBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }

  // Place data bits in upward/downward 2-column zig-zag
  let bitIdx = 0;
  let upward = true;
  for (let col = size - 1; col >= 1; col -= 2) {
    if (col === 6) col--;
    for (let i = 0; i < size; i++) {
      const r = upward ? size - 1 - i : i;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (isFunc[r]![c]) continue;
        const byteIdx = bitIdx >>> 3;
        const bit = byteIdx < codewords.length ? ((codewords[byteIdx]! >>> (7 - (bitIdx & 7))) & 1) === 1 : false;
        base[r]![c] = bit;
        bitIdx++;
      }
    }
    upward = !upward;
  }

  // Evaluate all 8 masks and pick the lowest penalty
  let bestGrid = base;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask++) {
    const grid = base.map((row, r) =>
      row.map((val, c) => (isFunc[r]![c] ? val : maskBit(mask, r, c) ? !val : val)),
    );
    const fmt = formatBits(mask);
    const fBit = (i: number) => ((fmt >>> i) & 1) === 1;
    for (let i = 0; i <= 5; i++) grid[8]![i] = fBit(14 - i);
    grid[8]![7] = fBit(8);
    grid[8]![8] = fBit(7);
    grid[7]![8] = fBit(6);
    for (let i = 0; i <= 5; i++) grid[5 - i]![8] = fBit(5 - i);
    for (let i = 0; i < 8; i++) grid[8]![size - 1 - i] = fBit(i);
    for (let i = 0; i < 7; i++) grid[size - 1 - i]![8] = fBit(14 - i);

    const score = penaltyScore(grid);
    if (score < bestScore) {
      bestScore = score;
      bestGrid = grid;
    }
  }

  return { version, size, modules: bestGrid };
}
