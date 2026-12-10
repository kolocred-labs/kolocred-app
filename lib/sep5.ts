/**
 * Zero-dependency BIP-39 + SLIP-0010 Ed25519 (SEP-5, m/44'/148'/0') key
 * generation and derivation. Works identically on Hermes (Android), JSC (iOS),
 * Web browsers, and Node/Vitest without native crypto dependencies.
 */
import { Keypair, hash } from "@stellar/stellar-sdk";
import { Buffer } from "buffer";
import { BIP39_ENGLISH } from "@/lib/bip39-words";

const WORD_INDEX = new Map<string, number>(BIP39_ENGLISH.map((w, i) => [w, i]));
const MASK64 = 0xffffffffffffffffn;

const SHA512_K: readonly bigint[] = [
  0x428a2f98d728ae22n, 0x7137449123ef65cdn, 0xb5c0fbcfec4d3b2fn, 0xe9b5dba58189dbbcn,
  0x3956c25bf348b538n, 0x59f111f1b605d019n, 0x923f82a4af194f9bn, 0xab1c5ed5da6d8118n,
  0xd807aa98a3030242n, 0x12835b0145706fben, 0x243185be4ee4b28cn, 0x550c7dc3d5ffb4e2n,
  0x72be5d74f27b896fn, 0x80deb1fe3b1696b1n, 0x9bdc06a725c71235n, 0xc19bf174cf692694n,
  0xe49b69c19ef14ad2n, 0xefbe4786384f25e3n, 0x0fc19dc68b8cd5b5n, 0x240ca1cc77ac9c65n,
  0x2de92c6f592b0275n, 0x4a7484aa6ea6e483n, 0x5cb0a9dcbd41fbd4n, 0x76f988da831153b5n,
  0x983e5152ee66dfabn, 0xa831c66d2db43210n, 0xb00327c898fb213fn, 0xbf597fc7beef0ee4n,
  0xc6e00bf33da88fc2n, 0xd5a79147930aa725n, 0x06ca6351e003826fn, 0x142929670a0e6e70n,
  0x27b70a8546d22ffcn, 0x2e1b21385c26c926n, 0x4d2c6dfc5ac42aedn, 0x53380d139d95b3dfn,
  0x650a73548baf63den, 0x766a0abb3c77b2a8n, 0x81c2c92e47edaee6n, 0x92722c851482353bn,
  0xa2bfe8a14cf10364n, 0xa81a664bbc423001n, 0xc24b8b70d0f89791n, 0xc76c51a30654be30n,
  0xd192e819d6ef5218n, 0xd69906245565a910n, 0xf40e35855771202an, 0x106aa07032bbd1b8n,
  0x19a4c116b8d2d0c8n, 0x1e376c085141ab53n, 0x2748774cdf8eeb99n, 0x34b0bcb5e19b48a8n,
  0x391c0cb3c5c95a63n, 0x4ed8aa4ae3418acbn, 0x5b9cca4f7763e373n, 0x682e6ff3d6b2b8a3n,
  0x748f82ee5defb2fcn, 0x78a5636f43172f60n, 0x84c87814a1f0ab72n, 0x8cc702081a6439ecn,
  0x90befffa23631e28n, 0xa4506cebde82bde9n, 0xbef9a3f7b2c67915n, 0xc67178f2e372532bn,
  0xca273eceea26619cn, 0xd186b8c721c0c207n, 0xeada7dd6cde0eb1en, 0xf57d4f7fee6ed178n,
  0x06f067aa72176fban, 0x0a637dc5a2c898a6n, 0x113f9804bef90daen, 0x1b710b35131c471bn,
  0x28db77f523047d84n, 0x32caab7b40c72493n, 0x3c9ebe0a15c9bebcn, 0x431d67c49c100d4cn,
  0x4cc5d4becb3e42b6n, 0x597f299cfc657e2an, 0x5fcb6fab3ad6faecn, 0x6c44198c4a475817n,
];

const SHA512_IV: readonly bigint[] = [
  0x6a09e667f3bcc908n, 0xbb67ae8584caa73bn, 0x3c6ef372fe94f82bn, 0xa54ff53a5f1d36f1n,
  0x510e527fade682d1n, 0x9b05688c2b3e6c1fn, 0x1f83d9abfb41bd6bn, 0x5be0cd19137e2179n,
];

function rotr64(x: bigint, n: bigint): bigint {
  return ((x >> n) | ((x << (64n - n)) & MASK64)) & MASK64;
}

