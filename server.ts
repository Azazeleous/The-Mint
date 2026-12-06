import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';

// ============================================================================
// BITCOIN ADDRESS VALIDATION (Base58Check & Bech32 / Bech32m)
// ============================================================================
const BASE58_ALPHABET = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const BECH32_CHARSET = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';
const SENSITIVE_FIELD_RE = /(?:private[_-]?key|mnemonic|seed[_-]?phrase|password|secret|authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|credential)/i;

interface AddressValidationResult {
  valid: boolean;
  address: string;
  format: 'P2PKH' | 'P2SH' | 'BECH32_P2WPKH' | 'BECH32_P2WSH' | 'BECH32M_TAPROOT' | 'UNKNOWN';
  network: 'mainnet' | 'testnet' | 'unknown';
  checksumVerified: boolean;
  reason?: string;
}

function decodeBase58(input: string): Buffer | null {
  let num = 0n;
  for (const ch of input) {
    const idx = BASE58_ALPHABET.indexOf(ch);
    if (idx === -1) return null;
    num = num * 58n + BigInt(idx);
  }
  const bytes: number[] = [];
  while (num > 0n) {
    bytes.push(Number(num & 0xffn));
    num >>= 8n;
  }
  bytes.reverse();
  let leadingZeros = 0;
  for (const ch of input) {
    if (ch === '1') leadingZeros++;
    else break;
  }
  return Buffer.concat([Buffer.alloc(leadingZeros), Buffer.from(bytes)]);
}

function bech32Polymod(values: number[]): number {
  const GEN = [0x3b6a57b2, 0x26508e6d, 0x1ea119fa, 0x3d4233dd, 0x2a1462b3];
  let chk = 1;
  for (const v of values) {
    const top = chk >> 25;
    chk = ((chk & 0x1ffffff) << 5) ^ v;
    for (let i = 0; i < 5; i++) {
      if ((top >> i) & 1) chk ^= GEN[i];
    }
  }
  return chk;
}

function bech32HrpExpand(hrp: string): number[] {
  const out: number[] = [];
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) >> 5);
  out.push(0);
  for (let i = 0; i < hrp.length; i++) out.push(hrp.charCodeAt(i) & 31);
  return out;
}

function validateBitcoinAddress(raw: string): AddressValidationResult {
  const address = raw.trim();
  if (!address || address.length < 14 || address.length > 90) {
    return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Length out of Bitcoin address bounds' };
  }

  // Bech32 / Bech32m check (bc1... or tb1...)
  const lower = address.toLowerCase();
  const isMixedCase = address !== lower && address !== address.toUpperCase();
  if (lower.startsWith('bc1') || lower.startsWith('tb1')) {
    if (isMixedCase) {
      return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Bech32 addresses cannot mix case' };
    }
    const pos = lower.lastIndexOf('1');
    const hrp = lower.slice(0, pos);
    const dataPart = lower.slice(pos + 1);
    if (dataPart.length < 6) {
      return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Bech32 data part too short' };
    }
    const data: number[] = [];
    for (const ch of dataPart) {
      const idx = BECH32_CHARSET.indexOf(ch);
      if (idx === -1) {
        return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Invalid Bech32 character' };
      }
      data.push(idx);
    }
    const witnessVersion = data[0];
    const polymod = bech32Polymod([...bech32HrpExpand(hrp), ...data]);
    const isBech32 = witnessVersion === 0 && polymod === 1;
    const isBech32m = witnessVersion >= 1 && witnessVersion <= 16 && polymod === 0x2bc830a3;
    if (!isBech32 && !isBech32m) {
      return { valid: false, address, format: 'UNKNOWN', network: hrp === 'bc' ? 'mainnet' : 'testnet', checksumVerified: false, reason: 'Bech32/Bech32m checksum verification failed' };
    }
    const network = hrp === 'bc' ? 'mainnet' : 'testnet';
    let format: AddressValidationResult['format'] = 'BECH32_P2WPKH';
    if (witnessVersion === 1 && dataPart.length === 59) format = 'BECH32M_TAPROOT';
    else if (witnessVersion === 0 && dataPart.length === 59) format = 'BECH32_P2WSH';
    else if (witnessVersion === 0 && dataPart.length === 39) format = 'BECH32_P2WPKH';
    else if (witnessVersion >= 1) format = 'BECH32M_TAPROOT';

    return { valid: true, address: lower, format, network, checksumVerified: true };
  }

  // Base58Check (P2PKH 1... / P2SH 3... / testnet m,n,2)
  const decoded = decodeBase58(address);
  if (!decoded || decoded.length !== 25) {
    return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Invalid Base58Check length or characters' };
  }
  const payload = decoded.subarray(0, 21);
  const checksum = decoded.subarray(21);
  const hash1 = crypto.createHash('sha256').update(payload).digest();
  const hash2 = crypto.createHash('sha256').update(hash1).digest();
  if (!crypto.timingSafeEqual(checksum, hash2.subarray(0, 4))) {
    return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Base58Check SHA256d checksum mismatch' };
  }

  const version = payload[0];
  if (version === 0x00) return { valid: true, address, format: 'P2PKH', network: 'mainnet', checksumVerified: true };
  if (version === 0x05) return { valid: true, address, format: 'P2SH', network: 'mainnet', checksumVerified: true };
  if (version === 0x6f) return { valid: true, address, format: 'P2PKH', network: 'testnet', checksumVerified: true };
  if (version === 0xc4) return { valid: true, address, format: 'P2SH', network: 'testnet', checksumVerified: true };

  return { valid: false, address, format: 'UNKNOWN', network: 'unknown', checksumVerified: false, reason: 'Unsupported Bitcoin address version byte' };
}

