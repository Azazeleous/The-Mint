/**
 * CRYPTIC Exact SHA-256 Round & Schedule Inversion Engine + Unbound Inverse Proof
 * Faithful TypeScript port of:
 *   - src/ingestion/sha256_inverse.py
 *   - src/verification/unbound_inverse.py (AE.MINERVA.UNBOUND.INVERSE/1)
 *
 * Mathematical scope invariant:
 *   A SHA-256 compression round is an exact 32-bit bijection when its message-schedule
 *   word W[t] and round constant K[t] are known. Similarly, the message schedule W[0..63]
 *   is exactly reversible from its terminal 16-word boundary W[48..63]. A bare 256-bit
 *   digest alone does NOT supply W[48..63]; therefore this verified round/schedule-boundary
 *   inverse is an audit & proof mechanism, NOT a general SHA-256 preimage attack.
 */

import { SHA256_IV, SHA256_K, padSha256, rotr32, sha256Hex } from './sha256';

export type State8 = [number, number, number, number, number, number, number, number];

export function bigSigma0(x: number): number {
  return (rotr32(x, 2) ^ rotr32(x, 13) ^ rotr32(x, 22)) >>> 0;
}

export function bigSigma1(x: number): number {
  return (rotr32(x, 6) ^ rotr32(x, 11) ^ rotr32(x, 25)) >>> 0;
}

export function smallSigma0(x: number): number {
  return (rotr32(x, 7) ^ rotr32(x, 18) ^ (x >>> 3)) >>> 0;
}

export function smallSigma1(x: number): number {
  return (rotr32(x, 17) ^ rotr32(x, 19) ^ (x >>> 10)) >>> 0;
}

export function ch32(x: number, y: number, z: number): number {
  return ((x & y) ^ ((~x) & z)) >>> 0;
}

export function maj32(x: number, y: number, z: number): number {
  return ((x & y) ^ (x & z) ^ (y & z)) >>> 0;
}

export function u32Hex(n: number): string {
  return (n >>> 0).toString(16).padStart(8, '0');
}

export function state8ToHex(state: readonly number[]): string {
  return state.map(u32Hex).join('');
}

export function statesEqual(a: readonly number[], b: readonly number[]): boolean {
  if (a.length !== 8 || b.length !== 8) return false;
  for (let i = 0; i < 8; i++) {
    if ((a[i] >>> 0) !== (b[i] >>> 0)) return false;
  }
  return true;
}

export function countStateBitErrors(a: readonly number[], b: readonly number[]): number {
  let bits = 0;
  for (let i = 0; i < 8; i++) {
    let diff = ((a[i] >>> 0) ^ (b[i] >>> 0)) >>> 0;
    while (diff !== 0) {
      diff &= diff - 1;
      bits++;
    }
  }
  return bits;
}

/**
 * Execute one exact forward SHA-256 compression round.
 */
export function sha256RoundForward(
  state: readonly number[],
  scheduleWord: number,
  roundConstant: number
): State8 {
  const [a, b, c, d, e, f, g, h] = state;
  const t1 = (h + bigSigma1(e) + ch32(e, f, g) + roundConstant + scheduleWord) >>> 0;
  const t2 = (bigSigma0(a) + maj32(a, b, c)) >>> 0;
  return [
    (t1 + t2) >>> 0,
    a >>> 0,
    b >>> 0,
    c >>> 0,
    (d + t1) >>> 0,
    e >>> 0,
    f >>> 0,
    g >>> 0,
  ];
}

/**
 * Invert one SHA-256 compression round given the post-round state, W[t], and K[t].
 */
export function sha256RoundInverse(
  stateOut: readonly number[],
  scheduleWord: number,
  roundConstant: number
): State8 {
  const [aOut, bOut, cOut, dOut, eOut, fOut, gOut, hOut] = stateOut;
  const a = bOut >>> 0;
  const b = cOut >>> 0;
  const c = dOut >>> 0;
  const e = fOut >>> 0;
  const f = gOut >>> 0;
  const g = hOut >>> 0;
  const t2 = (bigSigma0(a) + maj32(a, b, c)) >>> 0;
  const t1 = (aOut - t2) >>> 0;
  const d = (eOut - t1) >>> 0;
  const h = (t1 - bigSigma1(e) - ch32(e, f, g) - roundConstant - scheduleWord) >>> 0;
  return [a, b, c, d, e, f, g, h];
}

