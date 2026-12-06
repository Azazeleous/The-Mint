/**
 * NEXUS V6.1 Unified Concurrent I/O Mesh, 1-Byte Bit-Header %BASKET-> Router,
 * Stationary Bellman Dissipation Controller, Bidirectional 256-Bit ARX Engine,
 * and Double-SHA256 Midstate PoW Solver.
 */
import { compressSha256Chunk, rotl32, rotr32, SHA256_IV, sha256Hex } from './sha256';

const MASK_EVEN = 0x55555555;
const MASK_ODD = 0xaaaaaaaa;

export const NEXUS_CODECS = ['RAW', 'LZ4', 'ZSTD', 'SNAPPY', 'GZIP'] as const;
export type NexusCodec = (typeof NEXUS_CODECS)[number];

export const BASELINE_LATENCY_MS: Record<NexusCodec, number> = {
  RAW: 0.05,
  LZ4: 0.45,
  ZSTD: 1.2,
  SNAPPY: 0.25,
  GZIP: 2.8,
};
export const BASELINE_RATIO: Record<NexusCodec, number> = {
  RAW: 1.0,
  LZ4: 0.65,
  ZSTD: 0.45,
  SNAPPY: 0.7,
  GZIP: 0.35,
};
export const CODEC_DISSIPATION_MW: Record<NexusCodec, number> = {
  RAW: 5.0,
  LZ4: 18.0,
  ZSTD: 42.0,
  SNAPPY: 14.0,
  GZIP: 65.0,
};

// 1. LAN NAT-53 Artifact Sanitizer
export function filterNatDnsArtifacts(scanMap: Record<string, number[]>): Record<string, number[]> {
  const active: Record<string, number[]> = {};
  for (const [ip, ports] of Object.entries(scanMap)) {
    const real = ports.filter((p) => p !== 53);
    if (real.length > 0) active[ip] = real;
  }
  return active;
}

// 2. 1-Byte Bit-Header (P_shift, Δk) Base64 Framer & %BASKET-> Router
const SYMBOLIC_RE = /[\\$%{}^=<>|λΔ∑→≥≤π∞∀∃⊗⊕]|->|::/;

function rol8(val: number, r: number): number {
  const s = r % 8;
  return ((val << s) | (val >>> (8 - s))) & 0xff;
}
function ror8(val: number, r: number): number {
  const s = r % 8;
  return ((val >>> s) | (val << (8 - s))) & 0xff;
}

export interface RoutedTokenResult {
  rawToken: string;
  headerHex: string;
  pShift: number;
  deltaK: number;
  b64Frame: string;
  bitLengthB: number;
  p96Bits: number;
  symbolic: boolean;
  lane: 'STANDARD_LANE' | 'BASKET_REDIRECT';
  redirect: string | null;
  reason: string;
  bijectiveVerified: boolean;
}

