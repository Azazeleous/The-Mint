/**
 * CRYPTIC Universal Mining Engine v1 (TypeScript port of src/mining/universal.py)
 * Six read-only discovery domains, secret-field rejection, duplicate observation
 * preservation, hashed correlation edges, and injected append-only receipt sink.
 */
import { sha256Hex } from './sha256';

export const UNIVERSAL_SCHEMA = 'cryptic.universal-mining.v1' as const;

export const UNIVERSAL_MINING_DOMAINS = [
  'knowledge',
  'repository',
  'data',
  'digital_asset',
  'computational',
  'infrastructure',
] as const;

export type UniversalDomain = (typeof UNIVERSAL_MINING_DOMAINS)[number];

const SOURCE_ID_RE = /^[a-z0-9][a-z0-9._-]{0,63}$/;
const SENSITIVE_FIELD_RE = /(?:private[_-]?key|mnemonic|seed[_-]?phrase|password|secret|authorization|api[_-]?key|access[_-]?token|refresh[_-]?token|credential)/i;
const CORRELATION_FIELDS = [
  'canonical_asset_id',
  'transaction_hash',
  'content_sha256',
  'repository_full_name',
  'evidence_id',
  'wallet_address',
] as const;

export interface MiningSource {
  source_id: string;
  domain: UniversalDomain;
  read_only: boolean;
  enabled: boolean;
  description: string;
  discover: (query: Record<string, unknown>, limit: number) => Record<string, unknown>[];
}

export interface DiscoveryRecord {
  schema: typeof UNIVERSAL_SCHEMA;
  observation_id: string;
  artifact_id: string;
  domain: UniversalDomain;
  source_id: string;
  observed_at: number;
  status: 'observed';
  payload_sha256: string;
  payload: Record<string, unknown>;
}

export interface CorrelationEdge {
  schema: 'cryptic.mining-correlation.v1';
  relation_id: string;
  field: string;
  value_sha256: string;
  observation_ids: string[];
}

export interface DiscoveryError {
  source_id: string;
  item?: number;
  code: string;
  error_type?: string;
  failed_records?: number;
}

export interface DiscoveryBatch {
  schema: typeof UNIVERSAL_SCHEMA;
  run_id: string;
  domain: UniversalDomain;
  started_at: number;
  records: DiscoveryRecord[];
  correlations: CorrelationEdge[];
  errors: DiscoveryError[];
  persisted: boolean;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function normalizeJson(value: unknown, depth = 0): unknown {
  if (depth > 32) throw new Error('payload_nesting_limit_exceeded');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('payload_non_finite_number');
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeJson(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_FIELD_RE.test(key)) {
        throw new Error('sensitive_field_detected');
      }
      out[key] = normalizeJson(val, depth + 1);
    }
    return out;
  }
  throw new Error('payload_must_be_json_compatible');
}

export function correlateRecords(records: DiscoveryRecord[]): CorrelationEdge[] {
  const groups = new Map<string, Set<string>>();
  for (const rec of records) {
    for (const field of CORRELATION_FIELDS) {
      const val = rec.payload[field];
      if (typeof val === 'string' && val.trim().length > 0) {
        const valueDigest = sha256Hex(val.trim().toLowerCase());
        const key = `${field}::${valueDigest}`;
        if (!groups.has(key)) groups.set(key, new Set());
        groups.get(key)!.add(rec.observation_id);
      }
    }
  }

  const edges: CorrelationEdge[] = [];
  for (const [key, idSet] of Array.from(groups.entries()).sort()) {
    if (idSet.size < 2) continue;
    const [field, value_sha256] = key.split('::');
    const observation_ids = Array.from(idSet).sort();
    const relation_id = sha256Hex(
      canonicalJson({
        schema: 'cryptic.mining-correlation.v1',
        field,
        value_sha256,
        observation_ids,
      })
    );
    edges.push({
      schema: 'cryptic.mining-correlation.v1',
      relation_id,
      field,
      value_sha256,
      observation_ids,
    });
  }
  return edges;
}

export class UniversalMiningEngine {
  private sources = new Map<string, MiningSource>();
  private receiptSink?: (record: DiscoveryRecord) => boolean | void;

  constructor(options?: { receiptSink?: (record: DiscoveryRecord) => boolean | void }) {
    this.receiptSink = options?.receiptSink;
  }

  registerSource(source: MiningSource): void {
    if (!SOURCE_ID_RE.test(source.source_id)) throw new Error('source_id_invalid');
    if (!UNIVERSAL_MINING_DOMAINS.includes(source.domain)) throw new Error('source_domain_unsupported');
    if (source.read_only !== true) throw new Error('source_must_be_read_only');
    if (this.sources.has(source.source_id)) throw new Error('source_id_already_registered');
    this.sources.set(source.source_id, source);
  }

  listSources(domain?: UniversalDomain): MiningSource[] {
    return Array.from(this.sources.values()).filter(
      (s) => s.enabled && (!domain || s.domain === domain)
    );
  }