/**
 * Expand the 16 input message words W[0..15] to the full 64-word SHA-256 schedule.
 */
export function expandMessageSchedule(first16: readonly number[]): number[] {
  if (first16.length !== 16) {
    throw new Error('Expected 16 initial message-schedule words.');
  }
  const w = new Array<number>(64);
  for (let i = 0; i < 16; i++) w[i] = first16[i] >>> 0;
  for (let t = 16; t < 64; t++) {
    w[t] = (smallSigma1(w[t - 2]) + w[t - 7] + smallSigma0(w[t - 15]) + w[t - 16]) >>> 0;
  }
  return w;
}

/**
 * Recover the full 64-word SHA-256 message schedule W[0..63] backwards from W[48..63].
 */
export function reverseMessageSchedule(last16: readonly number[]): number[] {
  if (last16.length !== 16) {
    throw new Error('Expected 16 terminal message-schedule words (W[48..63]).');
  }
  const w = new Array<number>(64).fill(0);
  for (let i = 0; i < 16; i++) w[48 + i] = last16[i] >>> 0;
  for (let t = 63; t >= 16; t--) {
    w[t - 16] = (w[t] - smallSigma1(w[t - 2]) - w[t - 7] - smallSigma0(w[t - 15])) >>> 0;
  }
  return w;
}

/**
 * Unbound Inverse Module receipt matching src/verification/unbound_inverse.py
 * Schema: AE.MINERVA.UNBOUND.INVERSE/1
 */
export interface InverseReceipt {
  schema: 'AE.MINERVA.UNBOUND.INVERSE/1';
  verified: boolean;
  right_inverse_verified: boolean; // F(F^-1(Y)) == Y
  left_inverse_verified: boolean;  // F^-1(F(x)) == x
  schedule_boundary_verified: boolean;
  iv_recovery_verified: boolean;
  target_digest: string;
  replayed_digest: string;
  recovered_iv_hex: string;
  expected_iv_hex: string;
  bit_error_count: number;
  proof_fingerprint: string;
}

export interface RoundTraceEntry {
  round: number; // 0..63
  kWord: number;
  wForward: number;
  wRecovered: number;
  forwardIn: State8;
  forwardOut: State8;
  inverseOut: State8; // state recovered at entry to round t
  bitErrors: number;
}

export interface Sha256InversionProofResult {
  payload: string;
  encodingMode: 'utf8' | 'hex32';
  byteLength: number;
  blockCount: number;
  inspectedBlockIndex: number;
  digestHex: string;
  doubleSha256Hex: string;
  terminalScheduleW48_63: string[]; // 16 hex words (W[48..63])
  recoveredInitialW0_15: string[];  // 16 hex words recovered backwards from W[48..63]
  tamperRound: number | null;
  rounds: RoundTraceEntry[];
  receipt: InverseReceipt;
  scopeStatement: string;
}

export const SHA256_INVERSION_SCOPE_STATEMENT =
  'A SHA-256 compression round is an exact bijection when W[t] and K[t] are supplied, and W[0..63] is exactly recoverable from its terminal boundary W[48..63]. A bare 256-bit digest alone does not disclose W[48..63]; this proof validates deterministic round & schedule invertibility and is not a general SHA-256 preimage attack.';

