import React, { useMemo, useState } from 'react';
import { buildOsmosisBundle, type OsmosisBundle, type OsmosisInsightCard } from '../engines/osmosis';

export default function OsmosisInsightPanel() {
  const [repository,setRepository]=useState('Azazeleous/CRYPTIC + Azazeleous/The-Mint');
  const [ref,setRef]=useState('osmosis/beta-0.1.0');
  const [bundle,setBundle]=useState<OsmosisBundle|null>(null);
  const [selectedId,setSelectedId]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const selected=useMemo(()=>bundle?.cards.find(card=>card.card_id===selectedId)??bundle?.cards[0]??null,[bundle,selectedId]);

  const ingestFiles=async(event:React.ChangeEvent<HTMLInputElement>)=>{
    const files=Array.from(event.target.files||[]);
    if(!files.length)return;
    setBusy(true);setError('');
    try{
      const inputs=await Promise.all(files.slice(0,40).map(async file=>({
        path:file.webkitRelativePath||file.name,content:await file.text(),repository,ref,retrievedAt:new Date().toISOString(),
      })));
      const next=await buildOsmosisBundle(inputs);
      setBundle(next);setSelectedId(next.cards[0]?.card_id||'');
    }catch(err){setError(err instanceof Error?err.message:'ingestion_failed');}
    finally{setBusy(false);event.target.value='';}
  };
  const downloadBundle=()=>{
    if(!bundle)return;
    const blob=new Blob([JSON.stringify(bundle,null,2)],{type:'application/json'});
    const url=URL.createObjectURL(blob);
    const anchor=document.createElement('a');anchor.href=url;anchor.download='OSMOSIS_BUNDLE_V0.1.0_BETA.json';
    document.body.appendChild(anchor);anchor.click();anchor.remove();URL.revokeObjectURL(url);
  };
  const copySnippet=async(card:OsmosisInsightCard)=>{
    try{await navigator.clipboard.writeText(card.snippet);}catch{setError('clipboard_unavailable');}
  };

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-4">
      <div><h2 className="text-2xl font-semibold text-white tracking-tight">◈ OSMOSIS Insight Network</h2>
        <p className="mt-1 text-sm text-slate-400">Source-preserving forensic ingestion, commonality mapping, and review-only optimization cards.</p></div>
      <span className="rounded-md border border-cyan-900 px-3 py-1.5 text-xs font-mono text-cyan-300">0.1.0-beta.1 · READ ONLY</span>
    </div>
    <section className="space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-5">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <label className="block text-xs text-slate-400">Source repository / project
          <input value={repository} onChange={e=>setRepository(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white" />
        </label>
        <label className="block text-xs text-slate-400">Source ref / branch
          <input value={ref} onChange={e=>setRef(e.target.value)} className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-white" />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-cyan-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-400">
          <span>{busy?'Ingesting…':'Ingest source files'}</span>
          <input type="file" multiple disabled={busy} onChange={ingestFiles} accept=".ts,.tsx,.js,.jsx,.mjs,.py,.go,.rs,.c,.h,.cpp,.hpp,.java,.json,.yaml,.yml,.toml,.sql,.html,.css,.md,.txt" className="sr-only" />
        </label>
        <button type="button" onClick={downloadBundle} disabled={!bundle} className="rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 disabled:opacity-40">Export evidence bundle</button>
        <span className="text-xs text-slate-500">Up to 40 text files · 1 MiB per file · no remote fetch</span>
      </div>
      {error&&<p role="alert" className="text-xs text-rose-300">{error}</p>}
      <p className="text-xs leading-relaxed text-slate-500">Import exported source files from Google AI Studio or GitHub. This panel does not sign in to third-party sites, transmit credentials, execute snippets, or initiate payment actions.</p>
    </section>
    {bundle&&<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[['Source files',bundle.source_count],['Insight cards',bundle.card_count],['Commonality links',bundle.edge_count],['Integrity',bundle.bundle_sha256.slice(0,12)+'…']].map(([label,value])=><div key={String(label)} className="rounded-xl border border-slate-800 bg-slate-900 p-4"><div className="text-xs text-slate-400">{label}</div><div className="mt-1 break-all font-mono text-lg text-white">{value}</div></div>)}
      </div>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(260px,0.8fr)_minmax(0,1.6fr)]">
        <section className="rounded-xl border border-slate-800 bg-slate-900 p-4"><h3 className="mb-3 text-sm font-semibold text-white">Evidence-linked cards</h3><div className="space-y-2">
          {bundle.cards.map(card=><button key={card.card_id} type="button" onClick={()=>setSelectedId(card.card_id)} className={'w-full rounded-lg border p-3 text-left '+(selected?.card_id===card.card_id?'border-cyan-700 bg-cyan-950/30':'border-slate-800 bg-slate-950')}>
            <div className="text-xs font-semibold text-slate-100">{card.title}</div><div className="mt-1 break-all text-[10px] text-slate-500">{card.source.path}</div><div className="mt-2 text-[10px] font-mono text-cyan-300">{card.status} / {card.verification_status}</div>
          </button>)}
        </div></section>
        {selected&&<section className="min-w-0 space-y-4 rounded-xl border border-slate-800 bg-slate-900 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-800 pb-3"><div><h3 className="text-base font-semibold text-white">{selected.title}</h3><p className="mt-1 break-all text-[10px] text-slate-500">{selected.source.repository} · {selected.source.ref} · {selected.source.path}</p></div>
            <button type="button" onClick={()=>void copySnippet(selected)} className="rounded-md border border-slate-700 px-3 py-1.5 text-xs text-slate-200">Copy snippet</button></div>
          <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2"><div className="rounded-lg bg-slate-950 p-3"><div className="text-slate-500">SHA-256 source digest</div><div className="mt-1 break-all font-mono text-cyan-300">{selected.content_sha256}</div></div><div className="rounded-lg bg-slate-950 p-3"><div className="text-slate-500">Execution policy</div><div className="mt-1 font-mono text-amber-300">{selected.execution_policy}</div></div></div>
          <div><h4 className="mb-2 text-xs font-semibold text-slate-300">Optimization review</h4><ul className="list-disc space-y-1 pl-5 text-xs text-slate-400">{selected.optimization_context.map(item=><li key={item}>{item}</li>)}{selected.findings.map(finding=><li key={finding.code} className="text-amber-300">{finding.code}: {finding.note}</li>)}</ul></div>
          <div><h4 className="mb-2 text-xs font-semibold text-slate-300">Snippet (never auto-executed)</h4><pre className="max-h-[460px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed text-slate-200"><code>{selected.snippet}</code></pre>{selected.snippet_truncated&&<p className="mt-1 text-[10px] text-amber-300">Preview truncated; source digest covers the complete imported file.</p>}</div>
        </section>}
      </div>
      <section className="rounded-xl border border-slate-800 bg-slate-900 p-4"><h3 className="mb-3 text-sm font-semibold text-white">Commonality graph</h3>
        {bundle.edges.length?<div className="grid grid-cols-1 gap-2 md:grid-cols-2">{bundle.edges.map(edge=><div key={edge.edge_id} className="rounded-lg border border-slate-800 bg-slate-950 p-3"><div className="text-xs text-cyan-300">{edge.relation}: {edge.value}</div><div className="mt-1 text-[10px] text-slate-500">{edge.card_ids.length} linked cards · candidate relationship</div></div>)}</div>:<p className="text-xs text-slate-500">No explicit shared symbols, schemas, or API routes were found in this import batch.</p>}
      </section>
    </>}
    <section className="rounded-xl border border-amber-900/60 bg-amber-950/20 p-4"><h3 className="text-xs font-semibold text-amber-200">Forensic promotion gate</h3><p className="mt-1 text-xs leading-relaxed text-amber-100/70">Imported material is observed, not trusted. Verify source identity, signatures, tests, dependency boundaries, and runtime behavior before promotion. Search-result snippets and AI-generated summaries are not proof.</p></section>
  </div>;
}