export function routeBitHeaderToken(
  rawToken: string,
  pShift = 3,
  deltaK = 5,
  p96Threshold = 96
): RoutedTokenResult {
  const rawBytes = new TextEncoder().encode(rawToken);
  const pEff = pShift & 0x0f;
  const dkEff = deltaK & 0x0f;
  const headerByte = (pEff << 4) | dkEff;
  const maskByte = ((dkEff * 0x11) ^ (pEff * 0x05)) & 0xff;

  const framed = new Uint8Array(1 + rawBytes.length);
  framed[0] = headerByte;
  for (let i = 0; i < rawBytes.length; i++) {
    framed[i + 1] = rol8(rawBytes[i], pEff) ^ maskByte;
  }

  let bin = '';
  for (let i = 0; i < framed.length; i++) bin += String.fromCharCode(framed[i]);
  const b64Frame = btoa(bin);
  const bitLengthB = framed.length * 8;

  // Verify bijective round-trip decode
  const decBin = atob(b64Frame);
  const restored = new Uint8Array(decBin.length - 1);
  for (let i = 1; i < decBin.length; i++) {
    restored[i - 1] = ror8(decBin.charCodeAt(i) ^ maskByte, pEff);
  }
  const bijectiveVerified = new TextDecoder().decode(restored) === rawToken;

  const hasNonAscii = Array.from(rawToken).some((ch) => ch.charCodeAt(0) > 127);
  const symbolic = hasNonAscii || SYMBOLIC_RE.test(rawToken);

  if (bitLengthB >= p96Threshold || symbolic) {
    const reasons: string[] = [];
    if (bitLengthB >= p96Threshold) reasons.push(`b=${bitLengthB}>=P96(${p96Threshold})`);
    if (symbolic) reasons.push('SYMBOLIC');
    const basketId = sha256Hex(b64Frame).slice(0, 12);
    return {
      rawToken,
      headerHex: `0x${headerByte.toString(16).padStart(2, '0')}`,
      pShift: pEff,
      deltaK: dkEff,
      b64Frame,
      bitLengthB,
      p96Bits: p96Threshold,
      symbolic,
      lane: 'BASKET_REDIRECT',
      redirect: `%BASKET->${basketId}`,
      reason: reasons.join('+'),
      bijectiveVerified,
    };
  }

  return {
    rawToken,
    headerHex: `0x${headerByte.toString(16).padStart(2, '0')}`,
    pShift: pEff,
    deltaK: dkEff,
    b64Frame,
    bitLengthB,
    p96Bits: p96Threshold,
    symbolic: false,
    lane: 'STANDARD_LANE',
    redirect: null,
    reason: `b=${bitLengthB}<P96(${p96Threshold})`,
    bijectiveVerified,
  };
}

// 3. Stationary Bellman Dissipation Simulation
export interface BellmanCommit {
  seq: number;
  coord: string;
  lane: 'STANDARD_LANE' | 'BASKET_REDIRECT';
  redirect: string | null;
  headerHex: string;
  bitLengthB: number;
  codec: NexusCodec;
  netBellmanReward: number;
  dissipationMw: number;
  sha256Prefix: string;
}