function sha512(input: Uint8Array): Uint8Array {
  const bitLen = BigInt(input.length) * 8n;
  const padLen = ((112 - ((input.length + 1) % 128)) + 128) % 128;
  const msg = new Uint8Array(input.length + 1 + padLen + 16);
  msg.set(input, 0);
  msg[input.length] = 0x80;
  const dv = new DataView(msg.buffer, msg.byteOffset, msg.byteLength);
  dv.setBigUint64(msg.length - 16, bitLen >> 64n, false);
  dv.setBigUint64(msg.length - 8, bitLen & MASK64, false);

  let [h0, h1, h2, h3, h4, h5, h6, h7] = SHA512_IV as [bigint, bigint, bigint, bigint, bigint, bigint, bigint, bigint];
  const w = new Array<bigint>(80);

  for (let off = 0; off < msg.length; off += 128) {
    for (let i = 0; i < 16; i++) w[i] = dv.getBigUint64(off + i * 8, false);
    for (let i = 16; i < 80; i++) {
      const s0 = rotr64(w[i - 15]!, 1n) ^ rotr64(w[i - 15]!, 8n) ^ (w[i - 15]! >> 7n);
      const s1 = rotr64(w[i - 2]!, 19n) ^ rotr64(w[i - 2]!, 61n) ^ (w[i - 2]! >> 6n);
      w[i] = (w[i - 16]! + s0 + w[i - 7]! + s1) & MASK64;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 80; i++) {
      const S1 = rotr64(e, 14n) ^ rotr64(e, 18n) ^ rotr64(e, 41n);
      const ch = (e & f) ^ ((~e & MASK64) & g);
      const t1 = (h + S1 + ch + SHA512_K[i]! + w[i]!) & MASK64;
      const S0 = rotr64(a, 28n) ^ rotr64(a, 34n) ^ rotr64(a, 39n);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) & MASK64;
      h = g; g = f; f = e; e = (d + t1) & MASK64;
      d = c; c = b; b = a; a = (t1 + t2) & MASK64;
    }
    h0 = (h0 + a) & MASK64; h1 = (h1 + b) & MASK64; h2 = (h2 + c) & MASK64; h3 = (h3 + d) & MASK64;
    h4 = (h4 + e) & MASK64; h5 = (h5 + f) & MASK64; h6 = (h6 + g) & MASK64; h7 = (h7 + h) & MASK64;
  }

  const out = new Uint8Array(64);
  const outDv = new DataView(out.buffer);
  const hs = [h0, h1, h2, h3, h4, h5, h6, h7];
  for (let i = 0; i < 8; i++) outDv.setBigUint64(i * 8, hs[i]!, false);
  return out;
}