function hasSensitiveField(obj: unknown, depth = 0): boolean {
  if (depth > 16 || obj === null || typeof obj !== 'object') return false;
  if (Array.isArray(obj)) return obj.some((item) => hasSensitiveField(item, depth + 1));
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (SENSITIVE_FIELD_RE.test(k)) return true;
    if (hasSensitiveField(v, depth + 1)) return true;
  }
  return false;
}

function sha256Hex(input: string): string {
  return crypto.createHash('sha256').update(input, 'utf8').digest('hex');
}

// ============================================================================
// IN-MEMORY RECEIPT LEDGER & COINBASE SPOT CACHE
// ============================================================================
interface PaymentRailReceipt {
  schema: 'cryptic.coinbase-btc-rail.v1';
  receipt_id: string;
  observation_id: string;
  created_at: string;
  rail_mode: 'coinbase_commerce_hosted' | 'bip21_coinbase_wallet_direct';
  destination_address: string;
  address_format: string;
  network: string;
  amount_btc: string;
  amount_sats: number;
  amount_usd: number | null;
  spot_rate_usd: number | null;
  label: string;
  memo: string;
  bip21_uri: string;
  coinbase_wallet_uri: string;
  qr_data_url: string;
  commerce_charge_code: string | null;
  commerce_hosted_url: string | null;
  status: 'awaiting_payment' | 'observed' | 'webhook_confirmed';
  payload_sha256: string;
}

const paymentReceipts: PaymentRailReceipt[] = [];

// ============================================================================
// SERVER-SIDE SHA-256 ROUND & SCHEDULE INVERSION VERIFIER (AE.MINERVA.UNBOUND.INVERSE/1)
// ============================================================================
const S256_IV = [
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
] as const;

const S256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
] as const;

function sRotr32(v: number, b: number): number {
  return ((v >>> b) | (v << (32 - b))) >>> 0;
}
function sBigS0(x: number): number {
  return (sRotr32(x, 2) ^ sRotr32(x, 13) ^ sRotr32(x, 22)) >>> 0;
}
function sBigS1(x: number): number {
  return (sRotr32(x, 6) ^ sRotr32(x, 11) ^ sRotr32(x, 25)) >>> 0;
}
function sSmallS0(x: number): number {
  return (sRotr32(x, 7) ^ sRotr32(x, 18) ^ (x >>> 3)) >>> 0;
}
function sSmallS1(x: number): number {
  return (sRotr32(x, 17) ^ sRotr32(x, 19) ^ (x >>> 10)) >>> 0;
}
function sCh(x: number, y: number, z: number): number {
  return ((x & y) ^ ((~x) & z)) >>> 0;
}
function sMaj(x: number, y: number, z: number): number {
  return ((x & y) ^ (x & z) ^ (y & z)) >>> 0;
}
function sRoundForward(st: readonly number[], w: number, k: number): number[] {
  const [a, b, c, d, e, f, g, h] = st;
  const t1 = (h + sBigS1(e) + sCh(e, f, g) + k + w) >>> 0;
  const t2 = (sBigS0(a) + sMaj(a, b, c)) >>> 0;
  return [(t1 + t2) >>> 0, a >>> 0, b >>> 0, c >>> 0, (d + t1) >>> 0, e >>> 0, f >>> 0, g >>> 0];
}
function sRoundInverse(st: readonly number[], w: number, k: number): number[] {
  const [aOut, bOut, cOut, dOut, eOut, fOut, gOut, hOut] = st;
  const a = bOut >>> 0;
  const b = cOut >>> 0;
  const c = dOut >>> 0;
  const e = fOut >>> 0;
  const f = gOut >>> 0;
  const g = hOut >>> 0;
  const t2 = (sBigS0(a) + sMaj(a, b, c)) >>> 0;
  const t1 = (aOut - t2) >>> 0;
  const d = (eOut - t1) >>> 0;
  const h = (t1 - sBigS1(e) - sCh(e, f, g) - k - w) >>> 0;
  return [a, b, c, d, e, f, g, h];
}
function sExpandSchedule(first16: readonly number[]): number[] {
  const w = new Array<number>(64);
  for (let i = 0; i < 16; i++) w[i] = first16[i] >>> 0;
  for (let t = 16; t < 64; t++) {
    w[t] = (sSmallS1(w[t - 2]) + w[t - 7] + sSmallS0(w[t - 15]) + w[t - 16]) >>> 0;
  }
  return w;
}
function sReverseSchedule(last16: readonly number[]): number[] {
  const w = new Array<number>(64).fill(0);
  for (let i = 0; i < 16; i++) w[48 + i] = last16[i] >>> 0;
  for (let t = 63; t >= 16; t--) {
    w[t - 16] = (w[t] - sSmallS1(w[t - 2]) - w[t - 7] - sSmallS0(w[t - 15])) >>> 0;
  }
  return w;
}
function sPadSha256(buf: Buffer): Buffer {
  const bitLen = BigInt(buf.length) * 8n;
  const padZeroLen = (55 - (buf.length % 64) + 64) % 64;
  const out = Buffer.alloc(buf.length + 1 + padZeroLen + 8);
  buf.copy(out, 0);
  out[buf.length] = 0x80;
  out.writeBigUInt64BE(bitLen, out.length - 8);
  return out;
}
function sStateHex(st: readonly number[]): string {
  return st.map((n) => (n >>> 0).toString(16).padStart(8, '0')).join('');
}
function sBitErrors(a: readonly number[], b: readonly number[]): number {
  let bits = 0;
  for (let i = 0; i < 8; i++) {
    let d = ((a[i] >>> 0) ^ (b[i] >>> 0)) >>> 0;
    while (d !== 0) {
      d &= d - 1;
      bits++;
    }
  }
  return bits;
}

