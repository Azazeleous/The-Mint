import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bitcoin,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Languages,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  runFull64RoundInversionProof,
  u32Hex,
  type Sha256InversionProofResult,
} from '../engines/sha256Inverse';
import {
  HEAVY_BINDING_AUTHORITY_KEY,
  NODE_13_ANCHORS,
  PROOF_TRANSLATIONS,
  buildMemoryFabric32LeafTree,
  runSentinelClaimAudit,
  type ProofLang,
} from '../engines/mintMasterwork';
import type { PaymentRailReceipt } from './CoinbaseBtcRailPanel';

export interface CoinbaseMintCertificate {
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

interface SpotData {
  spot_usd: number;
  buy_usd: number;
  sell_usd: number;
  fetched_at: string;
}

interface AddressCheck {
  valid: boolean;
  format: string;
  network: string;
  reason?: string;
}

interface Props {
  onCertificateIssued?: (cert: CoinbaseMintCertificate) => void;
}

const REG_NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

// 4D Tesseract (16 vertices, 32 edges)
const TESSERACT_VERTICES: [number, number, number, number][] = [];
for (let i = 0; i < 16; i++) {
  TESSERACT_VERTICES.push([
    i & 1 ? 1 : -1,
    i & 2 ? 1 : -1,
    i & 4 ? 1 : -1,
    i & 8 ? 1 : -1,
  ]);
}
const TESSERACT_EDGES: [number, number][] = [];
for (let i = 0; i < 16; i++) {
  for (let j = i + 1; j < 16; j++) {
    const diff = i ^ j;
    if (diff !== 0 && (diff & (diff - 1)) === 0) {
      TESSERACT_EDGES.push([i, j]);
    }
  }
}

export default function CoinbaseMintMasterworkPanel({ onCertificateIssued }: Props) {
  // Payload & SHA-256 Inversion Proof state
  const [selectedAnchorId, setSelectedAnchorId] = useState<string>(NODE_13_ANCHORS[0].id);
  const [payloadText, setPayloadText] = useState<string>(NODE_13_ANCHORS[0].hash);
  const [preferHex32, setPreferHex32] = useState<boolean>(true);
  const [inspectedRound, setInspectedRound] = useState<number>(63);
  const [tamperEnabled, setTamperEnabled] = useState<boolean>(false);
  const [lang, setLang] = useState<ProofLang>('EN');

  // 4D Tesseract & Quantum Rose Canvas controls
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [autoSpin, setAutoSpin] = useState<boolean>(true);
  const dragRef = useRef<{ active: boolean; x: number; y: number; ax: number; ay: number }>({
    active: false,
    x: 0,
    y: 0,
    ax: 0.45,
    ay: 0.35,
  });

  // Optional muted-by-default Web Audio 432/528 Hz equilibrium resonance
  const [audioEnabled, setAudioEnabled] = useState<boolean>(false);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioGainRef = useRef<GainNode | null>(null);

  // Coinbase Mint Settlement state
  const [spot, setSpot] = useState<SpotData | null>(null);
  const [spotLoading, setSpotLoading] = useState<boolean>(false);
  const [btcAddress, setBtcAddress] = useState<string>('bc1qw508d6qejxtdg4y5r3zarvary0c5xw7kv8f3t4');
  const [addressCheck, setAddressCheck] = useState<AddressCheck | null>(null);
  const [amountMode, setAmountMode] = useState<'BTC' | 'USD'>('USD');
  const [amountInput, setAmountInput] = useState<string>('25.00');
  const [mintLabel, setMintLabel] = useState<string>('CRYPTIC Mint Proof Settlement');
  const [issuing, setIssuing] = useState<boolean>(false);
  const [mintError, setMintError] = useState<string | null>(null);
  const [activeCert, setActiveCert] = useState<CoinbaseMintCertificate | null>(null);
  const [certificates, setCertificates] = useState<CoinbaseMintCertificate[]>([]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const selectedAnchor = useMemo(
    () => NODE_13_ANCHORS.find((a) => a.id === selectedAnchorId) ?? NODE_13_ANCHORS[0],
    [selectedAnchorId]
  );

  // Compute exact 64-round SHA-256 forward + schedule reversal + backward inversion proof
  const proof: Sha256InversionProofResult = useMemo(() => {
    return runFull64RoundInversionProof(payloadText || 'CRYPTIC', {
      tamperRound: tamperEnabled ? inspectedRound : null,
      preferHex32,
    });
  }, [payloadText, tamperEnabled, inspectedRound, preferHex32]);

  // Build 32-leaf 5-tier double-SHA-256 MemoryFabric Merkle tree & 3x6-face parity cubes
  const fabricTree = useMemo(() => {
    return buildMemoryFabric32LeafTree(
      proof.receipt.proof_fingerprint,
      selectedAnchor.hash,
      mintLabel
    );
  }, [proof.receipt.proof_fingerprint, selectedAnchor.hash, mintLabel]);

  // Run Sentinel Evidence-Before-Claims audit
  const sentinelAudit = useMemo(() => {
    return runSentinelClaimAudit({
      inversionVerified: proof.receipt.verified,
      scheduleBoundaryVerified: proof.receipt.schedule_boundary_verified,
      merkleRoot: fabricTree.merkleRoot,
      addressValid: Boolean(addressCheck?.valid),
      customLabelText: mintLabel,
    });
  }, [proof.receipt.verified, proof.receipt.schedule_boundary_verified, fabricTree.merkleRoot, addressCheck, mintLabel]);

  const currentRoundData = proof.rounds[inspectedRound] ?? proof.rounds[63];
  const langSpec = PROOF_TRANSLATIONS[lang];

  // Fetch live Coinbase spot price, rail default address, and existing Mint Certificates
  const fetchSpotAndStatus = async () => {
    setSpotLoading(true);
    try {
      const [spotRes, statusRes, certRes] = await Promise.all([
        fetch('/api/coinbase/spot'),
        fetch('/api/coinbase/rail-status'),
        fetch('/api/coinbase/mint-certificates'),
      ]);
      if (spotRes.ok) {
        const s = (await spotRes.json()) as SpotData;
        setSpot(s);
      }
      if (statusRes.ok) {
        const st = (await statusRes.json()) as { default_btc_address?: string | null };
        if (st.default_btc_address) {
          setBtcAddress(st.default_btc_address);
        }
      }
      if (certRes.ok) {
        const c = (await certRes.json()) as { certificates?: CoinbaseMintCertificate[] };
        if (Array.isArray(c.certificates)) {
          setCertificates(c.certificates);
          if (c.certificates.length > 0 && !activeCert) {
            setActiveCert(c.certificates[0]);
          }
        }
      }
    } catch {
      // Keep UI operational even if external spot feed is temporarily offline
    } finally {
      setSpotLoading(false);
    }
  };

  useEffect(() => {
    void fetchSpotAndStatus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Validate Bitcoin address against server Bech32/Bech32m/Base58Check verifier
  useEffect(() => {
    const trimmed = btcAddress.trim();
    if (!trimmed) {
      setAddressCheck(null);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await fetch('/api/coinbase/validate-address', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ address: trimmed }),
        });
        if (res.ok) {
          const data = (await res.json()) as AddressCheck;
          setAddressCheck(data);
        }
      } catch {
        setAddressCheck(null);
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [btcAddress]);

  // Cleanly manage optional 432/528 Hz equilibrium Web Audio resonator
  useEffect(() => {
    if (!audioEnabled) {
      if (audioCtxRef.current) {
        void audioCtxRef.current.close();
        audioCtxRef.current = null;
        audioGainRef.current = null;
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 0.028;
      masterGain.connect(ctx.destination);

      const osc432 = ctx.createOscillator();
      osc432.type = 'sine';
      osc432.frequency.value = proof.receipt.verified ? 432 : 396;

      const osc528 = ctx.createOscillator();
      osc528.type = 'triangle';
      osc528.frequency.value = proof.receipt.verified ? 528 : 444;

      const subGain = ctx.createGain();
      subGain.gain.value = 0.35;

      osc432.connect(masterGain);
      osc528.connect(subGain);
      subGain.connect(masterGain);

      osc432.start();
      osc528.start();

      audioCtxRef.current = ctx;
      audioGainRef.current = masterGain;

      return () => {
        try {
          osc432.stop();
          osc528.stop();
          void ctx.close();
        } catch {
          // ignore cleanup error
        }
        audioCtxRef.current = null;
        audioGainRef.current = null;
      };
    } catch {
      setAudioEnabled(false);
    }
  }, [audioEnabled, proof.receipt.verified]);

  // 4D Tesseract + 64-Round Bijection Ring + Quantum Rose Harmonic Phase Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId = 0;
    let t = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(280, Math.floor(rect.width));
      const h = Math.max(260, Math.floor(rect.height));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Deep slate backdrop
      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, w, h);

      const cx = w / 2;
      const cy = h / 2;
      const baseR = Math.min(w, h) * 0.36;

      if (autoSpin && !dragRef.current.active) {
        t += 0.011;
      }

      const verified = proof.receipt.verified;
      const primaryColor = verified ? '#22d3ee' : '#f43f5e';
      const secondaryColor = verified ? '#f59e0b' : '#fb7185';
      const emeraldColor = verified ? '#34d399' : '#f43f5e';

      // 1. Quantum Rose harmonic phase contour (Ψ(r,θ,t) eigenstate halo)
      const petals = 6;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const theta = (i / 180) * Math.PI * 2;
        const harmonic =
          Math.cos(petals * theta - t * 1.4) * 10 +
          Math.sin(3 * theta + t * 0.8) * (verified ? 4 : 11);
        const r = baseR * 1.12 + harmonic;
        const px = cx + Math.cos(theta) * r;
        const py = cy + Math.sin(theta) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.strokeStyle = verified ? 'rgba(34, 211, 238, 0.22)' : 'rgba(244, 63, 94, 0.35)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      ctx.restore();

      // 2. 64-Round Bijective Radial Dial (Rounds 0..63)
      const dialR = baseR * 1.02;
      for (let rIdx = 0; rIdx < 64; rIdx++) {
        const angle = (rIdx / 64) * Math.PI * 2 - Math.PI / 2;
        const isCurrent = rIdx === inspectedRound;
        const isScheduleBoundary = rIdx >= 48;
        const hasErr = (proof.rounds[rIdx]?.bitErrors ?? 0) > 0;

        const inner = dialR - (isCurrent ? 9 : isScheduleBoundary ? 5 : 3);
        const outer = dialR + (isCurrent ? 7 : 3);
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, cy + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, cy + Math.sin(angle) * outer);
        ctx.strokeStyle = hasErr
          ? '#f43f5e'
          : isCurrent
          ? '#ffffff'
          : isScheduleBoundary
          ? secondaryColor
          : 'rgba(148, 163, 184, 0.38)';
        ctx.lineWidth = isCurrent ? 2.4 : isScheduleBoundary ? 1.5 : 1;
        ctx.stroke();
      }

      // 3. 4D Tesseract (16 vertices, 32 edges) with XW + YZ + XY rotations
      const aXW = t * 0.9 + (inspectedRound / 64) * 0.6;
      const aYZ = dragRef.current.ay + t * 0.35;
      const aXZ = dragRef.current.ax + t * 0.45;

      const cosXW = Math.cos(aXW), sinXW = Math.sin(aXW);
      const cosYZ = Math.cos(aYZ), sinYZ = Math.sin(aYZ);
      const cosXZ = Math.cos(aXZ), sinXZ = Math.sin(aXZ);

      const projected: Array<{ x: number; y: number; depth: number; wCoord: number }> =
        TESSERACT_VERTICES.map(([vx, vy, vz, vw]) => {
          // 4D rotation in XW plane
          const x1 = vx * cosXW - vw * sinXW;
          const w1 = vx * sinXW + vw * cosXW;
          // 4D rotation in YZ plane
          const y1 = vy * cosYZ - vz * sinYZ;
          const z1 = vy * sinYZ + vz * cosYZ;
          // 3D rotation in XZ plane
          const x2 = x1 * cosXZ - z1 * sinXZ;
          const z2 = x1 * sinXZ + z1 * cosXZ;

          // Stereographic projection 4D -> 3D -> 2D
          const p4 = 1 / (2.8 - w1);
          const x3 = x2 * p4;
          const y3 = y1 * p4;
          const z3 = z2 * p4;

          const p3 = (baseR * 1.45) / (2.1 - z3);
          return {
            x: cx + x3 * p3,
            y: cy + y3 * p3,
            depth: z3,
            wCoord: w1,
          };
        });

      // Draw 32 Tesseract edges
      for (const [i, j] of TESSERACT_EDGES) {
        const a = projected[i];
        const b = projected[j];
        const avgW = (a.wCoord + b.wCoord) * 0.5;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.strokeStyle =
          avgW > 0
            ? verified
              ? 'rgba(34, 211, 238, 0.72)'
              : 'rgba(244, 63, 94, 0.75)'
            : verified
            ? 'rgba(245, 158, 11, 0.42)'
            : 'rgba(251, 113, 133, 0.35)';
        ctx.lineWidth = avgW > 0 ? 1.45 : 0.95;
        ctx.stroke();
      }

      // Draw 16 Tesseract vertices (matching 16 MemoryFabric events / 16 schedule words)
      for (let idx = 0; idx < projected.length; idx++) {
        const p = projected[idx];
        const isHighlighted = idx === inspectedRound % 16;
        ctx.beginPath();
        ctx.arc(p.x, p.y, isHighlighted ? 4.2 : 2.4, 0, Math.PI * 2);
        ctx.fillStyle = isHighlighted ? '#ffffff' : p.wCoord > 0 ? primaryColor : secondaryColor;
        ctx.fill();
      }

      // Subtle corner coordinate readout inside canvas
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.75)';
      ctx.fillText(`4D TESSERACT · 16V / 32E · R-${String(inspectedRound).padStart(2, '0')}`, 14, 22);
      ctx.fillStyle = emeraldColor;
      ctx.fillText(
        verified ? 'BIJECTION LOCKED · 0 BIT ERROR' : `TAMPER FAULT · ${proof.receipt.bit_error_count} BIT ERRORS`,
        14,
        h - 14
      );

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [autoSpin, inspectedRound, proof]);