export function runBellmanMeshBatch(lambdaDissipation = 0.04, gamma = 0.96, alpha = 0.18): {
  commits: BellmanCommit[];
  standardCount: number;
  basketCount: number;
  totalMwSaved: number;
  optimalCodecSummary: Record<NexusCodec, number>;
} {
  const qMatrix = new Map<string, number>();
  const commits: BellmanCommit[] = [];
  let standardCount = 0;
  let basketCount = 0;
  let totalMwSaved = 0;
  const optimalCodecSummary: Record<NexusCodec, number> = { RAW: 0, LZ4: 0, ZSTD: 0, SNAPPY: 0, GZIP: 0 };

  for (let i = 0; i < 20; i++) {
    const coord = `${i % 4},${Math.floor(i / 4)}`;
    const payload =
      i % 3 === 0
        ? `tok_${String(i).padStart(2, '0')}`
        : i % 3 === 1
          ? `\\Delta k->${i}`
          : `Nexus_Payload_Stream_Seq_${i}_`.repeat(3);

    const routed = routeBitHeaderToken(payload, (i % 15) + 1, (i % 4 + Math.floor(i / 4)) & 0x0f, 96);
    let codec: NexusCodec;
    if (routed.lane === 'BASKET_REDIRECT') {
      codec = i >= NEXUS_CODECS.length ? 'ZSTD' : NEXUS_CODECS[i % NEXUS_CODECS.length];
    } else if (i < NEXUS_CODECS.length) {
      codec = NEXUS_CODECS[i % NEXUS_CODECS.length];
    } else {
      codec = NEXUS_CODECS.reduce((best, c) =>
        (qMatrix.get(`${coord}:${c}`) ?? 0) > (qMatrix.get(`${coord}:${best}`) ?? 0) ? c : best
      , 'RAW' as NexusCodec);
    }

    const rawLen = routed.b64Frame.length;
    const estCompressed = Math.max(8, Math.round(rawLen * BASELINE_RATIO[codec] * (0.92 + (i % 5) * 0.03)));
    const durationMs = BASELINE_LATENCY_MS[codec] * (0.85 + (i % 4) * 0.08);
    const compressionGain = (BASELINE_RATIO[codec] - estCompressed / Math.max(1, rawLen)) * 15;
    const latencyDelta = BASELINE_LATENCY_MS[codec] - durationMs;
    const pDiss = CODEC_DISSIPATION_MW[codec] * (1 + durationMs * 0.1);
    const netReward = compressionGain + latencyDelta - lambdaDissipation * pDiss;

    const currentQ = qMatrix.get(`${coord}:${codec}`) ?? 0;
    const maxFutureV = Math.max(...NEXUS_CODECS.map((c) => qMatrix.get(`${coord}:${c}`) ?? 0));
    const updatedQ = currentQ + alpha * (netReward + gamma * maxFutureV - currentQ);
    qMatrix.set(`${coord}:${codec}`, updatedQ);

    totalMwSaved += Math.max(0, 65 - CODEC_DISSIPATION_MW[codec]);
    optimalCodecSummary[codec]++;
    if (routed.lane === 'BASKET_REDIRECT') basketCount++;
    else standardCount++;

    commits.push({
      seq: i,
      coord,
      lane: routed.lane,
      redirect: routed.redirect,
      headerHex: routed.headerHex,
      bitLengthB: routed.bitLengthB,
      codec,
      netBellmanReward: Number(netReward.toFixed(4)),
      dissipationMw: Number(pDiss.toFixed(2)),
      sha256Prefix: sha256Hex(`${codec}:${routed.b64Frame}`).slice(0, 16),
    });
  }

  return { commits, standardCount, basketCount, totalMwSaved: Number(totalMwSaved.toFixed(1)), optimalCodecSummary };
}

// 4. Bidirectional 256-Bit ARX Engine & T=0 Crossover Harness
export class BidirectionalArxEngine256 {
  state: number[];
  rSlices: number[];

  constructor(initialState?: number[]) {
    const defaultR = [
      0x55667788, 0x11223344, 0xddeeff00, 0x99aabbcc,
      0x44332211, 0x88776655, 0xed00ff99, 0xbcdefa11,
    ];
    this.rSlices = defaultR;
    this.state = initialState && initialState.length === 8
      ? initialState.map((w) => w >>> 0)
      : SHA256_IV.map((iv, i) => (iv ^ this.rSlices[i]) >>> 0);
  }

  private interlace(x: number, y: number): [number, number] {
    return [((x & MASK_EVEN) | (y & MASK_ODD)) >>> 0, ((y & MASK_EVEN) | (x & MASK_ODD)) >>> 0];
  }

  private computePotential(refWord: number, idx: number): number {
    const seed = this.rSlices[idx % 8];
    const density = ((refWord ^ seed) + idx) >>> 0;
    return (Math.imul(density, 1103515245) + 12345) >>> 0;
  }

  private applyPotential(forward: boolean): void {
    let [A, B, C, D, E, F, G, H] = this.state;
    if (forward) {
      A = (A + this.computePotential(B, 0)) >>> 0;
      B = (B ^ this.computePotential(C, 1)) >>> 0;
      C = (C + this.computePotential(D, 2)) >>> 0;
      D = (D ^ this.computePotential(E, 3)) >>> 0;
      E = (E + this.computePotential(F, 4)) >>> 0;
      F = (F ^ this.computePotential(G, 5)) >>> 0;
      G = (G + this.computePotential(H, 6)) >>> 0;
      H = (H ^ this.computePotential(A, 7)) >>> 0;
    } else {
      H = (H ^ this.computePotential(A, 7)) >>> 0;
      G = (G - this.computePotential(H, 6)) >>> 0;
      F = (F ^ this.computePotential(G, 5)) >>> 0;
      E = (E - this.computePotential(F, 4)) >>> 0;
      D = (D ^ this.computePotential(E, 3)) >>> 0;
      C = (C - this.computePotential(D, 2)) >>> 0;
      B = (B ^ this.computePotential(C, 1)) >>> 0;
      A = (A - this.computePotential(B, 0)) >>> 0;
    }
    this.state = [A, B, C, D, E, F, G, H];
  }