interface ServerInversionVerification {
  verified: boolean;
  reason?: string;
  serverDigestHex: string;
  recoveredIvHex: string;
  expectedIvHex: string;
  bitErrorCount: number;
  rightInverseVerified: boolean;
  leftInverseVerified: boolean;
  scheduleBoundaryVerified: boolean;
  proofFingerprint: string;
}

function verifyMintSha256InversionProof(params: {
  payload: string;
  encodingMode: 'utf8' | 'hex32';
  terminalScheduleW48_63: string[];
  expectedDigest: string;
}): ServerInversionVerification {
  const expectedIvHex = sStateHex(S256_IV);
  const rawBuf =
    params.encodingMode === 'hex32' && /^[0-9a-fA-F]{64}$/.test(params.payload.trim())
      ? Buffer.from(params.payload.trim(), 'hex')
      : Buffer.from(params.payload, 'utf8');

  const serverDigestHex = crypto.createHash('sha256').update(rawBuf).digest('hex');
  if (params.terminalScheduleW48_63.length !== 16) {
    return {
      verified: false,
      reason: 'terminalScheduleW48_63 must contain exactly 16 uint32 hex words.',
      serverDigestHex,
      recoveredIvHex: '',
      expectedIvHex,
      bitErrorCount: 256,
      rightInverseVerified: false,
      leftInverseVerified: false,
      scheduleBoundaryVerified: false,
      proofFingerprint: '',
    };
  }

  const submittedLast16: number[] = [];
  for (const hexWord of params.terminalScheduleW48_63) {
    if (typeof hexWord !== 'string' || !/^[0-9a-fA-F]{8}$/.test(hexWord)) {
      return {
        verified: false,
        reason: 'Invalid uint32 hex word in terminalScheduleW48_63.',
        serverDigestHex,
        recoveredIvHex: '',
        expectedIvHex,
        bitErrorCount: 256,
        rightInverseVerified: false,
        leftInverseVerified: false,
        scheduleBoundaryVerified: false,
        proofFingerprint: '',
      };
    }
    submittedLast16.push(parseInt(hexWord, 16) >>> 0);
  }

  // Forward pass on Block 0 to obtain authoritative block exit & schedule
  const padded = sPadSha256(rawBuf);
  const first16: number[] = [];
  for (let i = 0; i < 16; i++) first16.push(padded.readUInt32BE(i * 4));
  const wForward = sExpandSchedule(first16);

  let fwdState: number[] = [...S256_IV];
  for (let t = 0; t < 64; t++) {
    fwdState = sRoundForward(fwdState, wForward[t], S256_K[t]);
  }
  const block0Exit = S256_IV.map((iv, i) => (iv + fwdState[i]) >>> 0);

  // Reconstruct full schedule from client-submitted W[48..63]
  const wRecovered = sReverseSchedule(submittedLast16);
  let scheduleBoundaryVerified = true;
  for (let t = 0; t < 64; t++) {
    if ((wRecovered[t] >>> 0) !== (wForward[t] >>> 0)) {
      scheduleBoundaryVerified = false;
      break;
    }
  }

  // Invert rounds 63..0 backwards from pre-feed-forward state
  let invState = block0Exit.map((v, i) => (v - S256_IV[i]) >>> 0);
  for (let t = 63; t >= 0; t--) {
    invState = sRoundInverse(invState, wRecovered[t], S256_K[t]);
  }
  const recoveredIvHex = sStateHex(invState);
  const bitErrorCount = sBitErrors(invState, S256_IV);
  const leftInverseVerified = bitErrorCount === 0 && scheduleBoundaryVerified;

  // Replay recovered IV forward to verify F(F^-1(Y)) == Y
  let replay = [...invState];
  for (let t = 0; t < 64; t++) {
    replay = sRoundForward(replay, wRecovered[t], S256_K[t]);
  }
  const replayedExit = invState.map((v, i) => (v + replay[i]) >>> 0);
  const rightInverseVerified = sBitErrors(replayedExit, block0Exit) === 0 && scheduleBoundaryVerified;

  const digestMatches = params.expectedDigest.trim().toLowerCase() === serverDigestHex.toLowerCase();
  const verified = digestMatches && scheduleBoundaryVerified && leftInverseVerified && rightInverseVerified;

  const proofFingerprint = sha256Hex(
    JSON.stringify({
      schema: 'AE.MINERVA.UNBOUND.INVERSE/1',
      digestHex: serverDigestHex,
      terminalScheduleW48_63: params.terminalScheduleW48_63.map((w) => w.toLowerCase()),
      recoveredIvHex,
      verified,
    })
  );

  let reason: string | undefined;
  if (!digestMatches) reason = 'Submitted digest does not match server-computed NIST SHA-256 digest.';
  else if (!scheduleBoundaryVerified) reason = 'Submitted terminal schedule W[48..63] failed exact schedule reversal check.';
  else if (!leftInverseVerified) reason = `64-round inverse failed IV recovery (${bitErrorCount} bit errors).`;
  else if (!rightInverseVerified) reason = 'Right-inverse forward replay F(F^-1(Y)) == Y failed.';

  return {
    verified,
    reason,
    serverDigestHex,
    recoveredIvHex,
    expectedIvHex,
    bitErrorCount,
    rightInverseVerified,
    leftInverseVerified,
    scheduleBoundaryVerified,
    proofFingerprint,
  };
}