function hmacSha512(key: Uint8Array, data: Uint8Array): Uint8Array {
  const blockSize = 128;
  const k = key.length > blockSize ? sha512(key) : key;
  const ipad = new Uint8Array(blockSize + data.length);
  const opad = new Uint8Array(blockSize + 64);
  for (let i = 0; i < blockSize; i++) {
    const kb = i < k.length ? k[i]! : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  ipad.set(data, blockSize);
  opad.set(sha512(ipad), blockSize);
  return sha512(opad);
}

function pbkdf2Sha512(password: Uint8Array, salt: Uint8Array, iterations: number, dkLen: number): Uint8Array {
  const out = new Uint8Array(dkLen);
  const blocks = Math.ceil(dkLen / 64);
  const saltBlock = new Uint8Array(salt.length + 4);
  saltBlock.set(salt, 0);
  const dv = new DataView(saltBlock.buffer);

  for (let block = 1; block <= blocks; block++) {
    dv.setUint32(salt.length, block, false);
    let u = hmacSha512(password, saltBlock);
    const t = new Uint8Array(u);
    for (let i = 1; i < iterations; i++) {
      u = hmacSha512(password, u);
      for (let j = 0; j < 64; j++) t[j] = t[j]! ^ u[j]!;
    }
    const offset = (block - 1) * 64;
    out.set(t.subarray(0, Math.min(64, dkLen - offset)), offset);
  }
  return out;
}

/** Normalizes a recovery phrase (NFKD, lowercase, single spaces). */
export function normalizeMnemonic(phrase: string): string {
  return phrase.normalize("NFKD").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Converts 16/20/24/28/32 bytes of entropy into a BIP-39 English mnemonic. */
export function entropyToMnemonic(entropy: Uint8Array): string {
  const len = entropy.length;
  if (len < 16 || len > 32 || len % 4 !== 0) {
    throw new Error("Entropy must be 16, 20, 24, 28, or 32 bytes");
  }
  const digest = hash(Buffer.from(entropy));
  const checksumBits = (len * 8) / 32;
  const bits: number[] = [];
  for (const byte of entropy) {
    for (let i = 7; i >= 0; i--) bits.push((byte >>> i) & 1);
  }
  for (let i = 0; i < checksumBits; i++) {
    bits.push((digest[0]! >>> (7 - i)) & 1);
  }
  const words: string[] = [];
  for (let i = 0; i < bits.length; i += 11) {
    let idx = 0;
    for (let j = 0; j < 11; j++) idx = (idx << 1) | bits[i + j]!;
    words.push(BIP39_ENGLISH[idx]!);
  }
  return words.join(" ");
}

/** Generates a fresh 24-word (256-bit) BIP-39 recovery phrase. */
export function generateMnemonic(entropyBytes = 32): string {
  const entropy = new Uint8Array(entropyBytes);
  globalThis.crypto.getRandomValues(entropy);
  return entropyToMnemonic(entropy);
}

/** Validates word count, BIP-39 wordlist membership, and SHA-256 checksum. */
export function validateMnemonic(phrase: string): boolean {
  const normalized = normalizeMnemonic(phrase);
  if (!normalized) return false;
  const words = normalized.split(" ");
  if (words.length < 12 || words.length > 24 || words.length % 3 !== 0) return false;

  const bits: number[] = [];
  for (const word of words) {
    const idx = WORD_INDEX.get(word);
    if (idx === undefined) return false;
    for (let i = 10; i >= 0; i--) bits.push((idx >>> i) & 1);
  }

  const checksumBits = words.length / 3;
  const entropyBits = bits.length - checksumBits;
  const entropy = new Uint8Array(entropyBits / 8);
  for (let i = 0; i < entropy.length; i++) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j]!;
    entropy[i] = b;
  }

  const digest = hash(Buffer.from(entropy));
  for (let i = 0; i < checksumBits; i++) {
    const expected = (digest[0]! >>> (7 - i)) & 1;
    if (bits[entropyBits + i] !== expected) return false;
  }
  return true;
}

/** Derives the 64-byte BIP-39 seed from a mnemonic and optional passphrase. */
export function mnemonicToSeed(phrase: string, passphrase = ""): Uint8Array {
  const pw = Buffer.from(normalizeMnemonic(phrase), "utf8");
  const salt = Buffer.from(("mnemonic" + passphrase).normalize("NFKD"), "utf8");
  return pbkdf2Sha512(pw, salt, 2048, 64);
}

/**
 * Derives a Stellar Keypair at SEP-5 path `m/44'/148'/${accountIndex}'`
 * using SLIP-0010 Ed25519 hardened derivation.
 */
export function deriveStellarKeypair(phrase: string, accountIndex = 0, passphrase = ""): Keypair {
  if (!validateMnemonic(phrase)) throw new Error("Invalid recovery phrase");
  const seed = mnemonicToSeed(phrase, passphrase);
  let digest = hmacSha512(Buffer.from("ed25519 seed", "utf8"), seed);
  let key = digest.subarray(0, 32);
  let chainCode = digest.subarray(32, 64);

  const segments = [44, 148, accountIndex];
  for (const segment of segments) {
    const data = new Uint8Array(1 + 32 + 4);
    data[0] = 0x00;
    data.set(key, 1);
    const dv = new DataView(data.buffer);
    dv.setUint32(33, (segment | 0x80000000) >>> 0, false);
    digest = hmacSha512(chainCode, data);
    key = digest.subarray(0, 32);
    chainCode = digest.subarray(32, 64);
  }

  return Keypair.fromRawEd25519Seed(Buffer.from(key));
}

/** Picks `count` unique, sorted 0-based word indices for backup verification. */
export function pickConfirmationIndices(wordCount: number, count = 3): number[] {
  if (count > wordCount || count <= 0) throw new Error("Invalid confirmation word count");
  const picked = new Set<number>();
  const buf = new Uint8Array(count * 4);
  while (picked.size < count) {
    globalThis.crypto.getRandomValues(buf);
    for (const byte of buf) {
      picked.add(byte % wordCount);
      if (picked.size === count) break;
    }
  }
  return [...picked].sort((a, b) => a - b);
}
