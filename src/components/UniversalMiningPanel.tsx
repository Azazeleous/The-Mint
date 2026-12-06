import React, { useState, useMemo } from 'react';
import { Play, ShieldAlert, Link2, Database } from 'lucide-react';
import {
  UNIVERSAL_MINING_DOMAINS,
  UniversalMiningEngine,
  createDefaultUniversalSources,
  type DiscoveryBatch,
  type DiscoveryRecord,
  type UniversalDomain,
} from '../engines/universalMining';

export default function UniversalMiningPanel() {
  const [selectedDomain, setSelectedDomain] = useState<UniversalDomain | 'all'>('all');
  const [topicQuery, setTopicQuery] = useState('Riemannian geometry');
  const [injectSecretTest, setInjectSecretTest] = useState(true);
  const [receiptSinkLog, setReceiptSinkLog] = useState<DiscoveryRecord[]>([]);
  const [batches, setBatches] = useState<DiscoveryBatch[]>(() => {
    const log: DiscoveryRecord[] = [];
    const engine = new UniversalMiningEngine({
      receiptSink: (rec) => {
        log.push(rec);
        return true;
      },
    });
    createDefaultUniversalSources(true).forEach((src) => engine.registerSource(src));
    return UNIVERSAL_MINING_DOMAINS.map((d) => engine.run(d, { query: { topic: 'Riemannian geometry' }, limit: 100 }));
  });

  const handleRunDiscovery = () => {
    const newReceipts: DiscoveryRecord[] = [];
    const engine = new UniversalMiningEngine({
      receiptSink: (rec) => {
        newReceipts.push(rec);
        return true;
      },
    });
    createDefaultUniversalSources(injectSecretTest).forEach((src) => engine.registerSource(src));

    const targetDomains: UniversalDomain[] =
      selectedDomain === 'all' ? [...UNIVERSAL_MINING_DOMAINS] : [selectedDomain];
    const nextBatches = targetDomains.map((d) =>
      engine.run(d, { query: { topic: topicQuery }, limit: 100 })
    );
    setBatches(nextBatches);
    setReceiptSinkLog((prev) => [...newReceipts, ...prev].slice(0, 60));
  };

  const totals = useMemo(() => {
    const records = batches.flatMap((b) => b.records);
    const correlations = batches.flatMap((b) => b.correlations);
    const errors = batches.flatMap((b) => b.errors);
    return { records, correlations, errors };
  }, [batches]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h2 className="text-2xl font-semibold text-white tracking-tight">Universal Mining Engine</h2>
          <p className="text-sm text-slate-400 mt-1">
            Six-domain bounded read-only discovery coordinator with secret-field rejection, duplicate observation preservation, and SHA-256 correlation hashing.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRunDiscovery}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-cyan-500 hover:bg-cyan-400 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          <span>Run Discovery Batch</span>
        </button>
      </div>

      {/* Controls */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-wrap items-end gap-4">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs text-slate-400 mb-1.5">Domain Filter</label>
          <div className="flex flex-wrap gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setSelectedDomain('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                selectedDomain === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              All 6 Domains
            </button>
            {UNIVERSAL_MINING_DOMAINS.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setSelectedDomain(d)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                  selectedDomain === d ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {d.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        <div className="min-w-[200px]">
          <label htmlFor="um-topic" className="block text-xs text-slate-400 mb-1.5">Knowledge Query Topic</label>
          <input
            id="um-topic"
            type="text"
            value={topicQuery}
            onChange={(e) => setTopicQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-500"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer pb-2">
          <input
            type="checkbox"
            checked={injectSecretTest}
            onChange={(e) => setInjectSecretTest(e.target.checked)}
            className="rounded border-slate-700 bg-slate-950 text-cyan-500"
          />
          <span>Test secret-field rejection gate</span>
        </label>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Observed Records</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-white mt-1">{totals.records.length}</div>
          <div className="text-xs text-slate-500 mt-1">Status: observed (never auto-verified)</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Hashed Correlation Edges</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-cyan-400 mt-1">{totals.correlations.length}</div>
          <div className="text-xs text-slate-500 mt-1">Matched values hashed with SHA-256</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Rejected / Isolated Errors</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-amber-400 mt-1">{totals.errors.length}</div>
          <div className="text-xs text-slate-500 mt-1">Secret-bearing records fail closed</div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
          <div className="text-xs text-slate-400">Receipt Sink Total</div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-emerald-400 mt-1">
            {receiptSinkLog.length || totals.records.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Injected append-only persistence</div>
        </div>
      </div>

      {/* Observations Table */}
      <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2">
            <Database className="w-4 h-4 text-cyan-400" />
            <span>Normalized Observations</span>
          </h3>
          <span className="text-xs font-mono text-slate-400">schema: cryptic.universal-mining.v1</span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400">
                <th className="py-2 pr-4 font-medium">Domain</th>
                <th className="py-2 pr-4 font-medium">Source Adapter</th>
                <th className="py-2 pr-4 font-medium">Observation ID</th>
                <th className="py-2 pr-4 font-medium">Artifact ID</th>
                <th className="py-2 font-medium">Normalized Payload</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 font-mono">
              {totals.records.map((rec) => (
                <tr key={rec.observation_id} className="hover:bg-slate-800/30">
                  <td className="py-2.5 pr-4 text-cyan-400 whitespace-nowrap">{rec.domain}</td>
                  <td className="py-2.5 pr-4 text-slate-300 whitespace-nowrap">{rec.source_id}</td>
                  <td className="py-2.5 pr-4 text-slate-400">{rec.observation_id.slice(0, 14)}…</td>
                  <td className="py-2.5 pr-4 text-slate-400">{rec.artifact_id.slice(0, 14)}…</td>
                  <td className="py-2.5 text-slate-300 max-w-md truncate">{JSON.stringify(rec.payload)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Correlations & Rejected Secret Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <Link2 className="w-4 h-4 text-cyan-400" />
            <span>Hashed Correlation Edges</span>
          </h3>
          {totals.correlations.length === 0 ? (
            <p className="text-xs text-slate-500">No shared correlation fields detected in this batch.</p>
          ) : (
            <div className="space-y-2.5 font-mono text-xs">
              {totals.correlations.map((edge) => (
                <div key={edge.relation_id} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-1">
                  <div className="flex justify-between text-slate-300">
                    <span className="text-cyan-400">field: {edge.field}</span>
                    <span className="text-slate-500">{edge.observation_ids.length} observations</span>
                  </div>
                  <div className="text-slate-400 break-all">value_sha256: {edge.value_sha256}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-base font-semibold text-white flex items-center gap-2 border-b border-slate-800 pb-3">
            <ShieldAlert className="w-4 h-4 text-amber-400" />
            <span>Fail-Closed Isolation & Rejection Log</span>
          </h3>
          {totals.errors.length === 0 ? (
            <p className="text-xs text-slate-500">No rejected items or adapter faults in this run.</p>
          ) : (
            <div className="space-y-2 font-mono text-xs">
              {totals.errors.map((err, idx) => (
                <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-3 flex justify-between items-center">
                  <span className="text-amber-400">{err.code}</span>
                  <span className="text-slate-400">
                    {err.source_id}
                    {err.item !== undefined ? ` · item #${err.item}` : ''}
                  </span>
                </div>
              ))}
              <p className="text-xs font-sans text-slate-400 pt-1">
                Secret values are dropped prior to serialization and never copied into error payloads.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