interface CoinbaseMintCertificate {
  schema: 'cryptic.coinbase-mint-proof.v1';
  certificate_id: string;
  created_at: string;
  label: string;
  node13_anchor_id: string;
  node13_anchor_hash: string;
  memoryfabric_merkle_root: string;
  sha256_inversion_proof: {
    schema: 'AE.MINERVA.UNBOUND.INVERSE/1';
    server_verified: boolean;
    digest_sha256: string;
    recovered_iv_hex: string;
    right_inverse_verified: boolean;
    left_inverse_verified: boolean;
    schedule_boundary_verified: boolean;
    bit_error_count: number;
    proof_fingerprint: string;
    terminal_schedule_w48_63: string[];
  };
  coinbase_btc_rail: PaymentRailReceipt;
  certificate_sha256: string;
}

const mintCertificates: CoinbaseMintCertificate[] = [];

interface SpotCache {
  fetchedAt: number;
  spotUsd: number;
  buyUsd: number;
  sellUsd: number;
  source: string;
}

let spotCache: SpotCache | null = null;

async function fetchCoinbaseSpot(): Promise<SpotCache> {
  const now = Date.now();
  if (spotCache && now - spotCache.fetchedAt < 15_000) {
    return spotCache;
  }
  const headers = { Accept: 'application/json', 'User-Agent': 'CRYPTIC-Sovereign-Core/1.27' };
  const [spotRes, buyRes, sellRes] = await Promise.all([
    fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot', { headers }),
    fetch('https://api.coinbase.com/v2/prices/BTC-USD/buy', { headers }),
    fetch('https://api.coinbase.com/v2/prices/BTC-USD/sell', { headers }),
  ]);

  if (!spotRes.ok) {
    throw new Error(`Coinbase spot endpoint returned HTTP ${spotRes.status}`);
  }
  const spotJson = (await spotRes.json()) as { data?: { amount?: string } };
  const buyJson = buyRes.ok ? ((await buyRes.json()) as { data?: { amount?: string } }) : null;
  const sellJson = sellRes.ok ? ((await sellRes.json()) as { data?: { amount?: string } }) : null;

  const spotUsd = Number(spotJson.data?.amount);
  if (!Number.isFinite(spotUsd) || spotUsd <= 0) {
    throw new Error('Invalid spot price payload from Coinbase API');
  }
  const buyUsd = Number(buyJson?.data?.amount) || spotUsd;
  const sellUsd = Number(sellJson?.data?.amount) || spotUsd;

  spotCache = {
    fetchedAt: now,
    spotUsd,
    buyUsd,
    sellUsd,
    source: 'api.coinbase.com/v2/prices/BTC-USD',
  };
  return spotCache;
}

