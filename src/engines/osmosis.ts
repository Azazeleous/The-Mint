/** OSMOSIS v0.1.0-beta.1: offline, provenance-first source-to-insight cards. */
export const OSmosisCardSchema = 'cryptic.osmosis.insight-card.v1' as const;
export const OSmosisBundleSchema = 'cryptic.osmosis.bundle.v1' as const;
export interface OsmosisSourceInput { path: string; content: string; repository?: string; ref?: string; sourceUrl?: string; retrievedAt?: string; }
export interface OsmosisEvidence { source_id: string; repository: string; ref: string; path: string; source_url: string; retrieved_at: string; content_sha256: string; evidence_status: 'observed'; }
export interface OsmosisFinding { code: string; severity: 'review'; note: string; }
export interface OsmosisInsightCard {
  schema: typeof OSmosisCardSchema; card_id: string; title: string; kind: 'code' | 'document'; language: string;
  status: 'observed'; verification_status: 'not_verified'; execution_policy: 'disabled_until_reviewed';
  source: OsmosisEvidence; content_sha256: string; symbols: string[]; schema_refs: string[]; api_routes: string[];
  snippet: string; snippet_truncated: boolean; findings: OsmosisFinding[]; optimization_context: string[];
}
export interface OsmosisEdge { schema: 'cryptic.osmosis.commonality-edge.v1'; edge_id: string; relation: 'symbol' | 'schema' | 'api_route'; value: string; card_ids: string[]; status: 'candidate_relationship'; }
export interface OsmosisBundle {
  schema: typeof OSmosisBundleSchema; version: '0.1.0-beta.1'; created_at: string;
  source_count: number; card_count: number; edge_count: number; sources: OsmosisEvidence[];
  cards: OsmosisInsightCard[]; edges: OsmosisEdge[];
  policy: { read_only_ingestion: true; snippet_execution: false; external_payment_actions: false; verification_required_before_promotion: true; };
  bundle_sha256: string;
}
const PRIVATE_KEY = /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/i;
const SECRET = /(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|secret)\s*[:=]\s*["'](?!your[_-]|example|placeholder|<|changeme|replace[_-])[A-Za-z0-9_./+=-]{16,}["']/i;
const SYMBOLS = [
  /\b(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/g,
  /\b(?:export\s+)?class\s+([A-Za-z_$][\w$]*)/g,
  /\b(?:export\s+)?(?:interface|type|const|let|var)\s+([A-Za-z_$][\w$]*)/g,
  /^\s*(?:async\s+)?def\s+([A-Za-z_]\w*)/gm,
  /^\s*class\s+([A-Za-z_]\w*)/gm,
];
const SCHEMA = /\b(?:cryptic|ae|gaia)\.[a-z0-9_.-]+\.v\d+(?:\.\d+)?/gi;
const ROUTE = /["'](\/api\/[A-Za-z0-9_/:.-]+)["']/g;
const FINDINGS: Array<[RegExp,string,string]> = [
  [/\beval\s*\(|\bnew\s+Function\s*\(/i,'dynamic-code-execution','Review dynamic code execution.'],
  [/\binnerHTML\b|dangerouslySetInnerHTML/i,'html-injection-surface','Review HTML insertion and escaping.'],
  [/child_process|execSync|subprocess\.(run|Popen|call)/i,'shell-execution-surface','Review process invocation and isolation.'],
  [/\bfetch\s*\(|axios\.|requests\.(get|post|put|delete)/i,'network-egress-surface','Review destination allowlists and data minimization.'],
];
function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  const object = value as Record<string, unknown>;
  return '{' + Object.keys(object).sort().map((key) => JSON.stringify(key) + ':' + canonical(object[key])).join(',') + '}';
}
async function digest(value: string): Promise<string> {
  const result = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(result), (byte) => byte.toString(16).padStart(2,'0')).join('');
}
function language(path: string): string {
  const ext = path.split('.').pop()?.toLowerCase() || '';
  const map: Record<string,string> = {py:'python',ts:'typescript',tsx:'tsx',js:'javascript',jsx:'jsx',mjs:'javascript',go:'go',rs:'rust',c:'c',h:'c',cpp:'cpp',hpp:'cpp',java:'java',json:'json',yaml:'yaml',yml:'yaml',toml:'toml',sql:'sql',html:'html',css:'css',md:'markdown',txt:'text'};
  return map[ext] || 'text';
}
function extract(content: string, patterns: RegExp[]): string[] {
  const values = new Set<string>();
  for (const pattern of patterns) {
    pattern.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(content))) values.add(match[1] || match[0]);
  }
  return Array.from(values).sort().slice(0,500);
}
export async function buildOsmosisBundle(inputs: OsmosisSourceInput[], createdAt = new Date().toISOString()): Promise<OsmosisBundle> {
  if (!Array.isArray(inputs) || inputs.length < 1 || inputs.length > 40) throw new Error('source_count_out_of_bounds');
  const sources: OsmosisEvidence[] = [];
  const cards: OsmosisInsightCard[] = [];
  for (const input of inputs) {
    const path = input.path?.trim();
    if (!path || path.length > 2048) throw new Error('path_required_or_too_long');
    if (typeof input.content !== 'string') throw new Error('content_must_be_text');
    const byteLength = new TextEncoder().encode(input.content).length;
    if (byteLength < 1 || byteLength > 1_048_576) throw new Error('source_size_out_of_bounds');
    if (PRIVATE_KEY.test(input.content) || SECRET.test(input.content)) throw new Error('sensitive_content_rejected');
    const repository = (input.repository || '').trim();
    const ref = (input.ref || '').trim();
    const contentHash = await digest(input.content);
    const sourceId = (await digest(repository + '|' + ref + '|' + path + '|' + contentHash)).slice(0,24);
    const source: OsmosisEvidence = {
      source_id: sourceId, repository, ref, path, source_url: input.sourceUrl || '',
      retrieved_at: input.retrievedAt || createdAt, content_sha256: contentHash, evidence_status: 'observed',
    };
    sources.push(source);
    const cardId = await digest(canonical({schema:OSmosisCardSchema,source_id:sourceId,path,content_sha256:contentHash}));
    const lang = language(path);
    const findings = FINDINGS.filter(([pattern]) => pattern.test(input.content)).map(([,code,note]) => ({code,severity:'review' as const,note}));
    cards.push({
      schema: OSmosisCardSchema, card_id: cardId, title: path.split('/').pop() || path,
      kind: ['text','markdown','json','yaml','toml'].includes(lang) ? 'document' : 'code', language: lang,
      status:'observed', verification_status:'not_verified', execution_policy:'disabled_until_reviewed',
      source, content_sha256:contentHash, symbols:extract(input.content,SYMBOLS),
      schema_refs:extract(input.content,[SCHEMA]), api_routes:extract(input.content,[ROUTE]),
      snippet:input.content.slice(0,32000), snippet_truncated:input.content.length>32000, findings,
      optimization_context:[
        'Preserve the source implementation; propose additive changes only.',
        'Cite the exact evidence path and digest for every recommendation.',
        'Do not execute this snippet or treat observation as verification.',
      ],
    });
  }
  const groups = new Map<string,Set<string>>();
  for (const card of cards) {
    for (const [relation,values] of [['symbol',card.symbols],['schema',card.schema_refs],['api_route',card.api_routes]] as const) {
      for (const value of values) {
        const key = relation + '|' + value;
        if (!groups.has(key)) groups.set(key,new Set());
        groups.get(key)!.add(card.card_id);
      }
    }
  }
  const edges: OsmosisEdge[] = [];
  for (const [key,members] of Array.from(groups.entries()).sort(([a],[b])=>a.localeCompare(b))) {
    if (members.size<2) continue;
    const [relation,value] = key.split('|') as [OsmosisEdge['relation'],string];
    const card_ids = Array.from(members).sort();
    const material = {schema:'cryptic.osmosis.commonality-edge.v1' as const,relation,value,card_ids};
    edges.push({...material,edge_id:await digest(canonical(material)),status:'candidate_relationship'});
  }
  const unsigned = {
    schema:OSmosisBundleSchema,version:'0.1.0-beta.1' as const,created_at:createdAt,
    source_count:sources.length,card_count:cards.length,edge_count:edges.length,sources,cards,edges,
    policy:{read_only_ingestion:true as const,snippet_execution:false as const,external_payment_actions:false as const,verification_required_before_promotion:true as const},
  };
  return {...unsigned,bundle_sha256:await digest(canonical(unsigned))};
}
export async function verifyOsmosisBundle(bundle: OsmosisBundle): Promise<boolean> {
  if (!bundle || bundle.schema!==OSmosisBundleSchema || !/^[0-9a-f]{64}$/.test(bundle.bundle_sha256)) return false;
  const {bundle_sha256,...unsigned}=bundle;
  return (await digest(canonical(unsigned)))===bundle_sha256;
}