function hexToBytes(hex: string): Uint8Array | null {
  const clean = hex.trim().replace(/^0x/i, '');
  if (!/^[0-9a-fA-F]+$/.test(clean) || clean.length % 2 !== 0) return null;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

/**
 * Run complete 64-round NIST SHA-256 forward compression + schedule boundary reversal
 * + 64-round backward inversion + Unbound Inverse Module (F(F^-1(Y))==Y & F^-1(F(x))==x) verification.
 */
export function runFull64RoundInversionProof(
  payload: string,
  options?: { tamperRound?: number | null; preferHex32?: boolean }
): Sha256InversionProofResult {
  const tamperRound =
    typeof options?.tamperRound === 'number' && options.tamperRound >= 0 && options.tamperRound <= 63
      ? options.tamperRound
      : null;

  let rawBytes: Uint8Array;
  let encodingMode: 'utf8' | 'hex32' = 'utf8';
  const trimmed = payload.trim();

  if (options?.preferHex32 && /^[0-9a-fA-F]{64}$/.test(trimmed)) {
    rawBytes = hexToBytes(trimmed) ?? new TextEncoder().encode(payload);
    encodingMode = 'hex32';
  } else {
    rawBytes = new TextEncoder().encode(payload);
  }

  const padded = padSha256(rawBytes);
  const blockCount = padded.length / 64;

  // Forward pass over all 64-byte blocks
  let chainingState: State8 = [
    SHA256_IV[0], SHA256_IV[1], SHA256_IV[2], SHA256_IV[3],
    SHA256_IV[4], SHA256_IV[5], SHA256_IV[6], SHA256_IV[7],
  ];

  interface BlockRecord {
    entryState: State8;
    exitState: State8;
    preFeedForward: State8;
    wForward: number[];
    forwardStates: State8[]; // length 65 (index 0..64)
  }

  const blockRecords: BlockRecord[] = [];

  for (let b = 0; b < blockCount; b++) {
    const chunk = padded.subarray(b * 64, (b + 1) * 64);
    const dv = new DataView(chunk.buffer, chunk.byteOffset, 64);
    const first16: number[] = [];
    for (let i = 0; i < 16; i++) first16.push(dv.getUint32(i * 4, false));
    const wForward = expandMessageSchedule(first16);

    const forwardStates: State8[] = [chainingState];
    let cur: State8 = [...chainingState] as State8;
    for (let t = 0; t < 64; t++) {
      cur = sha256RoundForward(cur, wForward[t], SHA256_K[t]);
      forwardStates.push(cur);
    }

    const exitState: State8 = [
      (chainingState[0] + cur[0]) >>> 0,
      (chainingState[1] + cur[1]) >>> 0,
      (chainingState[2] + cur[2]) >>> 0,
      (chainingState[3] + cur[3]) >>> 0,
      (chainingState[4] + cur[4]) >>> 0,
      (chainingState[5] + cur[5]) >>> 0,
      (chainingState[6] + cur[6]) >>> 0,
      (chainingState[7] + cur[7]) >>> 0,
    ];

    blockRecords.push({
      entryState: chainingState,
      exitState,
      preFeedForward: cur,
      wForward,
      forwardStates,
    });
    chainingState = exitState;
  }

  const finalDigestBytes = new Uint8Array(32);
  const digestView = new DataView(finalDigestBytes.buffer);
  for (let i = 0; i < 8; i++) digestView.setUint32(i * 4, chainingState[i], false);
  const digestHex = state8ToHex(chainingState);
  const doubleSha256Hex = sha256Hex(finalDigestBytes);

  // Inspect block 0 (for <= 55 bytes / hex32 this is the sole block; for multi-block it anchors directly to SHA256_IV)
  const inspectedBlockIndex = 0;
  const block = blockRecords[inspectedBlockIndex];
  const terminal16 = block.wForward.slice(48, 64);

  // Reverse schedule backwards from W[48..63]
  const wRecovered = reverseMessageSchedule(terminal16);
  const wForInverse = [...wRecovered];
  if (tamperRound !== null) {
    // Flip least-significant bit of W[tamperRound] to prove fail-closed verification
    wForInverse[tamperRound] = (wForInverse[tamperRound] ^ 1) >>> 0;
  }

  // Verify schedule reconstruction matches forward schedule
  const reExpanded = expandMessageSchedule(wForInverse.slice(0, 16));
  let scheduleMatches = true;
  for (let t = 0; t < 64; t++) {
    if ((wForInverse[t] >>> 0) !== (block.wForward[t] >>> 0) || (reExpanded[t] >>> 0) !== (block.wForward[t] >>> 0)) {
      scheduleMatches = false;
      break;
    }
  }

  // Strip feed-forward Davies-Meyer addition: preFeedForward = (exitState - entryState) mod 2^32
  let invCur: State8 = [
    (block.exitState[0] - block.entryState[0]) >>> 0,
    (block.exitState[1] - block.entryState[1]) >>> 0,
    (block.exitState[2] - block.entryState[2]) >>> 0,
    (block.exitState[3] - block.entryState[3]) >>> 0,
    (block.exitState[4] - block.entryState[4]) >>> 0,
    (block.exitState[5] - block.entryState[5]) >>> 0,
    (block.exitState[6] - block.entryState[6]) >>> 0,
    (block.exitState[7] - block.entryState[7]) >>> 0,
  ];

  // Step backwards from round 63 down to round 0
  const inverseEntryStates = new Array<State8>(64);
  for (let t = 63; t >= 0; t--) {
    invCur = sha256RoundInverse(invCur, wForInverse[t], SHA256_K[t]);
    inverseEntryStates[t] = invCur;
  }

  const recoveredInitialState = inverseEntryStates[0];
  const expectedIv: State8 = [
    SHA256_IV[0], SHA256_IV[1], SHA256_IV[2], SHA256_IV[3],
    SHA256_IV[4], SHA256_IV[5], SHA256_IV[6], SHA256_IV[7],
  ];

  // Left-inverse check: F^-1(F(x)) == x (recovered initial state equals SHA256_IV)
  const ivRecoveryVerified = statesEqual(recoveredInitialState, expectedIv);
  const leftInverseVerified = ivRecoveryVerified && scheduleMatches;

  // Right-inverse check: F(F^-1(Y)) == Y (replay recovered state & recovered schedule forward)
  let replayState: State8 = [...recoveredInitialState] as State8;
  for (let t = 0; t < 64; t++) {
    replayState = sha256RoundForward(replayState, wForInverse[t], SHA256_K[t]);
  }
  const replayedBlockExit: State8 = [
    (recoveredInitialState[0] + replayState[0]) >>> 0,
    (recoveredInitialState[1] + replayState[1]) >>> 0,
    (recoveredInitialState[2] + replayState[2]) >>> 0,
    (recoveredInitialState[3] + replayState[3]) >>> 0,
    (recoveredInitialState[4] + replayState[4]) >>> 0,
    (recoveredInitialState[5] + replayState[5]) >>> 0,
    (recoveredInitialState[6] + replayState[6]) >>> 0,
    (recoveredInitialState[7] + replayState[7]) >>> 0,
  ];
  const rightInverseVerified = statesEqual(replayedBlockExit, block.exitState) && scheduleMatches;

  // Build per-round trace for the 64-round bijective inspector
  const rounds: RoundTraceEntry[] = [];
  for (let t = 0; t < 64; t++) {
    rounds.push({
      round: t,
      kWord: SHA256_K[t],
      wForward: block.wForward[t],
      wRecovered: wForInverse[t],
      forwardIn: block.forwardStates[t],
      forwardOut: block.forwardStates[t + 1],
      inverseOut: inverseEntryStates[t],
      bitErrors: countStateBitErrors(block.forwardStates[t], inverseEntryStates[t]),
    });
  }

  const totalIvBitErrors = countStateBitErrors(recoveredInitialState, expectedIv);
  const verified = rightInverseVerified && leftInverseVerified && scheduleMatches && ivRecoveryVerified;

  const terminalHexList = terminal16.map(u32Hex);
  const recoveredInitialHexList = wForInverse.slice(0, 16).map(u32Hex);

  const proofFingerprint = sha256Hex(
    JSON.stringify({
      schema: 'AE.MINERVA.UNBOUND.INVERSE/1',
      digestHex,
      terminalScheduleW48_63: terminalHexList,
      recoveredIvHex: state8ToHex(recoveredInitialState),
      verified,
    })
  );

  const receipt: InverseReceipt = {
    schema: 'AE.MINERVA.UNBOUND.INVERSE/1',
    verified,
    right_inverse_verified: rightInverseVerified,
    left_inverse_verified: leftInverseVerified,
    schedule_boundary_verified: scheduleMatches,
    iv_recovery_verified: ivRecoveryVerified,
    target_digest: state8ToHex(block.exitState),
    replayed_digest: state8ToHex(replayedBlockExit),
    recovered_iv_hex: state8ToHex(recoveredInitialState),
    expected_iv_hex: state8ToHex(expectedIv),
    bit_error_count: totalIvBitErrors,
    proof_fingerprint: proofFingerprint,
  };

  return {
    payload,
    encodingMode,
    byteLength: rawBytes.length,
    blockCount,
    inspectedBlockIndex,
    digestHex,
    doubleSha256Hex,
    terminalScheduleW48_63: terminalHexList,
    recoveredInitialW0_15: recoveredInitialHexList,
    tamperRound,
    rounds,
    receipt,
    scopeStatement: SHA256_INVERSION_SCOPE_STATEMENT,
  };
}