async function createApp() {
  const app = express();

  // Preserve raw body for Coinbase Commerce HMAC webhook verification
  app.use(
    express.json({
      limit: '64kb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = buf;
      },
    })
  );

  // 1. Rail Capability & Health Status (never reveals secret values)
  app.get('/api/coinbase/rail-status', (_req: Request, res: Response) => {
    const hasCommerceKey = Boolean(process.env.COINBASE_COMMERCE_API_KEY?.trim());
    const hasWebhookSecret = Boolean(process.env.COINBASE_WEBHOOK_SECRET?.trim());
    const defaultAddress = process.env.DEFAULT_COINBASE_BTC_ADDRESS?.trim() || '';
    const validatedDefault = defaultAddress ? validateBitcoinAddress(defaultAddress) : null;

    res.json({
      schema: 'cryptic.coinbase-btc-rail.v1',
      additive_rail_active: true,
      direct_bip21_coinbase_wallet: true,
      coinbase_commerce_configured: hasCommerceKey,
      webhook_hmac_configured: hasWebhookSecret,
      default_btc_address: validatedDefault?.valid ? validatedDefault.address : null,
      receipts_count: paymentReceipts.length,
      mint_certificates_count: mintCertificates.length,
      boundary_policy: 'read_only_and_invoice_only_no_private_keys',
    });
  });

  // 2. Live Coinbase Public BTC-USD Spot / Buy / Sell Price
  app.get('/api/coinbase/spot', async (_req: Request, res: Response) => {
    try {
      const data = await fetchCoinbaseSpot();
      res.json({
        currency_pair: 'BTC-USD',
        spot_usd: data.spotUsd,
        buy_usd: data.buyUsd,
        sell_usd: data.sellUsd,
        fetched_at: new Date(data.fetchedAt).toISOString(),
        source: data.source,
      });
    } catch (err) {
      res.status(502).json({
        error: 'Unable to reach Coinbase public pricing API',
        detail: err instanceof Error ? err.message : 'Upstream fetch error',
      });
    }
  });

  // 3. Validate a Public Bitcoin Address (Bech32, Bech32m Taproot, P2PKH, P2SH)
  app.post('/api/coinbase/validate-address', (req: Request, res: Response) => {
    if (hasSensitiveField(req.body)) {
      res.status(400).json({ error: 'Sensitive fields (private keys, seeds, mnemonics, or secrets) are strictly rejected.' });
      return;
    }
    const rawAddress = typeof req.body?.address === 'string' ? req.body.address : '';
    const result = validateBitcoinAddress(rawAddress);
    res.json(result);
  });

  // 4. Read-Only On-Chain Address Observation (Blockstream Esplora public API)
  app.get('/api/coinbase/address/:address/summary', async (req: Request, res: Response) => {
    const rawAddr = String(req.params.address || '');
    const validation = validateBitcoinAddress(rawAddr);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason || 'Invalid Bitcoin address', validation });
      return;
    }
    if (validation.network !== 'mainnet') {
      res.status(400).json({ error: 'On-chain public lookup currently supports Bitcoin mainnet addresses only.', validation });
      return;
    }

    try {
      const upstreamUrl = `https://blockstream.info/api/address/${encodeURIComponent(validation.address)}`;
      const upstream = await fetch(upstreamUrl, {
        headers: { Accept: 'application/json', 'User-Agent': 'CRYPTIC-Sovereign-Core/1.27' },
      });
      if (!upstream.ok) {
        res.status(502).json({ error: `Public Bitcoin observer returned HTTP ${upstream.status}` });
        return;
      }
      const data = (await upstream.json()) as {
        chain_stats?: { funded_txo_sum?: number; spent_txo_sum?: number; tx_count?: number };
        mempool_stats?: { funded_txo_sum?: number; spent_txo_sum?: number; tx_count?: number };
      };
      const funded = data.chain_stats?.funded_txo_sum ?? 0;
      const spent = data.chain_stats?.spent_txo_sum ?? 0;
      const confirmedSats = Math.max(0, funded - spent);
      const mempoolFunded = data.mempool_stats?.funded_txo_sum ?? 0;
      const mempoolSpent = data.mempool_stats?.spent_txo_sum ?? 0;
      const mempoolDeltaSats = mempoolFunded - mempoolSpent;
      const txCount = (data.chain_stats?.tx_count ?? 0) + (data.mempool_stats?.tx_count ?? 0);

      let spotUsd: number | null = null;
      try {
        const spot = await fetchCoinbaseSpot();
        spotUsd = spot.spotUsd;
      } catch {
        spotUsd = null;
      }

      const confirmedBtc = confirmedSats / 1e8;
      const observedAt = Math.floor(Date.now() / 1000);
      const payload = {
        canonical_asset_id: 'bitcoin:mainnet:btc',
        wallet_address: validation.address,
        address_format: validation.format,
        confirmed_sats: confirmedSats,
        confirmed_btc: Number(confirmedBtc.toFixed(8)),
        mempool_delta_sats: mempoolDeltaSats,
        tx_count: txCount,
        estimated_usd: spotUsd !== null ? Number((confirmedBtc * spotUsd).toFixed(2)) : null,
      };
      const payloadSha = sha256Hex(JSON.stringify(payload));
      const observationId = sha256Hex(`coinbase_btc_observer:${observedAt}:${payloadSha}`);

      res.json({
        schema: 'cryptic.universal-mining.v1',
        domain: 'digital_asset',
        source_id: 'coinbase.btc.readonly_observer',
        status: 'observed',
        observed_at: observedAt,
        observation_id: observationId,
        payload_sha256: payloadSha,
        payload,
      });
    } catch (err) {
      res.status(502).json({
        error: 'Unable to query read-only Bitcoin chain observer',
        detail: err instanceof Error ? err.message : 'Network error',
      });
    }
  });

  // 5. Create Additive Coinbase BTC Payment Rail Request (BIP-21 + QR + Optional Commerce Charge)
  app.post('/api/coinbase/payment-request', async (req: Request, res: Response) => {
    if (hasSensitiveField(req.body)) {
      res.status(400).json({ error: 'Sensitive fields (private keys, seeds, mnemonics, or secrets) are strictly rejected.' });
      return;
    }

    const rawAddress = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    const amountMode = req.body?.amountMode === 'USD' ? 'USD' : 'BTC';
    const rawAmount = Number(req.body?.amount);
    const rawLabel = typeof req.body?.label === 'string' ? req.body.label.replace(/[\r\n\t]/g, ' ').trim().slice(0, 80) : 'CRYPTIC Settlement';
    const rawMemo = typeof req.body?.memo === 'string' ? req.body.memo.replace(/[\r\n\t]/g, ' ').trim().slice(0, 140) : '';

    const validation = validateBitcoinAddress(rawAddress);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason || 'Valid public Bitcoin receiving address is required.' });
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 10_000_000) {
      res.status(400).json({ error: 'Amount must be a finite positive number.' });
      return;
    }

    let spotUsd: number | null = null;
    try {
      const spot = await fetchCoinbaseSpot();
      spotUsd = spot.spotUsd;
    } catch {
      spotUsd = null;
    }

    let amountBtcNum: number;
    let amountUsdNum: number | null;
    if (amountMode === 'USD') {
      if (spotUsd === null) {
        res.status(502).json({ error: 'Live Coinbase BTC-USD spot rate is unavailable; switch amount mode to BTC.' });
        return;
      }
      amountUsdNum = Number(rawAmount.toFixed(2));
      amountBtcNum = rawAmount / spotUsd;
    } else {
      amountBtcNum = rawAmount;
      amountUsdNum = spotUsd !== null ? Number((amountBtcNum * spotUsd).toFixed(2)) : null;
    }

    const amountSats = Math.round(amountBtcNum * 1e8);
    if (amountSats < 546) {
      res.status(400).json({ error: 'Amount is below the Bitcoin dust limit (546 satoshis).' });
      return;
    }
    const amountBtcStr = (amountSats / 1e8).toFixed(8).replace(/\.?0+$/, '');

    // Build standards-compliant BIP-21 URI
    const bip21Params = new URLSearchParams();
    bip21Params.set('amount', amountBtcStr);
    if (rawLabel) bip21Params.set('label', rawLabel);
    if (rawMemo) bip21Params.set('message', rawMemo);
    const bip21Uri = `bitcoin:${validation.address}?${bip21Params.toString()}`;

    // Coinbase Wallet universal link / BIP-21 compatible payload
    const coinbaseWalletUri = `https://go.cb-w.com/pay?address=${encodeURIComponent(validation.address)}&asset=BTC&amount=${encodeURIComponent(amountBtcStr)}`;

    let qrDataUrl: string;
    try {
      qrDataUrl = await QRCode.toDataURL(bip21Uri, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 220,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
    } catch {
      res.status(500).json({ error: 'Failed to generate payment QR code' });
      return;
    }

    // Optional real server-side Coinbase Commerce Charge creation when API key is present
    let commerceChargeCode: string | null = null;
    let commerceHostedUrl: string | null = null;
    let railMode: PaymentRailReceipt['rail_mode'] = 'bip21_coinbase_wallet_direct';

    const commerceApiKey = process.env.COINBASE_COMMERCE_API_KEY?.trim();
    if (commerceApiKey && amountUsdNum !== null) {
      try {
        const ccRes = await fetch('https://api.commerce.coinbase.com/charges', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CC-Api-Key': commerceApiKey,
            'X-CC-Version': '2018-03-22',
          },
          body: JSON.stringify({
            name: rawLabel || 'CRYPTIC BTC Settlement',
            description: rawMemo || `BTC rail invoice anchored to ${validation.address}`,
            pricing_type: 'fixed_price',
            local_price: {
              amount: amountUsdNum.toFixed(2),
              currency: 'USD',
            },
            metadata: {
              destination_btc_address: validation.address,
              amount_sats: String(amountSats),
              origin: 'cryptic_sovereign_core',
            },
          }),
        });
        if (ccRes.ok) {
          const ccJson = (await ccRes.json()) as { data?: { code?: string; hosted_url?: string } };
          if (ccJson.data?.hosted_url && ccJson.data.hosted_url.startsWith('https://')) {
            commerceChargeCode = ccJson.data.code ?? null;
            commerceHostedUrl = ccJson.data.hosted_url;
            railMode = 'coinbase_commerce_hosted';
          }
        }
      } catch {
        // Gracefully remain on direct BIP-21 Coinbase Wallet rail if Commerce upstream is unreachable
      }
    }

    const createdAt = new Date().toISOString();
    const canonicalPayload = JSON.stringify({
      destination_address: validation.address,
      amount_btc: amountBtcStr,
      amount_sats: amountSats,
      label: rawLabel,
      memo: rawMemo,
      bip21_uri: bip21Uri,
      created_at: createdAt,
    });
    const payloadSha = sha256Hex(canonicalPayload);
    const receiptId = `CB-BTC-${payloadSha.slice(0, 12).toUpperCase()}`;
    const observationId = sha256Hex(`cryptic.universal-mining.v1:digital_asset:${receiptId}:${payloadSha}`);

    const receipt: PaymentRailReceipt = {
      schema: 'cryptic.coinbase-btc-rail.v1',
      receipt_id: receiptId,
      observation_id: observationId,
      created_at: createdAt,
      rail_mode: railMode,
      destination_address: validation.address,
      address_format: validation.format,
      network: validation.network,
      amount_btc: amountBtcStr,
      amount_sats: amountSats,
      amount_usd: amountUsdNum,
      spot_rate_usd: spotUsd,
      label: rawLabel,
      memo: rawMemo,
      bip21_uri: bip21Uri,
      coinbase_wallet_uri: coinbaseWalletUri,
      qr_data_url: qrDataUrl,
      commerce_charge_code: commerceChargeCode,
      commerce_hosted_url: commerceHostedUrl,
      status: 'awaiting_payment',
      payload_sha256: payloadSha,
    };

    paymentReceipts.unshift(receipt);
    if (paymentReceipts.length > 100) paymentReceipts.pop();

    res.status(201).json(receipt);
  });

  // 6. List Recorded Payment Rail Receipts
  app.get('/api/coinbase/receipts', (_req: Request, res: Response) => {
    res.json({
      schema: 'cryptic.coinbase-btc-rail.v1',
      count: paymentReceipts.length,
      receipts: paymentReceipts,
    });
  });

  // 6b. Unified Coinbase Mint Proof Settlement (Server-Verified SHA-256 Inversion + BTC Rail)
  app.post('/api/coinbase/mint-proof', async (req: Request, res: Response) => {
    if (hasSensitiveField(req.body)) {
      res.status(400).json({ error: 'Sensitive fields (private keys, seeds, mnemonics, or secrets) are strictly rejected.' });
      return;
    }

    const payload = typeof req.body?.payload === 'string' ? req.body.payload : '';
    const encodingMode = req.body?.encodingMode === 'hex32' ? 'hex32' : 'utf8';
    const expectedDigest = typeof req.body?.expectedDigest === 'string' ? req.body.expectedDigest.trim() : '';
    const terminalScheduleW48_63 = Array.isArray(req.body?.terminalScheduleW48_63)
      ? req.body.terminalScheduleW48_63
      : [];
    const merkleRoot = typeof req.body?.merkleRoot === 'string' ? req.body.merkleRoot.trim().toLowerCase() : '';
    const node13AnchorId = typeof req.body?.node13AnchorId === 'string'
      ? req.body.node13AnchorId.replace(/[\r\n\t]/g, '').trim().slice(0, 64)
      : 'master_merkle_seed';
    const node13AnchorHash = typeof req.body?.node13AnchorHash === 'string'
      ? req.body.node13AnchorHash.trim().toLowerCase()
      : '';
    const rawAddress = typeof req.body?.address === 'string' ? req.body.address.trim() : '';
    const amountMode = req.body?.amountMode === 'USD' ? 'USD' : 'BTC';
    const rawAmount = Number(req.body?.amount);
    const rawLabel = typeof req.body?.label === 'string'
      ? req.body.label.replace(/[\r\n\t]/g, ' ').trim().slice(0, 80)
      : 'CRYPTIC Coinbase Mint Proof';

    if (!payload || payload.length > 2048) {
      res.status(400).json({ error: 'Payload is required and must be <= 2048 characters.' });
      return;
    }
    if (!/^[0-9a-f]{64}$/.test(merkleRoot)) {
      res.status(400).json({ error: 'Valid 64-hex MemoryFabric 32-leaf Merkle root is required.' });
      return;
    }
    if (!/^[0-9a-f]{64}$/.test(node13AnchorHash)) {
      res.status(400).json({ error: 'Valid 64-hex Node 13 enclave anchor hash is required.' });
      return;
    }

    // Independent server-side SHA-256 64-round & schedule inversion verification (fail-closed)
    const verification = verifyMintSha256InversionProof({
      payload,
      encodingMode,
      terminalScheduleW48_63,
      expectedDigest,
    });

    if (!verification.verified) {
      res.status(400).json({
        error: verification.reason || 'Server-side SHA-256 inversion proof verification failed.',
        verification,
      });
      return;
    }

    const validation = validateBitcoinAddress(rawAddress);
    if (!validation.valid) {
      res.status(400).json({ error: validation.reason || 'Valid public Bitcoin receiving address is required.' });
      return;
    }
    if (!Number.isFinite(rawAmount) || rawAmount <= 0 || rawAmount > 10_000_000) {
      res.status(400).json({ error: 'Amount must be a finite positive number.' });
      return;
    }

    let spotUsd: number | null = null;
    try {
      const spot = await fetchCoinbaseSpot();
      spotUsd = spot.spotUsd;
    } catch {
      spotUsd = null;
    }

    let amountBtcNum: number;
    let amountUsdNum: number | null;
    if (amountMode === 'USD') {
      if (spotUsd === null) {
        res.status(502).json({ error: 'Live Coinbase BTC-USD spot rate is unavailable; switch amount mode to BTC.' });
        return;
      }
      amountUsdNum = Number(rawAmount.toFixed(2));
      amountBtcNum = rawAmount / spotUsd;
    } else {
      amountBtcNum = rawAmount;
      amountUsdNum = spotUsd !== null ? Number((amountBtcNum * spotUsd).toFixed(2)) : null;
    }

    const amountSats = Math.round(amountBtcNum * 1e8);
    if (amountSats < 546) {
      res.status(400).json({ error: 'Amount is below the Bitcoin dust limit (546 satoshis).' });
      return;
    }
    const amountBtcStr = (amountSats / 1e8).toFixed(8).replace(/\.?0+$/, '');
    const memo = `INV:${verification.proofFingerprint.slice(0, 14)}|MKL:${merkleRoot.slice(0, 14)}`;

    const bip21Params = new URLSearchParams();
    bip21Params.set('amount', amountBtcStr);
    if (rawLabel) bip21Params.set('label', rawLabel);
    bip21Params.set('message', memo);
    const bip21Uri = `bitcoin:${validation.address}?${bip21Params.toString()}`;
    const coinbaseWalletUri = `https://go.cb-w.com/pay?address=${encodeURIComponent(validation.address)}&asset=BTC&amount=${encodeURIComponent(amountBtcStr)}`;

    let qrDataUrl: string;
    try {
      qrDataUrl = await QRCode.toDataURL(bip21Uri, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 220,
        color: { dark: '#0f172a', light: '#ffffff' },
      });
    } catch {
      res.status(500).json({ error: 'Failed to generate Mint Proof QR code' });
      return;
    }

    let commerceChargeCode: string | null = null;
    let commerceHostedUrl: string | null = null;
    let railMode: PaymentRailReceipt['rail_mode'] = 'bip21_coinbase_wallet_direct';

    const commerceApiKey = process.env.COINBASE_COMMERCE_API_KEY?.trim();
    if (commerceApiKey && amountUsdNum !== null) {
      try {
        const ccRes = await fetch('https://api.commerce.coinbase.com/charges', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'X-CC-Api-Key': commerceApiKey,
            'X-CC-Version': '2018-03-22',
          },
          body: JSON.stringify({
            name: rawLabel,
            description: `CRYPTIC SHA-256 Inversion Proof Mint (${verification.proofFingerprint.slice(0, 16)})`,
            pricing_type: 'fixed_price',
            local_price: {
              amount: amountUsdNum.toFixed(2),
              currency: 'USD',
            },
            metadata: {
              destination_btc_address: validation.address,
              amount_sats: String(amountSats),
              proof_fingerprint: verification.proofFingerprint,
              merkle_root: merkleRoot,
              origin: 'cryptic_coinbase_mint_masterwork',
            },
          }),
        });
        if (ccRes.ok) {
          const ccJson = (await ccRes.json()) as { data?: { code?: string; hosted_url?: string } };
          if (ccJson.data?.hosted_url && ccJson.data.hosted_url.startsWith('https://')) {
            commerceChargeCode = ccJson.data.code ?? null;
            commerceHostedUrl = ccJson.data.hosted_url;
            railMode = 'coinbase_commerce_hosted';
          }
        }
      } catch {
        // Remain on direct BIP-21 Coinbase Wallet rail
      }
    }

    const createdAt = new Date().toISOString();
    const railCanonical = JSON.stringify({
      destination_address: validation.address,
      amount_btc: amountBtcStr,
      amount_sats: amountSats,
      label: rawLabel,
      memo,
      bip21_uri: bip21Uri,
      created_at: createdAt,
    });
    const railSha = sha256Hex(railCanonical);
    const receiptId = `CB-MINT-${railSha.slice(0, 10).toUpperCase()}`;
    const observationId = sha256Hex(`cryptic.universal-mining.v1:digital_asset:${receiptId}:${railSha}`);

    const railReceipt: PaymentRailReceipt = {
      schema: 'cryptic.coinbase-btc-rail.v1',
      receipt_id: receiptId,
      observation_id: observationId,
      created_at: createdAt,
      rail_mode: railMode,
      destination_address: validation.address,
      address_format: validation.format,
      network: validation.network,
      amount_btc: amountBtcStr,
      amount_sats: amountSats,
      amount_usd: amountUsdNum,
      spot_rate_usd: spotUsd,
      label: rawLabel,
      memo,
      bip21_uri: bip21Uri,
      coinbase_wallet_uri: coinbaseWalletUri,
      qr_data_url: qrDataUrl,
      commerce_charge_code: commerceChargeCode,
      commerce_hosted_url: commerceHostedUrl,
      status: 'awaiting_payment',
      payload_sha256: railSha,
    };

    const certBody = {
      schema: 'cryptic.coinbase-mint-proof.v1' as const,
      certificate_id: `MINT-PROOF-${verification.proofFingerprint.slice(0, 12).toUpperCase()}`,
      created_at: createdAt,
      label: rawLabel,
      node13_anchor_id: node13AnchorId,
      node13_anchor_hash: node13AnchorHash,
      memoryfabric_merkle_root: merkleRoot,
      sha256_inversion_proof: {
        schema: 'AE.MINERVA.UNBOUND.INVERSE/1' as const,
        server_verified: true,
        digest_sha256: verification.serverDigestHex,
        recovered_iv_hex: verification.recoveredIvHex,
        right_inverse_verified: verification.rightInverseVerified,
        left_inverse_verified: verification.leftInverseVerified,
        schedule_boundary_verified: verification.scheduleBoundaryVerified,
        bit_error_count: verification.bitErrorCount,
        proof_fingerprint: verification.proofFingerprint,
        terminal_schedule_w48_63: terminalScheduleW48_63.map((w: string) => w.toLowerCase()),
      },
      coinbase_btc_rail: railReceipt,
    };
    const certificateSha256 = sha256Hex(JSON.stringify(certBody));
    const certificate: CoinbaseMintCertificate = {
      ...certBody,
      certificate_sha256: certificateSha256,
    };

    paymentReceipts.unshift(railReceipt);
    if (paymentReceipts.length > 100) paymentReceipts.pop();

    mintCertificates.unshift(certificate);
    if (mintCertificates.length > 100) mintCertificates.pop();

    res.status(201).json(certificate);
  });

  // 6c. List Recorded Coinbase Mint Proof Certificates
  app.get('/api/coinbase/mint-certificates', (_req: Request, res: Response) => {
    res.json({
      schema: 'cryptic.coinbase-mint-proof.v1',
      count: mintCertificates.length,
      certificates: mintCertificates,
    });
  });

  // 7. Coinbase Commerce Webhook Receiver (HMAC-SHA256 verified, fail-closed)
  app.post('/api/coinbase/webhook', (req: Request, res: Response) => {
    const secret = process.env.COINBASE_WEBHOOK_SECRET?.trim();
    if (!secret) {
      res.status(503).json({ error: 'Webhook verification secret is not configured on the server.' });
      return;
    }
    const sigHeader = req.header('X-CC-Webhook-Signature') || '';
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    if (!sigHeader || !rawBody) {
      res.status(400).json({ error: 'Missing webhook signature or payload.' });
      return;
    }

    const expectedSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
    const sigBuf = Buffer.from(sigHeader, 'utf8');
    const expBuf = Buffer.from(expectedSig, 'utf8');
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      res.status(401).json({ error: 'Invalid webhook signature.' });
      return;
    }

    const eventType = req.body?.event?.type;
    const chargeCode = req.body?.event?.data?.code;
    if (eventType === 'charge:confirmed' && typeof chargeCode === 'string') {
      const target = paymentReceipts.find((r) => r.commerce_charge_code === chargeCode);
      if (target) target.status = 'webhook_confirmed';
    }
    res.json({ received: true, verified: true });
  });

  // Serve Vite dev middleware in development, or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`CRYPTIC Sovereign Core & Coinbase BTC Rail listening on http://${HOST}:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start CRYPTIC server:', err);
  process.exit(1);
});
