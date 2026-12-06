/**
 * Wilson-Bookended NFKD & 80-Bit BIP-39 Sanitization Pipeline (Stages 1-8)
 * Faithful TypeScript port of the attached Python pipeline.
 */
import { crc32, sha256Bytes } from './sha256';

export const FRAME_MAGIC = 0x5331; // 'S1'
export const MOLD_DIGIT_SPACES = '24681214243237446467890102';
export const MAX_STRIDE_RATE = 0b0000001;
const ZWJ_BYTES = new Uint8Array([0xe2, 0x80, 0x8d]);

const SYLLABLES_A = [
  'ab', 'ac', 'ad', 'af', 'ag', 'al', 'am', 'an', 'ap', 'ar', 'as', 'at',
  'ba', 'be', 'bi', 'bo', 'bu', 'ca', 'ce', 'ci', 'co', 'cu', 'da', 'de',
  'di', 'do', 'du', 'el', 'en', 'er', 'es', 'fa', 'fi', 'fo', 'ga', 'ge',
  'gi', 'go', 'ha', 'he', 'hi', 'ho', 'in', 'io', 'ka', 'ke', 'ki', 'ko',
  'la', 'le', 'li', 'lo', 'lu', 'ma', 'me', 'mi', 'mo', 'mu', 'na', 'ne',
  'ni', 'no', 'nu', 'or', 'pa', 'pe', 'pi', 'po', 'ra', 're', 'ri', 'ro',
];
const SYLLABLES_B = [
  'ban', 'bel', 'bit', 'box', 'can', 'cap', 'car', 'cat', 'cod', 'cup',
  'den', 'dot', 'elm', 'end', 'fan', 'fin', 'fox', 'gem', 'hat', 'hex',
  'ice', 'ion', 'jet', 'key', 'kin', 'lab', 'lap', 'log', 'map', 'max',
  'net', 'nod', 'oak', 'orb', 'pad', 'pan', 'pen', 'pin', 'pod', 'ray',
  'rib', 'rim', 'rod', 'run', 'set', 'sky', 'sun', 'tag', 'tap', 'ten',
  'tin', 'top', 'urn', 'van', 'vec', 'web', 'win', 'zen', 'arc', 'bit',
];

let cachedVocab: string[] | null = null;

export function build2048Vocabulary(): string[] {
  if (cachedVocab) return cachedVocab;
  const seen = new Set<string>();
  const vocab: string[] = [];
  for (const a of SYLLABLES_A) {
    for (const b of SYLLABLES_B) {
      const token = `${a}${b}`.normalize('NFKD');
      if (!seen.has(token)) {
        seen.add(token);
        vocab.push(token);
      }
      if (vocab.length === 2048) {
        cachedVocab = vocab;
        return vocab;
      }
    }
  }
  cachedVocab = vocab;
  return vocab;
}

export interface WilsonLoopResult {
  holonomyRad: number;
  wilsonMatrix: [[number, number], [number, number]];
  wilsonTrace: number;
}

export function computeAbelianWilsonLoop(thetaUpper = Math.PI / 2, phiSpan = Math.PI / 2): WilsonLoopResult {
  const aPhi = 0.5 * (1 - Math.cos(thetaUpper));
  const holonomyRad = aPhi * phiSpan;
  const c = Math.cos(holonomyRad);
  const s = Math.sin(holonomyRad);
  return {
    holonomyRad,
    wilsonMatrix: [
      [c, -s],
      [s, c],
    ],
    wilsonTrace: 2 * c,
  };
}

export interface SanitizedBitsResult {
  cleanText: string;
  hex: string;
  rawBits: string;
  bits80: string;
  digits39: string;
}

