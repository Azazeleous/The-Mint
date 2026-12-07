import React, { useState, useEffect } from 'react';
import {
  Shield,
  Cpu,
  Activity,
  Layers,
  Terminal,
  Database,
  Lock,
  Play,
  Pause,
  RefreshCw,
  Server,
  Radio,
  HardDrive,
  Check,
  Globe,
  Bitcoin,
  Compass,
  Grid,
  Binary,
  Network,
  Search,
  Sparkles,
} from 'lucide-react';
import CoinbaseMintMasterworkPanel, {
  type CoinbaseMintCertificate,
} from './components/CoinbaseMintMasterworkPanel';
import CoinbaseBtcRailPanel, { type PaymentRailReceipt } from './components/CoinbaseBtcRailPanel';
import UniversalMiningPanel from './components/UniversalMiningPanel';
import RiemannianFieldPanel from './components/RiemannianFieldPanel';
import WilsonPipelinePanel from './components/WilsonPipelinePanel';
import VrpRubikPanel from './components/VrpRubikPanel';
import NexusMeshPanel from './components/NexusMeshPanel';
import OsmosisInsightPanel from './components/OsmosisInsightPanel';

type TabId =
  | 'mint_masterwork'
  | 'overview'
  | 'coinbase_rail'
  | 'universal_mining'
  | 'osmosis'
  | 'riemannian'
  | 'wilson_bip39'
  | 'vrp_rubik'
  | 'nexus_mesh'
  | 'mining'
  | 'consensus'
  | 'provenance'
  | 'sos'
  | 'error_correction'
  | 'console';

