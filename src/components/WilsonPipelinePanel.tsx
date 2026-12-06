import React, { useState, useMemo } from 'react';
import { Copy, Check, Shield, Layers } from 'lucide-react';
import {
  applyMoldParityTransencoder,
  bip39DictionaryBarrelStraddle,
  computeAbelianWilsonLoop,
  dynamicStrideEncaseAndRecover,
  emitDynamicLatex,
  nfkdSanitizeAndExtractBits,
  runSo2MiddleCore,
} from '../engines/wilsonPipeline';

export default function WilsonPipelinePanel() {
  const [rawInput, setRawInput] = useState('ζ-phase\u200dφ-holonomy\u200dπ-manifold-3141.000');
  const [rivetStep, setRivetStep] = useState(5);
  const [suffixFilter, setSuffixFilter] = useState('');
  const [clipLeft, setClipLeft] = useState(17);
  const [clipRight, setClipRight] = useState(19);
  const [copiedLatex, setCopiedLatex] = useState(false);

  const result = useMemo(() => {
    const wInit = computeAbelianWilsonLoop();
    const sanitized = nfkdSanitizeAndExtractBits(rawInput);
    const dictStage = bip39DictionaryBarrelStraddle(sanitized.bits80, suffixFilter, rivetStep);
    const transencoded = applyMoldParityTransencoder(dictStage.barrelRotatedBits);
    const so2Steps = runSo2MiddleCore(wInit, transencoded.transencodedBits80, 8);
    const wFinal = computeAbelianWilsonLoop();
    const encasement = dynamicStrideEncaseAndRecover(
      wInit,
      so2Steps,
      wFinal,
      transencoded.transencodedBits80,
      clipLeft,
      clipRight
    );
    const latex = emitDynamicLatex(so2Steps, sanitized.digits39, encasement.strideBytes);
    return { wInit, sanitized, dictStage, transencoded, so2Steps, wFinal, encasement, latex };
  }, [rawInput, rivetStep, suffixFilter, clipLeft, clipRight]);

  const copyLatex = () => {
    navigator.clipboard?.writeText(result.latex).then(() => {
      setCopiedLatex(true);
      setTimeout(() => setCopiedLatex(false), 1800);
    });
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-semibold text-white tracking-tight">Wilson-Bookended NFKD & 80-Bit BIP-39 Pipeline</h2>
        <p className="text-sm text-slate-400 mt-1">
          Abelian SO(2) Wilson loop bookends, Unicode NFKD & ZWJ stripping, 80-bit / 39-digit sequencer, 2048-word straddle rotator, 26-digit spatial mold transencoder, and dual-side clip-safe 4-byte endian framing.
        </p>
      </div>

      {/* Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 grid grid-cols-1 md:grid-cols-12 gap-4">
        <div className="md:col-span-5">
          <label htmlFor="wilson-raw" className="block text-xs text-slate-400 mb-1.5">Raw Unicode Payload (ZWJ / Format Marks Stripped)</label>
          <input
            id="wilson-raw"
            type="text"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono text-white focus:outline-none focus:border-cyan-500"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="wilson-rivet" className="block text-xs text-slate-400 mb-1.5">Rivet Rotation</label>
          <input
            id="wilson-rivet"
            type="number"
            min={0}
            max={79}
            value={rivetStep}
            onChange={(e) => setRivetStep(Number(e.target.value) || 0)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-white"
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="wilson-suffix" className="block text-xs text-slate-400 mb-1.5">2048 Suffix Filter</label>
          <input
            id="wilson-suffix"
            type="text"
            value={suffixFilter}
            onChange={(e) => setSuffixFilter(e.target.value)}
            placeholder="e.g. an, en"
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-sm font-mono text-white"
          />
        </div>
        <div className="md:col-span-3 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="wilson-clip-l" className="block text-xs text-slate-400 mb-1.5">Clip Left (B64)</label>
            <input
              id="wilson-clip-l"
              type="number"
              min={0}
              max={64}
              value={clipLeft}
              onChange={(e) => setClipLeft(Number(e.target.value) || 0)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-white"
            />
          </div>
          <div>
            <label htmlFor="wilson-clip-r" className="block text-xs text-slate-400 mb-1.5">Clip Right (B64)</label>
            <input
              id="wilson-clip-r"
              type="number"
              min={0}
              max={64}
              value={clipRight}
              onChange={(e) => setClipRight(Number(e.target.value) || 0)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-sm font-mono tabular-nums text-white"
            />
          </div>
        </div>
      </div>

      {/* Stage KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-sans">Wilson Trace Tr(W(C))</div>
          <div className="text-xl font-semibold text-white mt-1">{result.wInit.wilsonTrace.toFixed(6)}</div>
          <div className="text-xs text-slate-500 mt-1">θ = {result.wInit.holonomyRad.toFixed(5)} rad</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-sans">2048-Word Straddle Windows</div>
          <div className="text-xl font-semibold text-cyan-400 mt-1">
            {result.dictStage.filteredMatches.length} / {result.dictStage.allFitCandidates.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">11-bit sliding alignments</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-sans">Mold Collisions Transencoded</div>
          <div className="text-xl font-semibold text-amber-400 mt-1">
            {result.transencoded.collisionsCount} / {result.transencoded.moldSlotsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">26-slot spatial mold</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400 font-sans">Recovered Interior Frames</div>
          <div className="text-xl font-semibold text-emerald-400 mt-1">
            {result.encasement.recoveredFrames.length} frames
          </div>
          <div className="text-xs text-slate-500 mt-1">Stride: {result.encasement.strideBytes}B · Magic 0x5331</div>
        </div>
      </div>

      {/* Stage 2/4 Registers + Stage 5 S^1 Projection */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-white border-b border-slate-800 pb-3 flex items-center gap-2">
            <Shield className="w-4 h-4 text-cyan-400" />
            <span>Sanitized Registers & Symmetric Clip-Safe Framing</span>
          </h3>
          <div className="space-y-3 text-xs font-mono">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans mb-1">Clean NFKD Text (ZWJ / Mn / Cc Stripped)</div>
              <div className="text-white break-all">{result.sanitized.cleanText || '(empty)'}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans mb-1">39-Digit Frame (25-Digit Base-10 + 14-Digit CRC Parity)</div>
              <div className="text-cyan-400 break-all">{result.sanitized.digits39}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans mb-1">Transencoded 80-Bit Register</div>
              <div className="text-emerald-400 break-all">{result.transencoded.transencodedBits80}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans mb-1">
                Dual-Clipped Base64 Slice ([{clipLeft} : -{clipRight}])
              </div>
              <div className="text-slate-300 break-all max-h-20 overflow-y-auto">{result.encasement.clippedB64}</div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <h3 className="text-base font-semibold text-white border-b border-slate-800 pb-3 flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-400" />
            <span>Stage 5: SO(2) → S¹ Unit Circle Projection</span>
          </h3>
          <svg viewBox="0 0 240 240" className="w-full h-56 bg-slate-950 border border-slate-800 rounded-lg">
            <line x1="120" y1="16" x2="120" y2="224" stroke="#1e293b" strokeWidth="1" />
            <line x1="16" y1="120" x2="224" y2="120" stroke="#1e293b" strokeWidth="1" />
            <circle cx="120" cy="120" r="82" fill="none" stroke="#334155" strokeDasharray="4 4" strokeWidth="1.5" />
            {result.so2Steps.map((s) => {
              const cx = 120 + s.s1Projection[0] * 82;
              const cy = 120 - s.s1Projection[1] * 82;
              return (
                <g key={s.stepIndex}>
                  <line
                    x1={cx}
                    y1={cy}
                    x2={cx + s.velocityVector[0] * 18}
                    y2={cy - s.velocityVector[1] * 18}
                    stroke="#06b6d4"
                    strokeWidth="1.2"
                  />
                  <circle cx={cx} cy={cy} r="4.5" fill="#f59e0b" />
                </g>
              );
            })}
          </svg>
          <div className="text-xs text-slate-400 font-mono">
            First recovered frame:{' '}
            {result.encasement.recoveredFrames[0]
              ? `${result.encasement.recoveredFrames[0].tag} (x=${result.encasement.recoveredFrames[0].coordX}, y=${result.encasement.recoveredFrames[0].coordY})`
              : 'Increase unclipped window'}
          </div>
        </div>
      </div>

      {/* Stage 3 BIP-39 Straddle Sample & Stage 8 LaTeX */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-white border-b border-slate-800 pb-3">
            Stage 3: 2048-Word Straddle Matches (First 12)
          </h3>
          <div className="overflow-x-auto max-h-56 overflow-y-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-slate-800 text-slate-400 font-sans">
                  <th className="py-1.5 pr-3 font-medium">Offset</th>
                  <th className="py-1.5 pr-3 font-medium">11-Bit Slice</th>
                  <th className="py-1.5 pr-3 font-medium">Idx</th>
                  <th className="py-1.5 font-medium">Token</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {result.dictStage.filteredMatches.slice(0, 12).map((c) => (
                  <tr key={c.bitOffset}>
                    <td className="py-1.5 pr-3 text-slate-400">+{c.bitOffset}</td>
                    <td className="py-1.5 pr-3 text-slate-300">{c.bits11}</td>
                    <td className="py-1.5 pr-3 text-cyan-400">{c.index2048}</td>
                    <td className="py-1.5 text-white">{c.word}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-white">Stage 8: Dynamic TikZ / PGFPlots LaTeX</h3>
            <button
              type="button"
              onClick={copyLatex}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-md transition-colors"
            >
              {copiedLatex ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLatex ? 'Copied' : 'Copy LaTeX'}</span>
            </button>
          </div>
          <pre className="bg-slate-950 border border-slate-800 rounded-lg p-3 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-56 overflow-y-auto">
            {result.latex}
          </pre>
        </div>
      </div>
    </div>
  );
}