export function nfkdSanitizeAndExtractBits(rawInput: string): SanitizedBitsResult {
  const nfkdText = rawInput.normalize('NFKD');
  // Strip format chars (Cf), non-spacing marks (Mn), and control chars (Cc)
  const cleanText = nfkdText.replace(/[\p{Cf}\p{Mn}\p{Cc}]/gu, '');
  const rawBytes = new TextEncoder().encode(cleanText);
  const hex = Array.from(rawBytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const rawBits = Array.from(rawBytes, (b) => b.toString(2).padStart(8, '0')).join('');

  let bits80: string;
  if (rawBits.length >= 80) {
    bits80 = rawBits.slice(0, 80);
  } else {
    const digest = sha256Bytes(rawBytes).subarray(0, 10);
    bits80 = Array.from(digest, (b) => b.toString(2).padStart(8, '0')).join('');
  }

  const int80 = BigInt(`0b${bits80}`);
  const base10_25 = int80.toString(10).padStart(25, '0');
  const crcVal = BigInt(crc32(bits80));
  const crc14 = ((crcVal * 1000003n) % 100000000000000n).toString(10).padStart(14, '0');
  const digits39 = `${base10_25}${crc14}`;

  return { cleanText, hex, rawBits, bits80, digits39 };
}

export interface StraddleCandidate {
  bitOffset: number;
  bits11: string;
  index2048: number;
  word: string;
}

export function bip39DictionaryBarrelStraddle(
  bits80: string,
  suffixFilter = '',
  rivetStep = 5
): {
  allFitCandidates: StraddleCandidate[];
  filteredMatches: StraddleCandidate[];
  barrelRotatedBits: string;
} {
  const vocab = build2048Vocabulary();
  const candidates: StraddleCandidate[] = [];
  for (let offset = 0; offset <= bits80.length - 11; offset++) {
    const bits11 = bits80.slice(offset, offset + 11);
    const index2048 = parseInt(bits11, 2);
    candidates.push({
      bitOffset: offset,
      bits11,
      index2048,
      word: vocab[index2048],
    });
  }
  const rot = ((rivetStep % bits80.length) + bits80.length) % bits80.length;
  const barrelRotatedBits = bits80.slice(rot) + bits80.slice(0, rot);
  const filteredMatches = suffixFilter
    ? candidates.filter((c) => c.word.endsWith(suffixFilter.toLowerCase()))
    : candidates;

  return { allFitCandidates: candidates, filteredMatches, barrelRotatedBits };
}

export interface MoldTransition {
  moldIndex: number;
  moldDigit: number;
  evenRoute: string;
  leftRoute: string;
  collisionTriggered: boolean;
}

export function applyMoldParityTransencoder(
  bits80: string,
  moldSpaces = MOLD_DIGIT_SPACES,
  strideRate = MAX_STRIDE_RATE
): {
  moldSlotsCount: number;
  collisionsCount: number;
  transencodedBits80: string;
  transitions: MoldTransition[];
} {
  const moldSlots = Array.from(moldSpaces, (ch) => parseInt(ch, 10)).filter((n) => !Number.isNaN(n));
  const stateBits = Array.from(bits80, (b) => (b === '1' ? 1 : 0));
  const len = stateBits.length;
  let leftPtr = 0;
  let rightPtr = len - 1;
  let collisionsCount = 0;
  const transitions: MoldTransition[] = [];

  for (let stepIdx = 0; stepIdx < moldSlots.length; stepIdx++) {
    const slotVal = moldSlots[stepIdx];
    const lBit = stateBits[leftPtr];
    const rBit = stateBits[rightPtr];
    const leftIsOdd = leftPtr % 2 === 1;
    const rightIsRight = rBit === 1;

    let evenRoute = 'HOLD';
    if (leftIsOdd) {
      evenRoute = 'RIGHT';
      leftPtr = (leftPtr + strideRate) % len;
    }

    let leftRoute = 'RIGHT';
    if (rightIsRight) {
      leftRoute = 'LEFT';
      rightPtr = (rightPtr - strideRate + len) % len;
    } else {
      rightPtr = (rightPtr + strideRate) % len;
    }

    const collisionTriggered = leftPtr === rightPtr || ((lBit ^ rBit) === 1 && slotVal % 2 === 0);
    if (collisionTriggered) {
      collisionsCount++;
      const echoIdx = (leftPtr + Math.floor(strideRate / 2)) % len;
      stateBits[leftPtr] ^= 1;
      stateBits[echoIdx] ^= rBit;
    }

    transitions.push({
      moldIndex: stepIdx,
      moldDigit: slotVal,
      evenRoute,
      leftRoute,
      collisionTriggered,
    });
  }

  return {
    moldSlotsCount: moldSlots.length,
    collisionsCount,
    transencodedBits80: stateBits.join(''),
    transitions,
  };
}

export interface So2Step {
  stepIndex: number;
  t: number;
  so2CompactedAngle: number;
  s1Projection: [number, number];
  velocityVector: [number, number];
}

export function runSo2MiddleCore(wilsonInit: WilsonLoopResult, transencodedBits: string, nSteps = 8): So2Step[] {
  const phi0 = wilsonInit.holonomyRad;
  const phaseBias = (parseInt(transencodedBits.slice(0, 16), 2) / 65535) * (Math.PI / 4);
  const steps: So2Step[] = [];
  for (let k = 0; k < nSteps; k++) {
    const tk = (2 * Math.PI * k) / nSteps;
    const angle = (tk + phi0 * (tk / (2 * Math.PI)) + phaseBias) % (2 * Math.PI);
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    const vx = -Math.sin(angle);
    const vy = Math.cos(angle);
    steps.push({
      stepIndex: k,
      t: Number(tk.toFixed(6)),
      so2CompactedAngle: Number(angle.toFixed(6)),
      s1Projection: [Number(x.toFixed(6)), Number(y.toFixed(6))],
      velocityVector: [Number(vx.toFixed(6)), Number(vy.toFixed(6))],
    });
  }
  return steps;
}

function bytesToUrlSafeB64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_');
}