  runForwardStep(stepConst: number): void {
    let [A, B, C, D, E, F, G, H] = this.state;
    A = (A + stepConst + this.rSlices[0]) >>> 0;
    B = (B ^ rotl32(A, 7)) >>> 0;
    C = (C + B + this.rSlices[2]) >>> 0;
    D = (D ^ rotr32(C, 11)) >>> 0;
    E = (E + D + this.rSlices[4]) >>> 0;
    F = (F ^ rotl32(E, 13)) >>> 0;
    G = (G + F + this.rSlices[6]) >>> 0;
    H = (H ^ rotr32(G, 17)) >>> 0;
    [A, B] = this.interlace(A, B);
    [C, D] = this.interlace(C, D);
    [E, F] = this.interlace(E, F);
    [G, H] = this.interlace(G, H);
    this.state = [A, B, C, D, E, F, G, H];
    this.applyPotential(true);
  }

  runBackwardStep(stepConst: number): void {
    this.applyPotential(false);
    let [A, B, C, D, E, F, G, H] = this.state;
    [A, B] = this.interlace(A, B);
    [C, D] = this.interlace(C, D);
    [E, F] = this.interlace(E, F);
    [G, H] = this.interlace(G, H);
    H = (H ^ rotr32(G, 17)) >>> 0;
    G = (G - F - this.rSlices[6]) >>> 0;
    F = (F ^ rotl32(E, 13)) >>> 0;
    E = (E - D - this.rSlices[4]) >>> 0;
    D = (D ^ rotr32(C, 11)) >>> 0;
    C = (C - B - this.rSlices[2]) >>> 0;
    B = (B ^ rotl32(A, 7)) >>> 0;
    A = (A - stepConst - this.rSlices[0]) >>> 0;
    this.state = [A, B, C, D, E, F, G, H];
  }

  verifyBijectiveIntegrity(testConst = 0x1337beef): boolean {
    const snap = [...this.state];
    this.runForwardStep(testConst);
    this.runBackwardStep(testConst);
    return this.state.every((w, i) => w === snap[i]);
  }

  hex(): string {
    return this.state.map((w) => w.toString(16).padStart(8, '0')).join('');
  }
}

export interface CrossoverRow {
  phase: string;
  forwardHex: string;
  middleXor: string;
  backwardHex: string;
}