  const handleSelectAnchor = (anchorId: string) => {
    setSelectedAnchorId(anchorId);
    const found = NODE_13_ANCHORS.find((a) => a.id === anchorId);
    if (found) {
      setPayloadText(found.hash);
      setPreferHex32(found.preferHex32);
      setTamperEnabled(false);
      setMintError(null);
    }
  };

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // clipboard unavailable
    }
  };

  const handleIssueMintProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setMintError(null);
    setIssuing(true);

    try {
      // If user enabled tamper simulation, transmit a 1-bit-perturbed terminal schedule word
      // so the server proves real independent fail-closed cryptographic rejection (HTTP 400).
      const submittedSchedule = [...proof.terminalScheduleW48_63];
      if (tamperEnabled && submittedSchedule.length === 16) {
        const tamperedWord = (parseInt(submittedSchedule[0], 16) ^ 1) >>> 0;
        submittedSchedule[0] = u32Hex(tamperedWord);
      }

      const res = await fetch('/api/coinbase/mint-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payload: payloadText,
          encodingMode: proof.encodingMode,
          expectedDigest: proof.digestHex,
          terminalScheduleW48_63: submittedSchedule,
          merkleRoot: fabricTree.merkleRoot,
          node13AnchorId: selectedAnchor.id,
          node13AnchorHash: selectedAnchor.hash,
          address: btcAddress.trim(),
          amountMode,
          amount: Number(amountInput),
          label: mintLabel.trim() || 'CRYPTIC Mint Proof Settlement',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setMintError(data?.error || `Server rejected mint proof (HTTP ${res.status})`);
        return;
      }

      const cert = data as CoinbaseMintCertificate;
      setActiveCert(cert);
      setCertificates((prev) => [cert, ...prev.filter((c) => c.certificate_id !== cert.certificate_id)].slice(0, 25));
      onCertificateIssued?.(cert);
    } catch (err) {
      setMintError(err instanceof Error ? err.message : 'Unable to reach Mint Proof settlement endpoint.');
    } finally {
      setIssuing(false);
    }
  };

  const handleDownloadCertificate = (cert: CoinbaseMintCertificate) => {
    const blob = new Blob([JSON.stringify(cert, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${cert.certificate_id}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const estimatedConverted = useMemo(() => {
    const num = Number(amountInput);
    if (!spot || !Number.isFinite(num) || num <= 0) return null;
    if (amountMode === 'USD') {
      const btc = num / spot.spot_usd;
      return `${btc.toFixed(8)} BTC (${Math.round(btc * 1e8).toLocaleString()} sats)`;
    }
    return `$${(num * spot.spot_usd).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD`;
  }, [amountInput, amountMode, spot]);

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-2xl font-semibold text-white tracking-tight">
            CRYPTIC Coinbase Mint MasterWork
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            Unites 64-round bijective SHA-256 inversion verification, 32-leaf MemoryFabric Merkle commitment, Node 13 enclave provenance, and the non-custodial Coinbase BTC settlement rail.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
          <div className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300">
            BTC-USD{' '}
            <span className="text-amber-400 font-semibold">
              {spot ? `$${spot.spot_usd.toLocaleString(undefined, { maximumFractionDigits: 2 })}` : '—'}
            </span>
          </div>
          <button
            type="button"
            onClick={fetchSpotAndStatus}
            disabled={spotLoading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${spotLoading ? 'animate-spin' : ''}`} />
            <span>Refresh Spot</span>
          </button>
          <button
            type="button"
            onClick={() => setAudioEnabled((a) => !a)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-colors ${
              audioEnabled
                ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
            }`}
            title="Optional 432/528 Hz equilibrium harmonic monitor"
          >
            {audioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{audioEnabled ? '432/528 Hz On' : 'Audio Muted'}</span>
          </button>
        </div>
      </div>

      {/* Primary KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">SHA-256 Inversion Proof</div>
          <div
            className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
              proof.receipt.verified ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {proof.receipt.verified ? 'VERIFIED (64/64)' : 'FAIL-CLOSED FAULT'}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            IV Bit Errors: {proof.receipt.bit_error_count} · F(F⁻¹(Y))=Y
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">MemoryFabric 2X Merkle</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-cyan-400 mt-1">
            32 Leaves · 5 Tiers
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono truncate">
            Root: {fabricTree.merkleRoot.slice(0, 18)}…
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Sentinel Claim Audit</div>
          <div
            className={`text-xl font-semibold font-mono tabular-nums mt-1 ${
              sentinelAudit.passed ? 'text-emerald-400' : 'text-amber-400'
            }`}
          >
            {sentinelAudit.verifiedCount}/{sentinelAudit.totalCount} Evidence
          </div>
          <div className="text-xs text-slate-400 mt-1">
            {sentinelAudit.flaggedWatchlistTerms.length === 0
              ? 'Zero unverified buzzwords'
              : `Watchlist flagged: ${sentinelAudit.flaggedWatchlistTerms.join(', ')}`}
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Server Mint Certificates</div>
          <div className="text-xl font-semibold font-mono tabular-nums text-amber-400 mt-1">
            {certificates.length} Issued
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Non-custodial BIP-21 & Coinbase Wallet
          </div>
        </div>
      </div>

      {/* Section 1: 4D Tesseract / Quantum Rose Phase Canvas + SHA-256 Inversion Workbench */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Interactive 4D Tesseract & Harmonic Phase Canvas */}
        <div className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">4D Tesseract & Phase Ring</h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Drag to orbit hypercube · Outer dial tracks Rounds 0–63 and boundary W[48..63]
              </p>
            </div>
            <button
              type="button"
              onClick={() => setAutoSpin((s) => !s)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-300 hover:text-white transition-colors"
            >
              {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{autoSpin ? 'Pause' : 'Orbit'}</span>
            </button>
          </div>

          <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-slate-950 h-72 sm:h-80">
            <canvas
              ref={canvasRef}
              className="w-full h-full cursor-grab active:cursor-grabbing block"
              onPointerDown={(e) => {
                dragRef.current.active = true;
                dragRef.current.x = e.clientX;
                dragRef.current.y = e.clientY;
              }}
              onPointerMove={(e) => {
                if (!dragRef.current.active) return;
                const dx = e.clientX - dragRef.current.x;
                const dy = e.clientY - dragRef.current.y;
                dragRef.current.x = e.clientX;
                dragRef.current.y = e.clientY;
                dragRef.current.ax += dx * 0.01;
                dragRef.current.ay += dy * 0.01;
              }}
              onPointerUp={() => {
                dragRef.current.active = false;
              }}
              onPointerLeave={() => {
                dragRef.current.active = false;
              }}
            />
          </div>

          {/* 3x Duplicate 6-Face Unit-Parity Cubes */}
          <div className="grid grid-cols-3 gap-2.5 text-xs">
            {fabricTree.parityCubes.map((cube) => (
              <div key={cube.cubeId} className="bg-slate-950 border border-slate-800 rounded-lg p-2.5">
                <div className="text-slate-300 font-medium truncate">{cube.label}</div>
                <div className="font-mono text-emerald-400 mt-1 tabular-nums">
                  Faces: 6×1 (Σ={cube.paritySum})
                </div>
                <div className="font-mono text-slate-500 text-[11px] truncate mt-0.5">
                  {cube.cubeDigest.slice(0, 12)}…
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: SHA-256 Inversion Proof Controls & Receipt */}
        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                SHA-256 Inversion Proof Engine
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                AE.MINERVA.UNBOUND.INVERSE/1 · NIST FIPS 180-4 Bijection
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <Languages className="w-3.5 h-3.5 text-slate-500 mr-1" />
              {(['EN', 'ES', 'JA', 'DE', 'ZH'] as ProofLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`px-2 py-1 rounded text-xs font-mono transition-colors ${
                    lang === code
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {/* Anchor Preset & Payload Input */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Enclave Anchor / Reference Vector Preset
              </label>
              <select
                value={selectedAnchorId}
                onChange={(e) => handleSelectAnchor(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-cyan-500"
              >
                {NODE_13_ANCHORS.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label} — {a.sourceDoc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1.5">
                Input Encoding Mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPreferHex32(true)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    preferHex32
                      ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  Raw 32-Byte Hex
                </button>
                <button
                  type="button"
                  onClick={() => setPreferHex32(false)}
                  className={`py-2 px-3 rounded-lg text-xs font-medium border transition-colors ${
                    !preferHex32
                      ? 'bg-cyan-500/10 border-cyan-500/30 text-cyan-300'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                  }`}
                >
                  UTF-8 String
                </button>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-slate-400">
                Proof Pre-Image Payload ({proof.byteLength} bytes · {proof.blockCount} block{proof.blockCount > 1 ? 's' : ''})
              </label>
              <button
                type="button"
                onClick={() => setTamperEnabled((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium transition-colors border ${
                  tamperEnabled
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-rose-500/40 hover:text-rose-300'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>{tamperEnabled ? 'Clear 1-Bit Tamper' : 'Simulate 1-Bit Schedule Tamper'}</span>
              </button>
            </div>
            <input
              type="text"
              value={payloadText}
              onChange={(e) => setPayloadText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 font-mono text-xs text-white focus:outline-none focus:border-cyan-500"
              placeholder="Enter 64-hex hash or custom mint artifact payload..."
            />
          </div>

          {/* Cryptographic Output Digest + IV Recovery Table */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2 font-mono text-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <span className="text-slate-400">NIST SHA-256 Digest</span>
              <span className="text-cyan-300 break-all">{proof.digestHex}</span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-t border-slate-800/80 pt-2">
              <span className="text-slate-400">Recovered SHA256_IV (R63→R0)</span>
              <span className={proof.receipt.iv_recovery_verified ? 'text-emerald-400 break-all' : 'text-rose-400 break-all'}>
                {proof.receipt.recovered_iv_hex}
              </span>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 border-t border-slate-800/80 pt-2">
              <span className="text-slate-400">Expected NIST SHA256_IV</span>
              <span className="text-slate-300 break-all">{proof.receipt.expected_iv_hex}</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-800/80 pt-2 text-[11px]">
              <span className={proof.receipt.schedule_boundary_verified ? 'text-emerald-400' : 'text-rose-400'}>
                W[48..63]→W[0..63]: {proof.receipt.schedule_boundary_verified ? 'EXACT' : 'MISMATCH'}
              </span>
              <span className={proof.receipt.left_inverse_verified ? 'text-emerald-400' : 'text-rose-400'}>
                F⁻¹(F(x))=x: {proof.receipt.left_inverse_verified ? 'PASS' : 'FAIL'}
              </span>
              <span className={proof.receipt.right_inverse_verified ? 'text-emerald-400' : 'text-rose-400'}>
                F(F⁻¹(Y))=Y: {proof.receipt.right_inverse_verified ? 'PASS' : 'FAIL'}
              </span>
              <span className="text-slate-400">
                Proof ID: {proof.receipt.proof_fingerprint.slice(0, 14)}…
              </span>
            </div>
          </div>

          {/* Multi-language Procedure & Explicit Mathematical Scope Boundary */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-1.5 text-xs">
            <div className="font-semibold text-slate-200">{langSpec.headline}</div>
            <div className="text-slate-400">{langSpec.step1}</div>
            <div className="text-slate-400">{langSpec.step2}</div>
            <div className="text-slate-400">{langSpec.step3}</div>
            <div className="text-amber-300/90 pt-1.5 border-t border-slate-800/80">
              {langSpec.boundaryNote}
            </div>
          </div>
        </div>
      </div>

      {/* Section 2: Interactive 64-Round Bijective Inspector */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-cyan-400" />
              <span>64-Round Bijective State & Schedule Inspector</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Inspect exact 32-bit forward entry registers vs backward inverted registers at any compression round t ∈ [0..63].
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setInspectedRound((r) => Math.max(0, r - 1))}
              className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
              aria-label="Previous round"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <input
              type="range"
              min={0}
              max={63}
              value={inspectedRound}
              onChange={(e) => setInspectedRound(Number(e.target.value))}
              className="w-40 sm:w-56 accent-cyan-400"
            />
            <button
              type="button"
              onClick={() => setInspectedRound((r) => Math.min(63, r + 1))}
              className="p-1.5 rounded-lg bg-slate-950 border border-slate-800 text-slate-300 hover:text-white"
              aria-label="Next round"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <span className="font-mono text-xs text-cyan-300 tabular-nums w-20 text-right">
              Round {String(inspectedRound).padStart(2, '0')} / 63
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* 8-Register Bijection Table */}
          <div className="lg:col-span-8 overflow-x-auto">
            <table className="w-full text-left border-collapse font-mono text-xs tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400">
                  <th className="py-2 pr-3 font-medium">Reg</th>
                  <th className="py-2 px-3 font-medium">Forward Entry (R{inspectedRound})</th>
                  <th className="py-2 px-3 font-medium">Inverse Recovered</th>
                  <th className="py-2 pl-3 font-medium text-right">XOR Delta</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {REG_NAMES.map((reg, idx) => {
                  const fwd = currentRoundData.forwardIn[idx] >>> 0;
                  const inv = currentRoundData.inverseOut[idx] >>> 0;
                  const xor = (fwd ^ inv) >>> 0;
                  return (
                    <tr key={reg}>
                      <td className="py-1.5 pr-3 text-slate-300 font-semibold uppercase">{reg}</td>
                      <td className="py-1.5 px-3 text-slate-200">0x{u32Hex(fwd)}</td>
                      <td className={`py-1.5 px-3 ${xor === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        0x{u32Hex(inv)}
                      </td>
                      <td className={`py-1.5 pl-3 text-right ${xor === 0 ? 'text-slate-500' : 'text-rose-400 font-semibold'}`}>
                        0x{u32Hex(xor)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Round Constants & Schedule Boundary W[48..63] */}
          <div className="lg:col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-3 font-mono text-xs tabular-nums">
            <div className="text-slate-400 font-sans text-xs font-medium border-b border-slate-800 pb-2">
              Round {inspectedRound} Schedule & Constant
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">K[{inspectedRound}]</span>
              <span className="text-slate-200">0x{u32Hex(currentRoundData.kWord)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">W[{inspectedRound}] Forward</span>
              <span className="text-cyan-300">0x{u32Hex(currentRoundData.wForward)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">W[{inspectedRound}] Reversed</span>
              <span
                className={
                  currentRoundData.wForward === currentRoundData.wRecovered
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }
              >
                0x{u32Hex(currentRoundData.wRecovered)}
              </span>
            </div>
            <div className="pt-2 border-t border-slate-800">
              <div className="text-slate-400 font-sans text-[11px] mb-1.5">
                Terminal Boundary W[48..63] (transmitted for server verification)
              </div>
              <div className="grid grid-cols-4 gap-1 text-[10px] text-slate-300">
                {proof.terminalScheduleW48_63.map((word, idx) => (
                  <div key={idx} className="bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-center">
                    {word}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Section 3: Unified Coinbase BTC Mint Settlement & Live Certificate */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Mint Settlement Form */}
        <form
          onSubmit={handleIssueMintProof}
          className="xl:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4"
        >
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <Bitcoin className="w-4 h-4 text-amber-400" />
              <span>Coinbase BTC Mint Settlement Rail</span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Server independently re-verifies the 64-round SHA-256 inversion proof before issuing a BIP-21 & Coinbase Wallet Mint Certificate.
            </p>
          </div>

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">
              Public Bitcoin Receiving Address (Coinbase BTC Wallet / Self-Custody)
            </label>
            <input
              type="text"
              value={btcAddress}
              onChange={(e) => setBtcAddress(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 font-mono text-xs text-white focus:outline-none focus:border-amber-400"
              placeholder="bc1q... / bc1p... / 1... / 3..."
              required
            />
            {addressCheck && (
              <div
                className={`text-xs mt-1.5 font-mono ${
                  addressCheck.valid ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {addressCheck.valid
                  ? `Checksum verified · ${addressCheck.format} (${addressCheck.network})`
                  : addressCheck.reason || 'Invalid Bitcoin address checksum'}
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">Currency</label>
              <div className="grid grid-cols-2 gap-1">
                {(['USD', 'BTC'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setAmountMode(m);
                      setAmountInput(m === 'USD' ? '25.00' : '0.0005');
                    }}
                    className={`py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      amountMode === m
                        ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="col-span-2">
              <label className="block text-xs text-slate-400 mb-1.5">
                Settlement Amount ({amountMode})
              </label>
              <input
                type="number"
                step="any"
                min="0"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 font-mono text-xs text-white tabular-nums focus:outline-none focus:border-amber-400"
                required
              />
            </div>
          </div>

          {estimatedConverted && (
            <div className="text-xs font-mono text-slate-400 tabular-nums">
              Live Conversion: <span className="text-slate-200">{estimatedConverted}</span>
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1.5">Mint Certificate Label</label>
            <input
              type="text"
              value={mintLabel}
              onChange={(e) => setMintLabel(e.target.value)}
              maxLength={80}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1 font-mono text-[11px] text-slate-400">
            <div className="flex justify-between">
              <span>Bound Proof Fingerprint</span>
              <span className="text-cyan-300">{proof.receipt.proof_fingerprint.slice(0, 16)}…</span>
            </div>
            <div className="flex justify-between">
              <span>Bound 32-Leaf Merkle Root</span>
              <span className="text-slate-200">{fabricTree.merkleRoot.slice(0, 16)}…</span>
            </div>
            <div className="flex justify-between">
              <span>Node 13 Enclave Anchor</span>
              <span className="text-slate-200">{selectedAnchor.hash.slice(0, 16)}…</span>
            </div>
          </div>

          {mintError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {mintError}
            </div>
          )}

          <button
            type="submit"
            disabled={issuing}
            className={`w-full py-2.5 px-4 rounded-lg text-xs font-semibold transition-colors inline-flex items-center justify-center gap-2 ${
              tamperEnabled
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {issuing
                ? 'Verifying Proof on Server…'
                : tamperEnabled
                ? 'Test Server Fail-Closed Rejection'
                : 'Verify Proof & Issue Mint Certificate'}
            </span>
          </button>
        </form>

        {/* Right: Active Server-Verified Coinbase Mint Certificate */}
        <div className="xl:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Server-Verified Mint Proof Certificate
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                {activeCert ? activeCert.certificate_id : 'Awaiting server-verified mint issuance'}
              </p>
            </div>
            {activeCert && (
              <button
                type="button"
                onClick={() => handleDownloadCertificate(activeCert)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-800 text-xs text-slate-200 hover:text-white hover:border-slate-700 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export JSON</span>
              </button>
            )}
          </div>

          {!activeCert ? (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-8 text-center space-y-2">
              <Lock className="w-6 h-6 text-slate-500 mx-auto" />
              <div className="text-sm font-medium text-slate-200">No Mint Certificate Issued Yet</div>
              <p className="text-xs text-slate-400 max-w-md mx-auto">
                Submit the settlement form on the left to run independent server-side SHA-256 round & schedule inversion verification and generate a live BIP-21 QR payment certificate.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-4 flex flex-col items-center bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-2">
                <img
                  src={activeCert.coinbase_btc_rail.qr_data_url}
                  alt="Coinbase BTC Mint BIP-21 QR Code"
                  className="w-44 h-44 rounded-lg bg-white p-1.5"
                />
                <div className="text-xs font-mono text-amber-400 font-semibold tabular-nums">
                  {activeCert.coinbase_btc_rail.amount_btc} BTC
                </div>
                <div className="text-[11px] font-mono text-slate-400 tabular-nums">
                  {activeCert.coinbase_btc_rail.amount_sats.toLocaleString()} sats
                  {activeCert.coinbase_btc_rail.amount_usd !== null
                    ? ` · $${activeCert.coinbase_btc_rail.amount_usd.toFixed(2)}`
                    : ''}
                </div>
              </div>

              <div className="md:col-span-8 space-y-3 text-xs">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2 font-mono">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Server Inversion Check</span>
                    <span className="text-emerald-400 font-semibold">
                      VERIFIED · {activeCert.sha256_inversion_proof.bit_error_count} BIT ERR
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Rail Mode</span>
                    <span className="text-slate-200">{activeCert.coinbase_btc_rail.rail_mode}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Destination</span>
                    <span className="text-slate-200 truncate max-w-[230px]">
                      {activeCert.coinbase_btc_rail.destination_address}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Proof Fingerprint</span>
                    <span className="text-cyan-300 truncate max-w-[230px]">
                      {activeCert.sha256_inversion_proof.proof_fingerprint}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Certificate SHA-256</span>
                    <span className="text-slate-300 truncate max-w-[230px]">
                      {activeCert.certificate_sha256}
                    </span>
                  </div>
                </div>

                {/* Copyable BIP-21 & Action Links */}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy('bip21', activeCert.coinbase_btc_rail.bip21_uri)}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950 border border-slate-800 text-slate-200 hover:border-slate-700 transition-colors"
                  >
                    {copiedKey === 'bip21' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedKey === 'bip21' ? 'Copied BIP-21' : 'Copy BIP-21 URI'}</span>
                  </button>

                  <a
                    href={activeCert.coinbase_btc_rail.coinbase_wallet_uri}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 transition-colors"
                  >
                    <span>Open Coinbase Wallet</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>

                  {activeCert.coinbase_btc_rail.commerce_hosted_url && (
                    <a
                      href={activeCert.coinbase_btc_rail.commerce_hosted_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25 transition-colors"
                    >
                      <span>Coinbase Commerce</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Recorded Mint Certificates History */}
          {certificates.length > 0 && (
            <div className="border-t border-slate-800 pt-3 space-y-2">
              <div className="text-xs font-medium text-slate-400">
                Append-Only Mint Certificate Ledger ({certificates.length})
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {certificates.map((c) => (
                  <button
                    key={c.certificate_id}
                    type="button"
                    onClick={() => setActiveCert(c)}
                    className={`w-full text-left px-3 py-2 rounded-lg border font-mono text-xs flex items-center justify-between transition-colors ${
                      activeCert?.certificate_id === c.certificate_id
                        ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <span className="truncate">{c.certificate_id} · {c.label}</span>
                    <span className="tabular-nums shrink-0 ml-2 text-amber-400">
                      {c.coinbase_btc_rail.amount_btc} BTC
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Section 4: Sentinel Evidence-Before-Claims Auditor & Node 13 Enclave Provenance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Sentinel Evidence-Before-Claims Audit */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div>
              <h2 className="text-base font-semibold text-white">
                Sentinel Evidence-Before-Claims Audit
              </h2>
              <p className="text-xs text-slate-400 mt-0.5 font-mono">
                {sentinelAudit.schema} · Chain {sentinelAudit.auditChainHash.slice(0, 14)}…
              </p>
            </div>
            <span
              className={`font-mono text-xs font-semibold ${
                sentinelAudit.passed ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {sentinelAudit.passed ? 'PROMOTION ALLOWED' : 'FAIL-CLOSED'}
            </span>
          </div>

          <div className="space-y-2">
            {sentinelAudit.checks.map((chk) => (
              <div
                key={chk.id}
                className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex items-start justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-slate-200">{chk.claim}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">{chk.detail}</div>
                  <div className="text-[10px] font-mono text-slate-500 mt-0.5">{chk.evidenceSource}</div>
                </div>
                <span
                  className={`font-mono text-[11px] font-semibold shrink-0 ${
                    chk.status === 'verified' ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {chk.status === 'verified' ? 'VERIFIED' : 'FAILED'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Node 13 Enclave & MemoryFabric Merkle Tree Summary */}
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="border-b border-slate-800 pb-3">
            <h2 className="text-base font-semibold text-white">
              Node 13 Enclave & MemoryFabric 5-Tier Merkle
            </h2>
            <p className="text-xs text-slate-400 mt-0.5 font-mono">
              Authority Key: {HEAVY_BINDING_AUTHORITY_KEY}
            </p>
          </div>

          {/* 5-Tier Merkle Reduction Ladder */}
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2 font-mono text-xs">
            <div className="text-slate-400 font-sans text-xs font-medium">
              2X Block Reduction (16 Events → 32 Leaves → 1 Root)
            </div>
            {fabricTree.tiers.map((tier, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-slate-400">
                  Tier {idx} ({tier.length} {tier.length === 1 ? 'root' : 'nodes'})
                </span>
                <span className={idx === fabricTree.tiers.length - 1 ? 'text-cyan-300 font-semibold' : 'text-slate-300'}>
                  {tier[0].slice(0, 26)}…
                </span>
              </div>
            ))}
          </div>

          {/* Quick Clickable Node 13 & Reference Vectors Table */}
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-slate-400">
              Load Cryptographic Reference Vector into Inversion Engine
            </div>
            <div className="space-y-1.5 max-h-56 overflow-y-auto">
              {NODE_13_ANCHORS.map((anchor) => (
                <button
                  key={anchor.id}
                  type="button"
                  onClick={() => handleSelectAnchor(anchor.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    selectedAnchorId === anchor.id
                      ? 'bg-cyan-500/10 border-cyan-500/30'
                      : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-slate-200 truncate">{anchor.label}</div>
                    <div className="text-[11px] font-mono text-slate-500 truncate">{anchor.hash}</div>
                  </div>
                  <span className="text-[11px] font-mono text-cyan-400 shrink-0">Load →</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
