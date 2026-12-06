import React, { useState, useMemo } from 'react';
import { Cpu, Shuffle, Play, ShieldCheck, Network } from 'lucide-react';
import {
  filterNatDnsArtifacts,
  mineMidstatePow,
  routeBitHeaderToken,
  runArxCrossoverSimulation,
  runBellmanMeshBatch,
  type MidstatePowResult,
} from '../engines/nexusV6Engine';
import { sha256WithTickets } from '../engines/sha256';

const SAMPLE_LAN_SWEEP: Record<string, number[]> = {
  '192.168.1.1': [53],
  '192.168.1.64': [53, 5555, 8009],
  '192.168.1.85': [53],
  '192.168.1.230': [53, 80, 50080],
  '192.168.1.251': [53, 8060],
  '192.168.1.254': [53, 80, 443],
};

export default function NexusMeshPanel() {
  // 1-Byte Bit-Header Router controls
  const [tokenInput, setTokenInput] = useState('\\Delta k -> V(s)');
  const [pShift, setPShift] = useState(4);
  const [deltaK, setDeltaK] = useState(9);
  const [p96Bits, setP96Bits] = useState(96);

  // Bellman controls
  const [lambdaDiss, setLambdaDiss] = useState(0.04);

  // NIST SHA-256 Ticket & Midstate PoW controls
  const [shaPayload, setShaPayload] = useState('Bijective digit interlacing and probabilistic potential optimization chains.');
  const [targetZeros, setTargetZeros] = useState(3);
  const [powResult, setPowResult] = useState<MidstatePowResult | null>(() => mineMidstatePow(3, 12000));

  const routedToken = useMemo(
    () => routeBitHeaderToken(tokenInput, pShift, deltaK, p96Bits),
    [tokenInput, pShift, deltaK, p96Bits]
  );
  const bellman = useMemo(() => runBellmanMeshBatch(lambdaDiss), [lambdaDiss]);
  const arxSim = useMemo(() => runArxCrossoverSimulation(), []);
  const shaTicketRun = useMemo(() => sha256WithTickets(shaPayload), [shaPayload]);
  const sanitizedLan = useMemo(() => filterNatDnsArtifacts(SAMPLE_LAN_SWEEP), []);

  const handleMinePow = () => {
    setPowResult(mineMidstatePow(targetZeros, 25000));
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-slate-800 pb-4">
        <h2 className="text-2xl font-semibold text-white tracking-tight">NEXUS Concurrent I/O Mesh & ARX Mining Solver</h2>
        <p className="text-sm text-slate-400 mt-1">
          1-Byte Bit-Header (P_shift, Δk) Base64 framing with %BASKET-&gt; redirect routing, Stationary Bellman dissipation optimization, bidirectional 256-bit ARX crossover, and NIST SHA-256 midstate PoW solver.
        </p>
      </div>

      {/* Section 1: 1-Byte Bit-Header & %BASKET-> Router + LAN NAT-53 Filter */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-white">1-Byte Bit-Header (P_shift, Δk) & %BASKET-&gt; Router</h3>
            <span className={`text-xs font-mono ${routedToken.lane === 'BASKET_REDIRECT' ? 'text-amber-400' : 'text-emerald-400'}`}>
              {routedToken.redirect ?? 'STANDARD_LANE'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-6">
              <label className="block text-xs text-slate-400 mb-1">Raw Token</label>
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">P_shift (0-15)</label>
              <input type="number" min={0} max={15} value={pShift} onChange={(e) => setPShift(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono tabular-nums text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">Δk (0-15)</label>
              <input type="number" min={0} max={15} value={deltaK} onChange={(e) => setDeltaK(Number(e.target.value) || 0)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono tabular-nums text-white" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs text-slate-400 mb-1">P_96 (bits)</label>
              <input type="number" min={16} max={512} value={p96Bits} onChange={(e) => setP96Bits(Number(e.target.value) || 96)} className="w-full bg-slate-950 border border-slate-800 rounded-lg px-2.5 py-2 text-xs font-mono tabular-nums text-white" />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Header Byte</div>
              <div className="text-sm font-semibold text-cyan-400 mt-0.5">{routedToken.headerHex}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Bit-Length b</div>
              <div className="text-sm font-semibold text-white mt-0.5">{routedToken.bitLengthB} bits</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Branch Reason</div>
              <div className="text-sm font-semibold text-amber-400 mt-0.5 truncate">{routedToken.reason}</div>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
              <div className="text-slate-400 font-sans">Bijective Decode</div>
              <div className="text-sm font-semibold text-emerald-400 mt-0.5">
                {routedToken.bijectiveVerified ? 'Verified' : 'Mismatch'}
              </div>
            </div>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-xs text-slate-300 break-all">
            <span className="text-slate-500">Base64 Frame: </span>
            {routedToken.b64Frame}
          </div>
        </div>

        <div className="lg:col-span-4 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-white border-b border-slate-800 pb-3 flex items-center gap-2">
            <Network className="w-4 h-4 text-cyan-400" />
            <span>LAN NAT-53 Artifact Sanitizer</span>
          </h3>
          <p className="text-xs text-slate-400">
            Strips synthetic port 53 NAT DNS artifacts from sweep tables to isolate genuine active endpoints.
          </p>
          <div className="space-y-2 font-mono text-xs">
            {Object.entries(sanitizedLan).map(([ip, ports]) => (
              <div key={ip} className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 flex justify-between">
                <span className="text-slate-200">{ip}</span>
                <span className="text-cyan-400">[{ports.join(', ')}]</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Section 2: Stationary Bellman Dissipation Controller */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h3 className="text-base font-semibold text-white">Stationary Bellman Dissipation Controller</h3>
            <p className="text-xs text-slate-400">
              V(s) = max_a &#123; R(s,a) − λ·P_dissipation(s,a) + γ·E[V(s&#39;)] &#125; across RAW, LZ4, ZSTD, SNAPPY, and GZIP.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-mono">
            <span className="text-slate-400">λ = {lambdaDiss.toFixed(2)}</span>
            <input
              type="range"
              min="0"
              max="0.15"
              step="0.01"
              value={lambdaDiss}
              onChange={(e) => setLambdaDiss(Number(e.target.value))}
              className="w-28 accent-cyan-400"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 font-mono tabular-nums text-xs">
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 font-sans">Standard Lane</div>
            <div className="text-lg font-semibold text-white mt-0.5">{bellman.standardCount}</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 font-sans">%BASKET-&gt; Redirects</div>
            <div className="text-lg font-semibold text-amber-400 mt-0.5">{bellman.basketCount}</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 font-sans">Dissipation Saved</div>
            <div className="text-lg font-semibold text-emerald-400 mt-0.5">{bellman.totalMwSaved} mW</div>
          </div>
          <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
            <div className="text-slate-400 font-sans">Dominant Codec</div>
            <div className="text-lg font-semibold text-cyan-400 mt-0.5">ZSTD ({bellman.optimalCodecSummary.ZSTD})</div>
          </div>
        </div>

        <div className="overflow-x-auto max-h-48 overflow-y-auto border border-slate-800 rounded-lg">
          <table className="w-full text-left text-xs font-mono tabular-nums">
            <thead>
              <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 font-sans sticky top-0">
                <th className="py-2 px-3 font-medium">Seq</th>
                <th className="py-2 px-3 font-medium">Coord</th>
                <th className="py-2 px-3 font-medium">Lane / Redirect</th>
                <th className="py-2 px-3 font-medium">Codec</th>
                <th className="py-2 px-3 font-medium text-right">Net Bellman</th>
                <th className="py-2 px-3 font-medium text-right">Power (mW)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/60">
              {bellman.commits.slice(0, 12).map((c) => (
                <tr key={c.seq} className="hover:bg-slate-800/30">
                  <td className="py-1.5 px-3 text-slate-400">#{c.seq}</td>
                  <td className="py-1.5 px-3 text-slate-300">({c.coord})</td>
                  <td className="py-1.5 px-3 text-amber-400">{c.redirect ?? 'STANDARD_LANE'}</td>
                  <td className="py-1.5 px-3 text-cyan-400">{c.codec}</td>
                  <td className="py-1.5 px-3 text-right text-white">{c.netBellmanReward.toFixed(3)}</td>
                  <td className="py-1.5 px-3 text-right text-slate-400">{c.dissipationMw.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 3: Bidirectional 256-Bit ARX Crossover & NIST SHA-256 Midstate PoW */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Shuffle className="w-4 h-4 text-cyan-400" />
              <span>256-Bit Bidirectional ARX T=0 Crossover</span>
            </h3>
            <span className="text-xs font-mono text-emerald-400 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              {arxSim.bijectivePassed ? 'Bijective Audit Pass' : 'Fault'}
            </span>
          </div>

          <div className="overflow-x-auto max-h-60 overflow-y-auto border border-slate-800 rounded-lg">
            <table className="w-full text-left text-[11px] font-mono tabular-nums">
              <thead>
                <tr className="bg-slate-950 border-b border-slate-800 text-slate-400 font-sans sticky top-0">
                  <th className="py-2 px-2.5 font-medium">Phase</th>
                  <th className="py-2 px-2.5 font-medium">Forward Path</th>
                  <th className="py-2 px-2.5 font-medium">Mid XOR</th>
                  <th className="py-2 px-2.5 font-medium">Backward Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {arxSim.rows.map((r, i) => (
                  <tr key={i} className={r.phase.includes('CROSSOVER') ? 'bg-cyan-950/30' : ''}>
                    <td className="py-1.5 px-2.5 text-cyan-400 whitespace-nowrap">{r.phase}</td>
                    <td className="py-1.5 px-2.5 text-slate-300">{r.forwardHex.slice(0, 14)}…</td>
                    <td className="py-1.5 px-2.5 text-amber-400">{r.middleXor}</td>
                    <td className="py-1.5 px-2.5 text-slate-300">…{r.backwardHex.slice(-14)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-6 bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              <Cpu className="w-4 h-4 text-amber-400" />
              <span>NIST SHA-256 Tickets & Midstate PoW Solver</span>
            </h3>
            <div className="flex items-center gap-2">
              <select
                value={targetZeros}
                onChange={(e) => setTargetZeros(Number(e.target.value))}
                className="bg-slate-950 border border-slate-800 rounded px-2 py-1 text-xs font-mono text-white"
              >
                <option value={2}>2 zeros (00...)</option>
                <option value={3}>3 zeros (000...)</option>
                <option value={4}>4 zeros (0000...)</option>
              </select>
              <button
                type="button"
                onClick={handleMinePow}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors"
              >
                <Play className="w-3 h-3" />
                <span>Mine Nonce</span>
              </button>
            </div>
          </div>

          {powResult && (
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 font-mono text-xs space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-400">Midstate Prefix: <span className="text-cyan-400">{powResult.midstatePrefix}</span></span>
                <span className="text-emerald-400">
                  {powResult.found ? `Nonce #${powResult.nonce} (${powResult.elapsedMs}ms)` : `Scanned ${powResult.noncesScanned}`}
                </span>
              </div>
              {powResult.found && (
                <div className="text-amber-300 break-all">{powResult.hashHex}</div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs text-slate-400 mb-1">NIST SHA-256 Register Ticket Payload</label>
            <input
              type="text"
              value={shaPayload}
              onChange={(e) => setShaPayload(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-white mb-2"
            />
            <div className="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono text-[11px] space-y-1 max-h-36 overflow-y-auto">
              {shaTicketRun.tickets.map((tk) => (
                <div key={tk.label} className="text-slate-300 truncate">
                  <span className="text-cyan-400">[{tk.label}]</span>{' '}
                  {tk.registers.map((r) => r.toString(16).padStart(8, '0')).join(' ')}
                </div>
              ))}
              <div className="text-emerald-400 pt-1 break-all">SHA-256: {shaTicketRun.hex}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