export function runArxCrossoverSimulation(): { bijectivePassed: boolean; rows: CrossoverRow[] } {
  const seed = [
    0x12345678, 0x87654321, 0xabcdef01, 0x10fedcba,
    0x5555aaaa, 0xaaaa5555, 0x11112222, 0x33334444,
  ];
  const fwd = new BidirectionalArxEngine256(seed);
  const bwd = new BidirectionalArxEngine256(seed);
  const bijectivePassed = new BidirectionalArxEngine256(seed).verifyBijectiveIntegrity();
  const constants = [0x11111111, 0x22222222, 0x33333333, 0x44444444];

  const xor16 = (h1: string, h2: string): string => {
    const x = BigInt(`0x${h1}`) ^ BigInt(`0x${h2}`);
    return x.toString(16).padStart(64, '0').slice(0, 16);
  };

  const rows: CrossoverRow[] = [];
  rows.push({ phase: 'INIT', forwardHex: fwd.hex(), middleXor: xor16(fwd.hex(), bwd.hex()), backwardHex: bwd.hex() });

  constants.forEach((c, idx) => {
    fwd.runForwardStep(c);
    bwd.runBackwardStep(c);
    rows.push({
      phase: `T-${constants.length - idx}`,
      forwardHex: fwd.hex(),
      middleXor: xor16(fwd.hex(), bwd.hex()),
      backwardHex: bwd.hex(),
    });
  });

  // Bijective T=0 register crossover
  const tmp = [...fwd.state];
  fwd.state = [...bwd.state];
  bwd.state = tmp;
  rows.push({ phase: 'T=0 CROSSOVER', forwardHex: fwd.hex(), middleXor: xor16(fwd.hex(), bwd.hex()), backwardHex: bwd.hex() });

  [...constants].reverse().forEach((c, idx) => {
    fwd.runForwardStep(c);
    bwd.runBackwardStep(c);
    rows.push({
      phase: `T+${idx + 1}`,
      forwardHex: fwd.hex(),
      middleXor: xor16(fwd.hex(), bwd.hex()),
      backwardHex: bwd.hex(),
    });
  });

  return { bijectivePassed, rows };
}

// 5. Double-SHA256 Midstate PoW Block Header Nonce Solver
export interface MidstatePowResult {
  found: boolean;
  nonce: number;
  hashHex: string;
  midstatePrefix: string;
  noncesScanned: number;
  elapsedMs: number;
}

export function mineMidstatePow(targetLeadingZeros = 3, maxNonces = 16000): MidstatePowResult {
  const t0 = performance.now();
  const header80 = new Uint8Array(80);
  const dv = new DataView(header80.buffer);
  dv.setUint32(0, 0x20000000, true);
  header80.fill(0x11, 4, 36);
  header80.fill(0x22, 36, 68);
  dv.setUint32(68, 1762168000, true);
  dv.setUint32(72, 0x1d00ffff, true);

  const midstate = compressSha256Chunk(SHA256_IV, header80.subarray(0, 64)).state;
  const midstatePrefix = midstate.slice(0, 2).map((w) => w.toString(16).padStart(8, '0')).join('');
  const prefix = '0'.repeat(Math.max(1, Math.min(4, targetLeadingZeros)));

  const block2 = new Uint8Array(64);
  block2.set(header80.subarray(64, 76), 0);
  block2[16] = 0x80;
  new DataView(block2.buffer).setBigUint64(56, 640n, false);
  const block2Dv = new DataView(block2.buffer);

  const pass2Block = new Uint8Array(64);
  pass2Block[32] = 0x80;
  new DataView(pass2Block.buffer).setBigUint64(56, 256n, false);
  const pass2Dv = new DataView(pass2Block.buffer);

  for (let nonce = 0; nonce < maxNonces; nonce++) {
    block2Dv.setUint32(12, nonce, true);
    const p1 = compressSha256Chunk(midstate, block2).state;
    for (let i = 0; i < 8; i++) pass2Dv.setUint32(i * 4, p1[i], false);
    const p2 = compressSha256Chunk(SHA256_IV, pass2Block).state;

    const p2Bytes = new Uint8Array(32);
    const outDv = new DataView(p2Bytes.buffer);
    for (let i = 0; i < 8; i++) outDv.setUint32(i * 4, p2[i], false);
    p2Bytes.reverse();
    const hashHex = Array.from(p2Bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    if (hashHex.startsWith(prefix)) {
      return {
        found: true,
        nonce,
        hashHex,
        midstatePrefix,
        noncesScanned: nonce + 1,
        elapsedMs: Number((performance.now() - t0).toFixed(2)),
      };
    }
  }

  return {
    found: false,
    nonce: -1,
    hashHex: '',
    midstatePrefix,
    noncesScanned: maxNonces,
    elapsedMs: Number((performance.now() - t0).toFixed(2)),
  };
}
