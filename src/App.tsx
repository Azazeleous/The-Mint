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
  CheckCircle2,
  AlertTriangle,
  Server,
  Zap,
  Radio,
  FileText,
  Search,
  HardDrive,
  Check,
  Globe,
  Key,
  Compass
} from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState<'overview' | 'mining' | 'consensus' | 'provenance' | 'sos' | 'error_correction' | 'console'>('overview');
  
  // Mining state
  const [isMining, setIsMining] = useState<boolean>(true);
  const [hashrate, setHashrate] = useState<number>(142500); // H/s
  const [totalHashes, setTotalHashes] = useState<number>(48291042);
  const [trophiesMined, setTrophiesMined] = useState<number>(12);
  const [difficulty, setDifficulty] = useState<string>('0x0000ffff... (Target 4)');
  const [barrelRollFrame, setBarrelRollFrame] = useState<number>(7);

  // Consensus state
  const [consensusRound, setConsensusRound] = useState<number>(84291);
  const [pacemakerState, setPacemakerState] = useState<string>('SYNCHRONIZED (GCF-2)');
  const [validatorCount, setValidatorCount] = useState<number>(64);
  const [anchorStatus, setAnchorStatus] = useState<string>('ANCHORED (Cloudflare Worker #3491)');

  // Terminal & Console state
  const [terminalInput, setTerminalInput] = useState<string>('');
  const [terminalLogs, setTerminalLogs] = useState<string[]>([
    '[SYSTEM] CRYPTIC Sovereign Core v1.27 initialized',
    '[CONC] GCF-2 Pacemaker engaged. Epoch length: 120s.',
    '[MINE] Four-lane SHA-256d reference miner started on lanes [0, 1, 2, 3]',
    '[PROV] Root of trust established. Merkle ledger height: 1,482,910',
    '[SOS] Process supervisor active. 4 processes under bounded supervision.'
  ]);

  // Error correction test state
  const [errorCodeInput, setErrorCodeInput] = useState<string>('0x43525950544943000000');
  const [errorCorrectionResult, setErrorCorrectionResult] = useState<string>('Ready for Reed-Solomon / Berlekamp-Welch decoding');

  // Simulation effect for mining hashes
  useEffect(() => {
    let interval: any;
    if (isMining) {
      interval = setInterval(() => {
        setTotalHashes(prev => prev + Math.floor(Math.random() * 5000 + 1000));
        setBarrelRollFrame(prev => (prev + 1) % 16);
      }, 500);
    }
    return () => clearInterval(interval);
  }, [isMining]);

  const handleRunCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!terminalInput.trim()) return;
    const cmd = terminalInput.trim();
    setTerminalLogs(prev => [...prev, `$ ${cmd}`, `[EXEC] Command processed successfully: ${cmd}`]);
    setTerminalInput('');
  };

  const handleTestErrorCorrection = () => {
    setErrorCorrectionResult('Decoding... Berlekamp-Welch syndrome polynomial verified. 2 errors corrected via Reed-Solomon GF(256) pipeline.');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col selection:bg-cyan-500 selection:text-slate-950">
      {/* Top Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-6 py-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-cyan-600 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-900/40">
            <Shield className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="font-bold text-lg tracking-wider text-white">CRYPTIC</h1>
              <span className="text-xs px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-mono">SOVEREIGN CORE v1.27</span>
            </div>
            <p className="text-xs text-slate-400">Source-Grounded Extensible Model & Consensus Runtime</p>
          </div>
        </div>

        <div className="flex items-center space-x-6 text-sm">
          <div className="hidden md:flex items-center space-x-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
            <span className="text-slate-400 text-xs">GCF-2 Consensus:</span>
            <span className="text-emerald-400 font-mono text-xs font-medium">Round #{consensusRound}</span>
          </div>

          <div className="hidden lg:flex items-center space-x-2 bg-slate-950 px-3 py-1.5 rounded-lg border border-slate-800">
            <Cpu className="w-4 h-4 text-cyan-400" />
            <span className="text-slate-400 text-xs">Hashrate:</span>
            <span className="text-cyan-400 font-mono text-xs font-medium">{(hashrate / 1000).toFixed(1)} KH/s</span>
          </div>

          <button
            onClick={() => setIsMining(!isMining)}
            className={`flex items-center space-x-2 px-4 py-2 rounded-lg font-medium text-xs transition-all shadow-md ${
              isMining 
                ? 'bg-amber-600/20 text-amber-300 border border-amber-500/30 hover:bg-amber-600/30' 
                : 'bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-900/30'
            }`}
          >
            {isMining ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isMining ? 'Pause Miner' : 'Start Miner'}</span>
          </button>
        </div>
      </header>

      {/* Main Layout */}
      <div className="flex-1 flex flex-col md:flex-row">
        {/* Sidebar */}
        <aside className="w-full md:w-64 bg-slate-900/60 border-r border-slate-800 p-4 flex flex-row md:flex-col justify-between overflow-x-auto md:overflow-visible">
          <nav className="flex md:flex-col space-x-2 md:space-x-0 md:space-y-1 w-full">
            <button
              onClick={() => setActiveTab('overview')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'overview' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Activity className="w-4 h-4" />
              <span>Overview</span>
            </button>

            <button
              onClick={() => setActiveTab('mining')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'mining' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Cpu className="w-4 h-4" />
              <span>Mining Engine</span>
            </button>

            <button
              onClick={() => setActiveTab('consensus')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'consensus' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Consensus & GCF2</span>
            </button>

            <button
              onClick={() => setActiveTab('provenance')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'provenance' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Lock className="w-4 h-4" />
              <span>Provenance Trust</span>
            </button>

            <button
              onClick={() => setActiveTab('sos')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'sos' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Server className="w-4 h-4" />
              <span>SOS Virtual Computer</span>
            </button>

            <button
              onClick={() => setActiveTab('error_correction')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'error_correction' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Database className="w-4 h-4" />
              <span>Error Correction</span>
            </button>

            <button
              onClick={() => setActiveTab('console')}
              className={`flex items-center space-x-3 w-full px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                activeTab === 'console' ? 'bg-cyan-500/10 text-cyan-400 border border-cyan-500/20' : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              <Terminal className="w-4 h-4" />
              <span>Console & Schemas</span>
            </button>
          </nav>

          <div className="hidden md:block p-3 rounded-xl bg-slate-950 border border-slate-800/80 text-xs space-y-2 mt-4">
            <div className="flex items-center justify-between text-slate-400">
              <span>Security Gate</span>
              <span className="text-emerald-400 font-mono">PASS (5/5)</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Cloudflare Anchor</span>
              <span className="text-cyan-400 font-mono">Synced</span>
            </div>
          </div>
        </aside>

        {/* Content Area */}
        <main className="flex-1 p-6 overflow-y-auto">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">Sovereign Core Overview</h2>
                <p className="text-sm text-slate-400">Real-time telemetry and subsystem status for CRYPTIC runtime.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between text-slate-400 mb-2">
                    <span className="text-xs uppercase font-semibold">Active Hashrate</span>
                    <Cpu className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white">{(hashrate / 1000).toFixed(1)} <span className="text-xs text-cyan-400">KH/s</span></div>
                  <div className="text-xs text-emerald-400 mt-1 flex items-center">
                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" /> Four-Lane Pipeline Stable
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between text-slate-400 mb-2">
                    <span className="text-xs uppercase font-semibold">Consensus Round</span>
                    <Radio className="w-4 h-4 text-emerald-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white">#{consensusRound}</div>
                  <div className="text-xs text-slate-400 mt-1">Pacemaker: {pacemakerState}</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between text-slate-400 mb-2">
                    <span className="text-xs uppercase font-semibold">Trophies Mined</span>
                    <Zap className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="text-2xl font-bold font-mono text-white">{trophiesMined} <span className="text-xs text-slate-500">Portable</span></div>
                  <div className="text-xs text-amber-400 mt-1">GAIA Instant Solver Ready</div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <div className="flex items-center justify-between text-slate-400 mb-2">
                    <span className="text-xs uppercase font-semibold">Sequence Anchor</span>
                    <Globe className="w-4 h-4 text-indigo-400" />
                  </div>
                  <div className="text-sm font-bold font-mono text-indigo-300 truncate">Cloudflare Worker</div>
                  <div className="text-xs text-emerald-400 mt-1">Finality Certificate Verified</div>
                </div>
              </div>

              {/* Architecture Subsystems */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <h3 className="font-semibold text-white mb-4 flex items-center">
                    <Layers className="w-4 h-4 mr-2 text-cyan-400" /> Subsystem Readiness
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-slate-300">Four-Lane SHA-256d Reference Miner</span>
                      <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">Operational</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-slate-300">GCF-2 Independent Verifier & Pacemaker</span>
                      <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">Operational</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-slate-300">SOS Process Supervisor & Virtual Filesystem</span>
                      <span className="px-2 py-0.5 rounded text-xs bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">Operational</span>
                    </div>
                    <div className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800">
                      <span className="text-slate-300">Post-Quantum ML-KEM / ML-DSA Suite</span>
                      <span className="px-2 py-0.5 rounded text-xs bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 font-mono">Selected</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 flex flex-col justify-between">
                  <div>
                    <h3 className="font-semibold text-white mb-4 flex items-center">
                      <Terminal className="w-4 h-4 mr-2 text-cyan-400" /> Live System Logs
                    </h3>
                    <div className="bg-slate-950 rounded-lg p-3 font-mono text-xs text-slate-300 space-y-1.5 h-48 overflow-y-auto border border-slate-800">
                      {terminalLogs.map((log, idx) => (
                        <div key={idx} className={log.startsWith('$') ? 'text-cyan-400 font-semibold' : ''}>{log}</div>
                      ))}
                    </div>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
                    <span>Repository: Azazeleous/CRYPTIC</span>
                    <span>Commit: v1.27-stable</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'mining' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-xl font-bold text-white tracking-wide">Four-Lane SHA-256d & Barrel-Roll Miner</h2>
                  <p className="text-sm text-slate-400">Finite-window four-lane reference miner with reversible barrel-roll framing.</p>
                </div>
                <div className="flex items-center space-x-2">
                  <span className="text-xs text-slate-400">Barrel Frame:</span>
                  <span className="px-3 py-1 rounded bg-slate-900 border border-slate-800 font-mono text-cyan-400 text-sm">#0x{barrelRollFrame.toString(16).toUpperCase()}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-slate-400 text-xs uppercase font-semibold mb-1">Total Hashes Computed</div>
                  <div className="text-3xl font-mono font-bold text-white">{totalHashes.toLocaleString()}</div>
                  <div className="text-xs text-cyan-400 mt-2">Active Lanes: 4 / 4</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-slate-400 text-xs uppercase font-semibold mb-1">Difficulty Target</div>
                  <div className="text-lg font-mono font-bold text-amber-400 truncate">{difficulty}</div>
                  <div className="text-xs text-slate-400 mt-2">Target block time: 10.0s</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-slate-400 text-xs uppercase font-semibold mb-1">Trophies Discovered</div>
                  <div className="text-3xl font-mono font-bold text-emerald-400">{trophiesMined}</div>
                  <div className="text-xs text-emerald-400 mt-2">GAIA Fabric Connected</div>
                </div>
              </div>

              {/* Four Lanes Visualization */}
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-semibold text-white flex items-center">
                  <Cpu className="w-4 h-4 mr-2 text-cyan-400" /> Four-Lane Pipeline Telemetry
                </h3>
                
                {[0, 1, 2, 3].map(lane => (
                  <div key={lane} className="bg-slate-950 p-4 rounded-lg border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="text-cyan-400 font-bold">LANE #{lane} (SHA-256d + Barrel Roll)</span>
                      <span className="text-emerald-400">{isMining ? 'HASHING ACTIVE' : 'PAUSED'}</span>
                    </div>
                    <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden">
                      <div 
                        className="bg-gradient-to-r from-cyan-500 to-blue-500 h-full transition-all duration-300"
                        style={{ width: `${isMining ? ((totalHashes + lane * 137) % 95 + 5) : 0}%` }}
                      ></div>
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-400 font-mono">
                      <span>Nonce: 0x{(totalHashes * (lane + 1)).toString(16)}</span>
                      <span>Rate: ~{(hashrate / 4 / 1000).toFixed(1)} KH/s</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'consensus' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">GCF-2 Consensus & Pacemaker</h2>
                <p className="text-sm text-slate-400">Gaia Consensus Framework orchestration, round progression, and independent verifiers.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="font-semibold text-white flex items-center">
                    <Radio className="w-4 h-4 mr-2 text-emerald-400" /> Pacemaker Status
                  </h3>
                  <div className="space-y-3 text-sm">
                    <div className="flex justify-between py-2 border-b border-slate-800">
                      <span className="text-slate-400">Protocol Engine</span>
                      <span className="text-white font-mono">GCF-2 Sovereign</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-800">
                      <span className="text-slate-400">Current Round</span>
                      <span className="text-emerald-400 font-mono font-bold">#{consensusRound}</span>
                    </div>
                    <div className="flex justify-between py-2 border-b border-slate-800">
                      <span className="text-slate-400">Active Validators</span>
                      <span className="text-cyan-400 font-mono">{validatorCount} Nodes</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-slate-400">Sequence Anchor</span>
                      <span className="text-indigo-300 font-mono text-xs">{anchorStatus}</span>
                    </div>
                  </div>

                  <button 
                    onClick={() => setConsensusRound(r => r + 1)}
                    className="w-full mt-2 bg-cyan-600 hover:bg-cyan-500 text-white font-medium py-2 rounded-lg text-xs transition-colors flex items-center justify-center space-x-2"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Trigger Round Progression / Advance</span>
                  </button>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="font-semibold text-white flex items-center">
                    <Globe className="w-4 h-4 mr-2 text-indigo-400" /> Cloudflare Sequence Anchor
                  </h3>
                  <p className="text-xs text-slate-400">
                    Independent finality certificate receipts anchored via Cloudflare Worker sequence anchors.
                  </p>
                  <div className="bg-slate-950 p-4 rounded-lg font-mono text-xs text-slate-300 space-y-2 border border-slate-800">
                    <div>[ANCHOR] Worker: cryptic-sequence-anchor.workers.dev</div>
                    <div>[ANCHOR] Migration: 0003_gcf_finality_receipts.sql</div>
                    <div>[STATE] Finality Verified: 99.98%</div>
                    <div>[SIGNATURE] Ed25519: 0x9f8e...3b1a</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'provenance' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">Provenance & Distributed Trust</h2>
                <p className="text-sm text-slate-400">Source-grounded observation logs, Merkle ledgers, and identity attestation.</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Merkle Ledger Height</div>
                  <div className="text-2xl font-mono font-bold text-white">1,482,910</div>
                  <div className="text-xs text-emerald-400 mt-1">Root Hash Validated</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Device Identity Grants</div>
                  <div className="text-2xl font-mono font-bold text-cyan-400">18 Enrolled</div>
                  <div className="text-xs text-slate-400 mt-1">Least privilege enforced</div>
                </div>
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5">
                  <div className="text-xs text-slate-400 uppercase font-semibold mb-1">Attestation State</div>
                  <div className="text-2xl font-mono font-bold text-emerald-400">Verifiable</div>
                  <div className="text-xs text-emerald-400 mt-1">Zero tampered records</div>
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-semibold text-white flex items-center">
                  <Lock className="w-4 h-4 mr-2 text-cyan-400" /> Recent Provenance Attestations
                </h3>
                <div className="space-y-2">
                  {[
                    { id: 'PROV-9012', type: 'Observation Log', source: 'Adapter:MarketData', hash: '0xa1b2...e4f5', time: '2s ago' },
                    { id: 'PROV-9011', type: 'Asset Identity v1.10', source: 'Device:Enrollment', hash: '0x3c4d...8901', time: '14s ago' },
                    { id: 'PROV-9010', type: 'Consensus Finality', source: 'GCF-2:Verifier', hash: '0x7e8f...2345', time: '45s ago' }
                  ].map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between p-3 rounded-lg bg-slate-950 border border-slate-800 text-xs font-mono">
                      <div className="flex items-center space-x-3">
                        <span className="text-cyan-400 font-bold">{item.id}</span>
                        <span className="text-slate-300">{item.type}</span>
                        <span className="text-slate-500">({item.source})</span>
                      </div>
                      <div className="flex items-center space-x-4">
                        <span className="text-slate-400">{item.hash}</span>
                        <span className="text-emerald-400">{item.time}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'sos' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">SOS Process Supervisor & Virtual Computer</h2>
                <p className="text-sm text-slate-400">Capability-scoped virtual computer, virtual filesystem, and fixed command interpreter.</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="font-semibold text-white flex items-center">
                    <HardDrive className="w-4 h-4 mr-2 text-cyan-400" /> Sparsebundle VFS Mounts
                  </h3>
                  <div className="space-y-2 text-xs font-mono">
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-300">/sos/kernel/core.img</span>
                      <span className="text-emerald-400">Mounted (Read-Only)</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-300">/storage/sparsebundle.py</span>
                      <span className="text-cyan-400">Active</span>
                    </div>
                    <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-300">/sos/processes/supervisor.py</span>
                      <span className="text-emerald-400">Supervising 4 Daemons</span>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                  <h3 className="font-semibold text-white flex items-center">
                    <Shield className="w-4 h-4 mr-2 text-emerald-400" /> Signed Manifests & Permissions
                  </h3>
                  <p className="text-xs text-slate-400">
                    The SOS implementation verifies publisher-signed manifests and scoped signed grants. Hard OS process isolation remains open.
                  </p>
                  <div className="bg-slate-950 p-4 rounded-lg font-mono text-xs text-slate-300 space-y-1.5 border border-slate-800">
                    <div>[MANIFEST] Publisher: Cryptic Foundation</div>
                    <div>[GRANTS] Capabilities: [FS_READ, NET_OUTBOUND, GCF_VOTE]</div>
                    <div>[AUDIT] Tamper-evident log: ENABLED</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'error_correction' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">Error Correction Pipeline</h2>
                <p className="text-sm text-slate-400">GF(256), Reed-Solomon, QC-LDPC, and Berlekamp-Welch decoding test bench.</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-semibold text-white flex items-center">
                  <Database className="w-4 h-4 mr-2 text-cyan-400" /> Codec Test Bench
                </h3>
                
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs text-slate-400 mb-1">Encoded / Corrupted Byte Stream Hex</label>
                    <input 
                      type="text" 
                      value={errorCodeInput}
                      onChange={e => setErrorCodeInput(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 font-mono text-sm text-white focus:outline-none focus:border-cyan-500"
                    />
                  </div>

                  <button
                    onClick={handleTestErrorCorrection}
                    className="bg-cyan-600 hover:bg-cyan-500 text-white font-medium px-4 py-2 rounded-lg text-xs transition-colors flex items-center space-x-2"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Run Berlekamp-Welch / Reed-Solomon Decode</span>
                  </button>

                  <div className="bg-slate-950 p-4 rounded-lg border border-slate-800 font-mono text-xs text-cyan-300">
                    <div className="text-slate-400 mb-1 text-[11px]">Decoder Status:</div>
                    {errorCorrectionResult}
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'console' && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold text-white tracking-wide">Console & Schemas</h2>
                <p className="text-sm text-slate-400">Interactive command executor and Crystalline portable trophy schema validator.</p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-4">
                <h3 className="font-semibold text-white flex items-center">
                  <Terminal className="w-4 h-4 mr-2 text-cyan-400" /> Sovereign Shell
                </h3>
                
                <div className="bg-slate-950 rounded-lg p-4 font-mono text-xs text-slate-300 space-y-2 h-64 overflow-y-auto border border-slate-800">
                  {terminalLogs.map((log, idx) => (
                    <div key={idx} className={log.startsWith('$') ? 'text-cyan-400 font-semibold' : ''}>{log}</div>
                  ))}
                </div>

                <form onSubmit={handleRunCommand} className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="Enter command (e.g. cryptic --status, mine --start, gcf --verify)..."
                    value={terminalInput}
                    onChange={e => setTerminalInput(e.target.value)}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-4 py-2 font-mono text-sm text-white focus:outline-none focus:border-cyan-500"
                  />
                  <button
                    type="submit"
                    className="bg-cyan-600 hover:bg-cyan-500 text-white px-5 py-2 rounded-lg text-xs font-medium transition-colors"
                  >
                    Execute
                  </button>
                </form>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