function urlSafeB64ToBytes(b64: string): Uint8Array | null {
  try {
    const std = b64.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(std);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

export interface RecoveredFrame {
  tag: string;
  primaryVal: number;
  coordX: number;
  coordY: number;
}

export function dynamicStrideEncaseAndRecover(
  wilsonInit: WilsonLoopResult,
  steps: So2Step[],
  wilsonFinal: WilsonLoopResult,
  bits80: string,
  clipLeft = 17,
  clipRight = 19
): {
  b64Stream: string;
  strideBytes: number;
  clippedB64: string;
  recoveredFrames: RecoveredFrame[];
} {
  const b80Hi = Number(BigInt(`0b${bits80.slice(0, 40)}`) >> 20n);
  const b80Lo = Number(BigInt(`0b${bits80.slice(40)}`) >> 20n);
  const b80HiLow = Number(BigInt(`0b${bits80.slice(0, 40)}`) & 0xfffffn);
  const b80LoLow = Number(BigInt(`0b${bits80.slice(40)}`) & 0xfffffn);

  const records: Array<[number, number, number, number, number, number]> = [
    [0x0001, wilsonInit.holonomyRad, wilsonInit.wilsonTrace, b80Hi, b80Lo, 0],
    ...steps.map((s): [number, number, number, number, number, number] => [
      0x0100 + s.stepIndex,
      s.so2CompactedAngle,
      s.s1Projection[0],
      s.s1Projection[1],
      s.velocityVector[0],
      s.velocityVector[1],
    ]),
    [0xffff, wilsonFinal.holonomyRad, wilsonFinal.wilsonTrace, b80HiLow, b80LoLow, 0],
  ];

  const strideBytes = 36; // 4B left guard + 3B ZWJ + 22B core + 3B ZWJ + 4B right guard
  const streamChunks: Uint8Array[] = [];

  for (const rec of records) {
    const inner = new Uint8Array(28);
    inner.set(ZWJ_BYTES, 0);
    const dvCore = new DataView(inner.buffer, 3, 22);
    dvCore.setUint16(0, rec[0], false);
    dvCore.setFloat32(2, rec[1], false);
    dvCore.setFloat32(6, rec[2], false);
    dvCore.setFloat32(10, rec[3], false);
    dvCore.setFloat32(14, rec[4], false);
    dvCore.setFloat32(18, rec[5], false);
    inner.set(ZWJ_BYTES, 25);

    const crc16 = crc32(inner) & 0xffff;
    const frame = new Uint8Array(strideBytes);
    const dvFrame = new DataView(frame.buffer);
    dvFrame.setUint16(0, FRAME_MAGIC, false);
    dvFrame.setUint16(2, strideBytes, false);
    frame.set(inner, 4);
    dvFrame.setUint16(32, strideBytes, false);
    dvFrame.setUint16(34, crc16, false);
    streamChunks.push(frame);
  }

  const rawLen = streamChunks.length * strideBytes;
  const padLen = (3 - (rawLen % 3)) % 3;
  const fullStream = new Uint8Array(rawLen + padLen);
  streamChunks.forEach((chunk, i) => fullStream.set(chunk, i * strideBytes));

  const b64Stream = bytesToUrlSafeB64(fullStream);
  const safeLeft = Math.min(Math.max(0, clipLeft), Math.floor(b64Stream.length / 3));
  const safeRight = Math.min(Math.max(0, clipRight), Math.floor(b64Stream.length / 3));
  const clippedB64 = b64Stream.slice(safeLeft, b64Stream.length - safeRight);

  // Dual-side clip recovery across 4 Base64 quantum shifts
  let bestRecords: RecoveredFrame[] = [];
  for (let shift = 0; shift < 4; shift++) {
    const shifted = clippedB64.slice(shift);
    const trimmed = shifted.slice(0, shifted.length - (shifted.length % 4));
    if (!trimmed) continue;
    const raw = urlSafeB64ToBytes(trimmed);
    if (!raw) continue;

    const found: RecoveredFrame[] = [];
    let idx = 0;
    const dv = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
    while (idx <= raw.length - 8) {
      const magic = dv.getUint16(idx, false);
      const stride = dv.getUint16(idx + 2, false);
      if (magic === FRAME_MAGIC && stride >= 12 && stride <= 256 && idx + stride <= raw.length) {
        const inner = raw.subarray(idx + 4, idx + stride - 4);
        const tailStride = dv.getUint16(idx + stride - 4, false);
        const tailCrc = dv.getUint16(idx + stride - 2, false);
        const calcCrc = crc32(inner) & 0xffff;
        const zwjStart = inner[0] === 0xe2 && inner[1] === 0x80 && inner[2] === 0x8d;
        const zwjEnd =
          inner[inner.length - 3] === 0xe2 &&
          inner[inner.length - 2] === 0x80 &&
          inner[inner.length - 1] === 0x8d;

        if (tailStride === stride && tailCrc === calcCrc && zwjStart && zwjEnd) {
          const coreDv = new DataView(inner.buffer, inner.byteOffset + 3, 22);
          found.push({
            tag: `0x${coreDv.getUint16(0, false).toString(16).padStart(4, '0')}`,
            primaryVal: Number(coreDv.getFloat32(2, false).toFixed(6)),
            coordX: Number(coreDv.getFloat32(6, false).toFixed(6)),
            coordY: Number(coreDv.getFloat32(10, false).toFixed(6)),
          });
          idx += stride;
          continue;
        }
      }
      idx++;
    }
    if (found.length > bestRecords.length) bestRecords = found;
  }

  return { b64Stream, strideBytes, clippedB64, recoveredFrames: bestRecords };
}

export function emitDynamicLatex(steps: So2Step[], digits39: string, strideBytes: number): string {
  const coordLines = steps
    .map((s) => `      (${s.s1Projection[0]}, ${s.s1Projection[1]}, 0) % step ${s.stepIndex} | stride=${strideBytes}B`)
    .join('\n');
  return `\\documentclass[tikz,border=4pt]{standalone}
\\usepackage{pgfplots}
\\pgfplotsset{compat=1.18}
\\begin{document}
\\begin{tikzpicture}
  \\begin{axis}[
    view={115}{28}, axis lines=none,
    xmin=-1.25, xmax=1.25, ymin=-1.25, ymax=1.25, zmin=-1.25, zmax=1.25,
    title={\\small $\\mathcal{W}(C)$ Bookended Pipeline | 39-Digit: \\texttt{${digits39.slice(0, 13)}...} | Stride=${strideBytes}B}
  ]
    \\addplot3[only marks, mark=*, mark size=2.2pt, red] coordinates {
${coordLines}
    };
  \\end{axis}
\\end{tikzpicture}
\\end{document}`;
}
