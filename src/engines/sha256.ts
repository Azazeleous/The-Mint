/**
 * Pure TypeScript NIST FIPS 180-4 SHA-256 & CRC32 utilities.
 * Matches Python hashlib.sha256 and zlib.crc32 bit-for-bit for deterministic verification.
 */

export const SHA256_IV = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
] as const;

export const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
] as const;

export function rotr32(val: number, bits: number): number {
  return ((val >>> bits) | (val << (32 - bits))) >>> 0;
}

export function rotl32(val: number, bits: number): number {
  return ((val << bits) | (val >>> (32 - bits))) >>> 0;
}

export interface RoundTicket {
  label: string;
  registers: [number, number, number, number, number, number, number, number];
}

export function compressSha256Chunk(
  state: readonly number[],
  chunk64: Uint8Array,
  collectTickets = false
): { state: number[]; tickets: RoundTicket[] } {
  const W = new Uint32Array(64);
  const view = new DataView(chunk64.buffer, chunk64.byteOffset, 64);
  for (let t = 0; t < 16; t++) {
    W[t] = view.getUint32(t * 4, false);
  }
  for (let t = 16; t < 64; t++) {
    const s0 = (rotr32(W[t - 15], 7) ^ rotr32(W[t - 15], 18) ^ (W[t - 15] >>> 3)) >>> 0;
    const s1 = (rotr32(W[t - 2], 17) ^ rotr32(W[t - 2], 19) ^ (W[t - 2] >>> 10)) >>> 0;
    W[t] = (s1 + W[t - 7] + s0 + W[t - 16]) >>> 0;
  }

  let [A, B, C, D, E, F, G, H] = state;
  const tickets: RoundTicket[] = [];
  if (collectTickets) {
    tickets.push({ label: 'INIT', registers: [A, B, C, D, E, F, G, H] });
  }

  for (let t = 0; t < 64; t++) {
    const S1 = (rotr32(E, 6) ^ rotr32(E, 11) ^ rotr32(E, 25)) >>> 0;
    const Ch = ((E & F) ^ (~E & G)) >>> 0;
    const T1 = (H + S1 + Ch + SHA256_K[t] + W[t]) >>> 0;
    const S0 = (rotr32(A, 2) ^ rotr32(A, 13) ^ rotr32(A, 22)) >>> 0;
    const Maj = ((A & B) ^ (A & C) ^ (B & C)) >>> 0;
    const T2 = (S0 + Maj) >>> 0;

    H = G;
    G = F;
    F = E;
    E = (D + T1) >>> 0;
    D = C;
    C = B;
    B = A;
    A = (T1 + T2) >>> 0;

    if (collectTickets && (t === 0 || t === 15 || t === 31 || t === 63)) {
      tickets.push({
        label: `R-${String(t).padStart(2, '0')}`,
        registers: [A, B, C, D, E, F, G, H],
      });
    }
  }

  return {
    state: [
      (state[0] + A) >>> 0,
      (state[1] + B) >>> 0,
      (state[2] + C) >>> 0,
      (state[3] + D) >>> 0,
      (state[4] + E) >>> 0,
      (state[5] + F) >>> 0,
      (state[6] + G) >>> 0,
      (state[7] + H) >>> 0,
    ],
    tickets,
  };
}

export function padSha256(bytes: Uint8Array): Uint8Array {
  const bitLen = BigInt(bytes.length) * 8n;
  const padZeroLen = (55 - (bytes.length % 64) + 64) % 64;
  const totalLen = bytes.length + 1 + padZeroLen + 8;
  const out = new Uint8Array(totalLen);
  out.set(bytes, 0);
  out[bytes.length] = 0x80;
  const dv = new DataView(out.buffer);
  dv.setBigUint64(totalLen - 8, bitLen, false);
  return out;
}

export function sha256Bytes(input: Uint8Array | string): Uint8Array {
  const raw = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const padded = padSha256(raw);
  let state: number[] = [...SHA256_IV];
  for (let off = 0; off < padded.length; off += 64) {
    state = compressSha256Chunk(state, padded.subarray(off, off + 64)).state;
  }
  const out = new Uint8Array(32);
  const dv = new DataView(out.buffer);
  for (let i = 0; i < 8; i++) dv.setUint32(i * 4, state[i], false);
  return out;
}

export function sha256Hex(input: Uint8Array | string): string {
  const bytes = sha256Bytes(input);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function sha256WithTickets(input: Uint8Array | string): { hex: string; tickets: RoundTicket[] } {
  const raw = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  const padded = padSha256(raw);
  let state: number[] = [...SHA256_IV];
  let allTickets: RoundTicket[] = [];
  for (let off = 0; off < padded.length; off += 64) {
    const res = compressSha256Chunk(state, padded.subarray(off, off + 64), true);
    state = res.state;
    allTickets = res.tickets;
  }
  const hex = state.map((w) => w.toString(16).padStart(8, '0')).join('');
  return { hex, tickets: allTickets };
}

// IEEE 802.3 CRC32 (matches Python zlib.crc32)
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array | string): number {
  const raw = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : bytes;
  let crc = 0xffffffff;
  for (let i = 0; i < raw.length; i++) {
    crc = CRC32_TABLE[(crc ^ raw[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