  run(
    domain: UniversalDomain,
    options?: { query?: Record<string, unknown>; limit?: number }
  ): DiscoveryBatch {
    const limit = Math.min(1000, Math.max(1, options?.limit ?? 100));
    const safeQuery = normalizeJson(options?.query ?? {}) as Record<string, unknown>;
    const selected = this.listSources(domain).map((s) => s.source_id).sort();
    const started_at = Math.floor(Date.now() / 1000);
    const run_id = sha256Hex(
      canonicalJson({
        schema: UNIVERSAL_SCHEMA,
        domain,
        started_at,
        query: safeQuery,
        sources: selected,
        limit,
      })
    );

    const records: DiscoveryRecord[] = [];
    const errors: DiscoveryError[] = [];
    let remaining = limit;

    for (const source_id of selected) {
      if (remaining <= 0) break;
      const source = this.sources.get(source_id)!;
      try {
        const items = source.discover(safeQuery, remaining);
        for (let ordinal = 0; ordinal < items.length && remaining > 0; ordinal++) {
          remaining--;
          const raw = items[ordinal];
          if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
            errors.push({ source_id, item: ordinal, code: 'item_not_object' });
            continue;
          }
          try {
            const payload = normalizeJson(raw) as Record<string, unknown>;
            const encoded = canonicalJson(payload);
            if (encoded.length > 262_144) throw new Error('payload_size_limit_exceeded');
            const payload_sha256 = sha256Hex(encoded);
            const artifact_id = sha256Hex(
              canonicalJson({ schema: UNIVERSAL_SCHEMA, domain, payload_sha256 })
            );
            const observation_id = sha256Hex(
              canonicalJson({ run_id, source_id, ordinal, payload_sha256 })
            );
            records.push({
              schema: UNIVERSAL_SCHEMA,
              observation_id,
              artifact_id,
              domain,
              source_id,
              observed_at: started_at,
              status: 'observed',
              payload_sha256,
              payload,
            });
          } catch {
            errors.push({ source_id, item: ordinal, code: 'item_rejected' });
          }
        }
      } catch (err) {
        errors.push({
          source_id,
          code: 'source_execution_failed',
          error_type: err instanceof Error ? err.name : 'Error',
        });
      }
    }

    const correlations = correlateRecords(records);
    let persisted = false;
    if (this.receiptSink) {
      let failed = 0;
      for (const rec of records) {
        try {
          const ok = this.receiptSink(rec);
          if (ok === false) failed++;
        } catch {
          failed++;
        }
      }
      persisted = failed === 0;
      if (failed > 0) {
        errors.push({ source_id: 'receipt_sink', code: 'receipt_persistence_failed', failed_records: failed });
      }
    }

    return {
      schema: UNIVERSAL_SCHEMA,
      run_id,
      domain,
      started_at,
      records,
      correlations,
      errors,
      persisted,
    };
  }
}

export function createDefaultUniversalSources(injectSecretTest = false): MiningSource[] {
  return [
    {
      source_id: 'knowledge.riemannian_docs',
      domain: 'knowledge',
      read_only: true,
      enabled: true,
      description: 'Indexed CRYPTIC specifications & equations',
      discover: (query) => [
        {
          evidence_id: 'DOC-RIEMANN-V1',
          topic: String(query.topic || 'Riemannian geometry'),
          schema_ref: 'cryptic.riemannian-field-model.v1',
          operator: 'Delta_g(phi) - V\'(phi) = J',
        },
        {
          evidence_id: 'DOC-ROTATIONAL-V1',
          topic: 'Rotational dynamics torsional oscillator',
          formula: 'zeta = c / (2 * sqrt(kappa * I))',
        },
      ],
    },
    {
      source_id: 'repository.cryptic_tree',
      domain: 'repository',
      read_only: true,
      enabled: true,
      description: 'Canonical source module inventory',
      discover: () => [
        { repository_full_name: 'Azazeleous/CRYPTIC', module: 'src/mining/universal.py', branch: 'main' },
        { repository_full_name: 'Azazeleous/CRYPTIC', module: 'src/geometry/riemannian.py', branch: 'main' },
      ],
    },
    {
      source_id: 'data.observation_journal',
      domain: 'data',
      read_only: true,
      enabled: true,
      description: 'Normalized deterministic replay observations',
      discover: () => [
        { evidence_id: 'DOC-RIEMANN-V1', content_sha256: sha256Hex('riemannian-v1-reference'), schema: 'cryptic.replay.v1_9' },
        { evidence_id: 'OBS-HASHGRID-73', content_sha256: sha256Hex('riemannian-v1-reference'), resolutions: [4, 8, 16, 32] },
      ],
    },
    {
      source_id: 'digital_asset.btc_rail_observer',
      domain: 'digital_asset',
      read_only: true,
      enabled: true,
      description: 'Read-only BTC rail & canonical asset reconciliation',
      discover: () => {
        const items: Record<string, unknown>[] = [
          {
            canonical_asset_id: 'bitcoin:mainnet:btc',
            wallet_address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
            rail: 'coinbase_bip21_additive',
            note: 'Public address observation only; ownership not inferred',
          },
          {
            canonical_asset_id: 'bitcoin:mainnet:btc',
            wallet_address: 'bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh',
            rail: 'duplicate_preservation_check',
            note: 'Exact duplicate retained with distinct observation_id',
          },
        ];
        if (injectSecretTest) {
          items.push({
            wallet_address: 'bc1q_rejected_sample',
            private_key: 'redacted-test-trigger',
          });
        }
        return items;
      },
    },
    {
      source_id: 'computational.benchmark_suite',
      domain: 'computational',
      read_only: true,
      enabled: true,
      description: 'ARX crossover, RK4 geodesic & Bellman runs',
      discover: () => [
        { evidence_id: 'COMP-RK4-128', algorithm: 'fixed_step_rk4', steps: 128, status: 'finite' },
        { evidence_id: 'COMP-ARX-256', algorithm: 'bijective_arx_256', crossover_audit: 'pass' },
      ],
    },
    {
      source_id: 'infrastructure.anchor_inventory',
      domain: 'infrastructure',
      read_only: true,
      enabled: true,
      description: 'Read-only node & Cloudflare anchor inventory',
      discover: () => [
        { repository_full_name: 'Azazeleous/CRYPTIC', node: 'cloudflare-sequence-anchor', status: 'configured' },
        { evidence_id: 'INFRA-NAT53', node: 'lan-nat-sanitizer', filtered_port: 53 },
      ],
    },
  ];
}