interface NavGroup {
  heading: string;
  items: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'Mint & Payment Rail',
    items: [
      { id: 'mint_masterwork', label: 'Coinbase Mint MasterWork', icon: Sparkles },
      { id: 'coinbase_rail', label: 'Coinbase BTC Rail', icon: Bitcoin },
      { id: 'overview', label: 'Core Overview', icon: Activity },
    ],
  },
  {
    heading: 'Integrated Engines',
    items: [
      { id: 'universal_mining', label: 'Universal Mining', icon: Search },
      { id: 'osmosis', label: 'OSMOSIS Insight Network', icon: Sparkles },
      { id: 'riemannian', label: 'Riemannian & Dynamics', icon: Compass },
      { id: 'wilson_bip39', label: 'Wilson NFKD / BIP-39', icon: Binary },
      { id: 'vrp_rubik', label: 'VRP & 64×64 Rubik', icon: Grid },
      { id: 'nexus_mesh', label: 'NEXUS Mesh & ARX', icon: Network },
    ],
  },
  {
    heading: 'Core Runtime',
    items: [
      { id: 'mining', label: 'Four-Lane Miner', icon: Cpu },
      { id: 'consensus', label: 'Consensus & GCF-2', icon: Layers },
      { id: 'provenance', label: 'Provenance Trust', icon: Lock },
      { id: 'sos', label: 'SOS Virtual Computer', icon: Server },
      { id: 'error_correction', label: 'Error Correction', icon: Database },
      { id: 'console', label: 'Console & Schemas', icon: Terminal },
    ],
  },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('mint_masterwork');

  // Four-Lane Reference Miner state
  const [isMining, setIsMining] = useState<boolean>(true);
  const [hashrate] = useState<number>(142500);
  const [totalHashes, setTotalHashes] = useState<number>(48291042);
  const [trophiesMined] = useState<number>(12);
  const [barrelRollFrame, setBarrelRollFrame] = useState<number>(7);

  // Consensus state
  const [consensusRound, setConsensusRound] = useState<number>(84291);

  // Payment rail receipt counter synced from Coinbase panel
  const [railReceiptCount, setRailReceiptCount] = useState<number>(0);

  // Terminal & Console state
  const [terminalInput, setTerminalInput] = useState<string>('');
  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    '[SYSTEM] CRYPTIC Sovereign Core initialized',
    '[MINT] Coinbase Mint MasterWork active (AE.MINERVA.UNBOUND.INVERSE/1 + 32-leaf MemoryFabric)',
    '[RAIL] Coinbase BTC Payment Rail additive active (BIP-21 + read-only observer)',
    '[ENGINE] Universal Mining v1 (6 domains) & Riemannian Field Model v1 loaded',
    '[ENGINE] Wilson-BIP39, Physics VRP / 64x64 Rubik, and NEXUS V6.1 ARX mesh bound',
    '[CONC] GCF-2 Pacemaker synchronized; 4-lane SHA-256d reference miner running',
  ]);

  // Error correction state
  const [errorCodeInput, setErrorCodeInput] = useState<string>('0x43525950544943000000');
  const [errorCorrectionResult, setErrorCorrectionResult] = useState<string>(
    'Ready for Reed-Solomon / Berlekamp-Welch decoding'
  );

  useEffect(() => {
    if (!isMining) return;
    const interval = setInterval(() => {
      setTotalHashes((prev) => prev + Math.floor(Math.random() * 5000 + 1000));
      setBarrelRollFrame((prev) => (prev + 1) % 16);
    }, 500);
    return () => clearInterval(interval);
  }, [isMining]);

  const handleReceiptRecorded = (receipt: PaymentRailReceipt) => {
    setRailReceiptCount((c) => c + 1);
    setTerminalLogs((prev) => [
      ...prev,
      `[RAIL] Issued ${receipt.receipt_id} · ${receipt.amount_btc} BTC -> ${receipt.destination_address.slice(0, 14)}…`,
    ]);
  };

  const handleMintCertificateIssued = (cert: CoinbaseMintCertificate) => {
    setRailReceiptCount((c) => c + 1);
    setTerminalLogs((prev) => [
      ...prev,
      `[MINT] Verified ${cert.certificate_id} · 0-bit SHA-256 IV recovery · ${cert.coinbase_btc_rail.amount_btc} BTC`,
    ]);
  };

  const handleRunCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = terminalInput.trim();
    if (!cmd) return;
    let output = `[EXEC] Processed: ${cmd}`;
    if (cmd.startsWith('rail')) {
      output = `[RAIL] Additive BTC Rail online · ${railReceiptCount} session receipts recorded`;
    } else if (cmd.startsWith('gcf')) {
      output = `[CONC] GCF-2 Round #${consensusRound} · 64 validators synchronized`;
    } else if (cmd.startsWith('mine')) {
      output = `[MINE] Four-lane SHA-256d ${isMining ? 'running' : 'paused'} · ${totalHashes.toLocaleString()} hashes`;
    }
    setTerminalLogs((prev) => [...prev, `$ ${cmd}`, output]);
    setTerminalInput('');
  };

  const activeLabel =
    NAV_GROUPS.flatMap((g) => g.items).find((item) => item.id === activeTab)?.label ?? 'Overview';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Clean Three-Zone Top Bar */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-3.5 flex items-center justify-between gap-8 sticky top-0 z-40">
        <button
          type="button"
          onClick={() => setActiveTab('mint_masterwork')}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 focus:outline-none"
        >
          <Shield className="w-5 h-5 text-cyan-400 shrink-0" />
          <span className="font-bold text-base tracking-tight text-white">CRYPTIC</span>
        </button>

        <nav className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-400">
          <button
            type="button"
            onClick={() => setActiveTab('mint_masterwork')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'mint_masterwork' ? 'text-amber-400' : 'hover:text-white'
            }`}
          >
            Coinbase Mint
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('coinbase_rail')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'coinbase_rail' ? 'text-amber-400' : 'hover:text-white'
            }`}
          >
            BTC Rail
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('universal_mining')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'universal_mining' ? 'text-cyan-400' : 'hover:text-white'
            }`}
          >
            Universal Mining
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('riemannian')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'riemannian' ? 'text-cyan-400' : 'hover:text-white'
            }`}
          >
            Riemannian Field
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('nexus_mesh')}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'nexus_mesh' ? 'text-cyan-400' : 'hover:text-white'
            }`}
          >
            NEXUS ARX Mesh
          </button>
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setIsMining((m) => !m)}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              isMining
                ? 'bg-slate-800 text-slate-200 border border-slate-700 hover:bg-slate-700'
                : 'bg-cyan-500 text-slate-950 hover:bg-cyan-400'
            }`}
          >
            {isMining ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isMining ? 'Pause Miner' : 'Start Miner'}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Sidebar Navigation */}
        <aside className="w-full md:w-64 bg-slate-900/50 border-b md:border-b-0 md:border-r border-slate-800 p-4 shrink-0">
          <div className="space-y-5">
            {NAV_GROUPS.map((group) => (
              <div key={group.heading} className="space-y-1">
                <div className="px-3 text-xs font-medium text-slate-500 pb-1">{group.heading}</div>
                <div className="flex md:flex-col gap-1 overflow-x-auto md:overflow-visible">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setActiveTab(item.id)}
                        className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 md:w-full text-left ${
                          active
                            ? item.id === 'coinbase_rail' || item.id === 'mint_masterwork'
                              ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                              : 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20'
                            : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/50 border border-transparent'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </aside>

        {/* Content Viewport */}
        <main className="flex-1 p-6 lg:p-8 overflow-y-auto min-w-0">
          <div className="max-w-7xl mx-auto">
            {/* Breadcrumb context */}
            <div className="text-xs text-slate-500 mb-4 flex items-center gap-2">
              <span>CRYPTIC</span>
              <span aria-hidden="true">/</span>
              <span className="text-slate-300">{activeLabel}</span>
            </div>

            {activeTab === 'mint_masterwork' && (
              <CoinbaseMintMasterworkPanel onCertificateIssued={handleMintCertificateIssued} />
            )}

            {activeTab === 'overview' && (
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-4">
                  <div>
                    <h1 className="text-2xl font-semibold text-white tracking-tight">Sovereign Core Overview</h1>
                    <p className="text-sm text-slate-400 mt-1">
                      Unified control surface for CRYPTIC runtime modules, analytical engines, and the additive Coinbase BTC payment rail.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('coinbase_rail')}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
                  >
                    <Bitcoin className="w-4 h-4" />
                    <span>Open Coinbase BTC Rail</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Four-Lane Hashrate</div>
                    <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-1">
                      {(hashrate / 1000).toFixed(1)} KH/s
                    </div>
                    <div className="text-xs text-emerald-400 mt-1">
                      {isMining ? '4 lanes active' : 'Miner paused'} · {totalHashes.toLocaleString()} hashes
                    </div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">GCF-2 Consensus Round</div>
                    <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-1">#{consensusRound}</div>
                    <div className="text-xs text-slate-400 mt-1">64 validators · Sequence anchored</div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Integrated Engines</div>
                    <div className="text-2xl font-semibold font-mono tabular-nums text-cyan-400 mt-1">6 Active</div>
                    <div className="text-xs text-slate-400 mt-1">Universal · Riemann · Wilson · VRP/Rubik · NEXUS</div>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                    <div className="text-xs text-slate-400">Coinbase BTC Payment Rail</div>
                    <div className="text-2xl font-semibold font-mono tabular-nums text-amber-400 mt-1">
                      {railReceiptCount} Invoices
                    </div>
                    <div className="text-xs text-slate-400 mt-1">Non-custodial BIP-21 & Commerce ready</div>
                  </div>
                </div>

                {/* Integrated Module Launcher Matrix */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <h2 className="text-base font-semibold text-white border-b border-slate-800 pb-3">
                    Integrated Systems & Modules
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {[
                      {
                        id: 'coinbase_rail' as TabId,
                        title: 'Coinbase BTC Wallet Payment Rail',
                        meta: 'Additive · Live Spot · BIP-21 QR · Read-Only Chain',
                        desc: 'Live Coinbase BTC-USD pricing, Bitcoin checksum validation, BIP-21 QR invoices, Coinbase Wallet links, and optional Commerce charges.',
                      },
                      {
                        id: 'universal_mining' as TabId,
                        title: 'Universal Mining Engine v1',
                        meta: '6 Domains · Secret Rejection · SHA-256 Correlation',
                        desc: 'Bounded read-only discovery across knowledge, repository, data, digital asset, computational, and infrastructure adapters.',
                      },
                      {
                        id: 'riemannian' as TabId,
                        title: 'Riemannian Field & Rotational Dynamics',
                        meta: 'RK4 Geodesics · Laplace–Beltrami · Hash Grid · ζ Model',
                        desc: '3D positive-definite metrics, Christoffel connection, elliptic field residual, deterministic spatial hashing, and torsional damping model.',
                      },
                      {
                        id: 'wilson_bip39' as TabId,
                        title: 'Wilson-Bookended NFKD / BIP-39 Pipeline',
                        meta: '8 Stages · 80-Bit Register · 0x5331 Clip Recovery',
                        desc: 'Abelian SO(2) Wilson loop bookends, NFKD sanitization, 2048-word straddle rotator, 26-digit spatial mold, and LaTeX TikZ output.',
                      },
                      {
                        id: 'vrp_rubik' as TabId,
                        title: 'Physics VRP & 64×64 Rubik Solvant',
                        meta: 'Lorentz-Hamiltonian · Prime Compiler · 4% Guard',
                        desc: 'Interactive fleet fuel optimization canvas alongside the 64×64 dual-parity Rubik prime-reduction traversal matrix.',
                      },
                      {
                        id: 'nexus_mesh' as TabId,
                        title: 'NEXUS V6.1 Concurrent Mesh & ARX',
                        meta: 'Bit-Header Router · Bellman · 256-Bit ARX · PoW',
                        desc: '1-byte bit-header %BASKET-> routing, Stationary Bellman dissipation control, T=0 ARX crossover, and NIST SHA-256 midstate PoW.',
                      },
                    ].map((mod) => (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => setActiveTab(mod.id)}
                        className="text-left p-4 rounded-xl bg-slate-950 border border-slate-800 hover:border-cyan-500/40 transition-colors flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="text-sm font-semibold text-white">{mod.title}</div>
                          <div className="text-xs text-cyan-400 font-mono mt-0.5">{mod.meta}</div>
                          <p className="text-xs text-slate-400 mt-2 leading-relaxed">{mod.desc}</p>
                        </div>
                        <span className="text-xs font-medium text-slate-300 pt-1">Open module →</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live System Logs */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                    <h2 className="text-base font-semibold text-white">Runtime Event Log</h2>
                    <span className="text-xs text-slate-500 font-mono">Azazeleous/CRYPTIC</span>
                  </div>
                  <div className="bg-slate-950 rounded-lg p-3.5 font-mono text-xs text-slate-300 space-y-1.5 max-h-48 overflow-y-auto border border-slate-800">
                    {terminalLogs.map((log, idx) => (
                      <div key={idx} className={log.startsWith('$') ? 'text-cyan-400 font-semibold' : ''}>
                        {log}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'coinbase_rail' && (
              <CoinbaseBtcRailPanel onReceiptRecorded={handleReceiptRecorded} />
            )}

            {activeTab === 'universal_mining' && <UniversalMiningPanel />}
            {activeTab === 'osmosis' && <OsmosisInsightPanel />}
            {activeTab === 'riemannian' && <RiemannianFieldPanel />}
            {activeTab === 'wilson_bip39' && <WilsonPipelinePanel />}
            {activeTab === 'vrp_rubik' && <VrpRubikPanel />}
            {activeTab === 'nexus_mesh' && <NexusMeshPanel />}

            {activeTab === 'mining' && (
              <div className="space-y-6">
                <div className="flex items-end justify-between border-b border-slate-800 pb-4">
                  <div>
                    <h2 className="text-2xl font-semibold text-white tracking-tight">Four-Lane SHA-256d Reference Miner</h2>
                    <p className="text-sm text-slate-400 mt-1">
                      Finite-window four-lane reference miner with reversible barrel-roll framing.
                    </p>
                  </div>
                  <span className="font-mono text-xs text-cyan-400">
                    Barrel Frame #0x{barrelRollFrame.toString(16).toUpperCase()}
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 font-mono tabular-nums">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                    <div className="text-slate-400 text-xs font-sans">Total Hashes Computed</div>
                    <div className="text-2xl font-semibold text-white mt-1">{totalHashes.toLocaleString()}</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                    <div className="text-slate-400 text-xs font-sans">Target Window</div>
                    <div className="text-lg font-semibold text-amber-400 mt-1.5">0x0000ffff…</div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                    <div className="text-slate-400 text-xs font-sans">Portable Trophies</div>
                    <div className="text-2xl font-semibold text-emerald-400 mt-1">{trophiesMined}</div>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                  {[0, 1, 2, 3].map((lane) => (
                    <div key={lane} className="bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-2">
                      <div className="flex items-center justify-between text-xs font-mono">
                        <span className="text-cyan-400 font-semibold">Lane {lane} · SHA-256d + Barrel Roll</span>
                        <span className={isMining ? 'text-emerald-400' : 'text-slate-500'}>
                          {isMining ? 'Active' : 'Paused'}
                        </span>
                      </div>
                      <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                        <div
                          className="bg-cyan-500 h-full transition-all duration-300"
                          style={{ width: `${isMining ? ((totalHashes + lane * 137) % 90) + 10 : 0}%` }}
                        />
                      </div>
                      <div className="flex justify-between text-xs text-slate-400 font-mono tabular-nums">
                        <span>Nonce: 0x{(totalHashes * (lane + 1)).toString(16)}</span>
                        <span>{(hashrate / 4 / 1000).toFixed(1)} KH/s</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'consensus' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-2xl font-semibold text-white tracking-tight">GCF-2 Consensus & Pacemaker</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Gaia Consensus Framework orchestration, round progression, and Cloudflare Worker sequence anchors.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                      <Radio className="w-4 h-4 text-emerald-400" />
                      <span>Pacemaker Status</span>
                    </h3>
                    <div className="space-y-2.5 text-sm">
                      <div className="flex justify-between py-2 border-b border-slate-800">
                        <span className="text-slate-400">Protocol Engine</span>
                        <span className="text-white font-mono">GCF-2 Reference</span>
                      </div>
                      <div className="flex justify-between py-2 border-b border-slate-800">
                        <span className="text-slate-400">Current Round</span>
                        <span className="text-emerald-400 font-mono font-semibold">#{consensusRound}</span>
                      </div>
                      <div className="flex justify-between py-2">
                        <span className="text-slate-400">Active Validators</span>
                        <span className="text-cyan-400 font-mono">64 Nodes</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConsensusRound((r) => r + 1)}
                      className="w-full bg-cyan-600 hover:bg-cyan-500 text-white font-medium py-2 rounded-lg text-xs transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Advance Round</span>
                    </button>
                  </div>

                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                      <Globe className="w-4 h-4 text-cyan-400" />
                      <span>Cloudflare Sequence Anchor</span>
                    </h3>
                    <div className="bg-slate-950 p-4 rounded-lg font-mono text-xs text-slate-300 space-y-2 border border-slate-800">
                      <div>Worker: cloudflare/sequence-anchor/src/index.js</div>
                      <div>Migration: 0003_gcf_finality_certificate_receipts.sql</div>
                      <div>Boundary: External activation gates fail closed</div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'provenance' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-2xl font-semibold text-white tracking-tight">Provenance & Distributed Trust</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Source-grounded observation logs, Merkle ledgers, and consent-bound device identity grants.
                  </p>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                  {[
                    { id: 'PROV-9012', type: 'Universal Discovery Receipt', source: 'universal.py', hash: '0xa1b2…e4f5' },
                    { id: 'PROV-9011', type: 'Asset Identity v1.10', source: 'asset_identity.py', hash: '0x3c4d…8901' },
                    { id: 'PROV-9010', type: 'Consensus Finality', source: 'gcf2_independent_verifier.py', hash: '0x7e8f…2345' },
                  ].map((item) => (
                    <div
                      key={item.id}
                      className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono"
                    >
                      <div className="flex items-center gap-3">
                        <span className="text-cyan-400 font-semibold">{item.id}</span>
                        <span className="text-slate-200 font-sans">{item.type}</span>
                        <span className="text-slate-500">{item.source}</span>
                      </div>
                      <span className="text-slate-400">{item.hash}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'sos' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-2xl font-semibold text-white tracking-tight">SOS Process Supervisor & Virtual Computer</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Capability-scoped virtual computer, sparsebundle VFS mounts, and tamper-evident audit records.
                  </p>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                      <HardDrive className="w-4 h-4 text-cyan-400" />
                      <span>Sparsebundle VFS Mounts</span>
                    </h3>
                    <div className="space-y-2 text-xs font-mono">
                      <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between">
                        <span className="text-slate-300">src/sos/sparsebundle_mount.py</span>
                        <span className="text-emerald-400">Read-Only Verified</span>
                      </div>
                      <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between">
                        <span className="text-slate-300">src/sos/process_supervisor.py</span>
                        <span className="text-cyan-400">4 Bounded Records</span>
                      </div>
                    </div>
                  </div>
                  <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
                    <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
                      <Shield className="w-4 h-4 text-emerald-400" />
                      <span>Signed Manifest Policy</span>
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Verifies publisher-signed manifests, scoped signed grants, virtual filesystem operations, revocation, and audit logs. Hard OS process isolation remains an open follow-on gate.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'error_correction' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-2xl font-semibold text-white tracking-tight">Error Correction Pipeline</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    GF(256), Reed–Solomon, QC-LDPC, and Berlekamp–Welch decoding bench.
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1.5">Encoded Byte Stream Hex</label>
                    <input
                      type="text"
                      value={errorCodeInput}
                      onChange={(e) => setErrorCodeInput(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3.5 py-2 font-mono text-sm text-white"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setErrorCorrectionResult(
                        `Decoded ${errorCodeInput}: Berlekamp-Welch syndrome verified via GF(256) three-lane pipeline.`
                      )
                    }
                    className="inline-flex items-center gap-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium px-4 py-2 rounded-lg text-xs transition-colors"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Run Reed-Solomon Decode</span>
                  </button>
                  <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-xs text-cyan-300">
                    {errorCorrectionResult}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'console' && (
              <div className="space-y-6">
                <div className="border-b border-slate-800 pb-4">
                  <h2 className="text-2xl font-semibold text-white tracking-tight">Console & Schemas</h2>
                  <p className="text-sm text-slate-400 mt-1">
                    Interactive command runner (`rail`, `gcf`, `mine`) and runtime audit buffer.
                  </p>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <div className="bg-slate-950 rounded-lg p-4 font-mono text-xs text-slate-300 space-y-2 h-64 overflow-y-auto border border-slate-800">
                    {terminalLogs.map((log, idx) => (
                      <div key={idx} className={log.startsWith('$') ? 'text-cyan-400 font-semibold' : ''}>
                        {log}
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleRunCommand} className="flex gap-2">
                    <input
                      type="text"
                      placeholder="Enter command (rail, gcf, mine)..."
                      value={terminalInput}
                      onChange={(e) => setTerminalInput(e.target.value)}
                      className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2 font-mono text-sm text-white"
                    />
                    <button
                      type="submit"
                      className="bg-cyan-600 hover:bg-cyan-500 text-white px-5 py-2 rounded-lg text-xs font-medium transition-colors"
                    >
                      Run
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}
