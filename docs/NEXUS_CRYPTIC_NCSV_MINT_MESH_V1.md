# NEXUS × CRYPTIC × NCSV × MINT Mesh Integration v1

**Status:** integration contract and repository handoff; service activation and cross-repository runtime wiring remain gated.

## 1. Goal

Connect the mining, universal discovery, digital-asset, minting, provenance, and accessibility systems through shared identities and evidence contracts while preserving each subsystem's algorithm and authority boundary.

This is a mesh, not a monolithic miner. A module may publish observations or receipts to the mesh, but it does not inherit another module's permissions.

## 2. Repository roles

| Component | Repository / path | Responsibility |
|---|---|---|
| NCSV-1.6 reference | `machackabook/Acessibilities-Read-Screens/src/engine/ncsv1_6.ts` | Bitcoin 80-byte header SHA-256d lane allocation, bounded cursors, checkpoint checks, and independent replay |
| Accessible operator surface | `machackabook/Acessibilities-Read-Screens/src/components/MiningWorkspace.tsx` | Read-only status view, keyboard navigation, semantic tables, live announcements |
| CRYPTIC core / Mint | `Azazeleous/The-Mint` | Core runtime, asset identity, universal discovery, mining reference implementations, provenance and mint architecture |
| CRYPTIC companion source | `Azazeleous/CRYPTIC` | Related Hamiltonian/multi-algorithm research and source lineage; each imported algorithm requires its own conformance evidence |
| ADAM governance | CRYPTIC `src/adam` and governance docs | Evidence gate: Observe → Propose → Validate → Promote |
| Nexus receipt lineage | Injected append-only receipt sink / ledger | Durable receipt chain, checkpoint lineage, replay references |

## 3. Mining profile separation

The mesh must carry an explicit `profile_id`, `algorithm_id`, `preimage_schema`, `nonce_width`, `nonce_byte_order`, `target_encoding`, and `verifier_version` for every job.

### NCSV Bitcoin SHA-256d profile

- Input: exact 80-byte Bitcoin block header.
- Nonce: uint32 little-endian at bytes 76–79.
- Digest: SHA256(SHA256(header)).
- Target comparison: reverse digest bytes to the conventional displayed block-hash integer, then compare against the full 256-bit target.
- Lane schedule: `nonce(i,k) = (origin + i + k × laneCount) mod 2^32`.
- Current v1.6 lane-count restriction: positive power of two, bounded to `2^32 / laneCount` candidates per lane.
- A receipt starts as `COMPUTED_UNVERIFIED`; independent replay and upstream node/pool acceptance are separate states.

### CRYPTIC four-lane reference profile

The existing `mining/miner.py` uses `SHA256(header || uint64_be(nonce))` and a four-lane finite-window scheduler. This is a distinct preimage and nonce encoding. It must not be relabeled as Bitcoin SHA-256d or fed Bitcoin header targets without a dedicated consensus adapter and conformance suite.

### HCCGN / symplectic / other profiles

These remain independently versioned schedules or algorithms. A scheduler may reorder a bounded candidate set; it may not alter consensus bytes, claim SHA-256 inversion, or imply a faster hash function. Each profile publishes its own verifier and test vectors.

## 4. Shared job envelope

A job is immutable once assigned:

- `job_id`, `profile_id`, `algorithm_id`, `preimage_schema`
- `input_digest`, `target`, `job_source`, `issued_at`, `expires_at`
- `lane_count`, `lane_id`, `start_index`, `end_index_exclusive`, `stride`
- `worker_id`, `worker_credential_id`, `software_revision`
- `authorization_scope`, `policy_version`

The coordinator must reject profile/input mismatches, overlapping lane ownership, out-of-window cursors, expired jobs, and unsigned or unauthenticated worker assignments.

## 5. Receipt lifecycle and evidence

```text
JOB_ISSUED
   |
   v
COMPUTED_UNVERIFIED
   |
   v
REPLAY_VERIFIED
   |
   v
NODE_ACCEPTED (only when an upstream node/pool confirms)
   |
   v
APPENDED_TO_LINEAGE
   |
   v
ADAM: OBSERVE -> PROPOSE -> VALIDATE -> PROMOTE
```

Every receipt binds the job and profile, exact input digest, target, lane/range, attempted count, candidate hits, worker identity, sequence, previous receipt hash, software revision, and verifier result. Receipt hashing/signing and append-only persistence are required before the record is treated as trusted lineage.

Coverage is `VERIFIED` only after the verifier reconciles every assigned index and all lane ranges. Missing ranges are `INCOMPLETE`; contradictory evidence, duplicate ownership, or invalid signatures are `INTEGRITY_FAILURE`. A worker-reported count alone is not coverage proof.

## 6. Universal Mining and digital-asset boundary

CRYPTIC Universal Mining remains a bounded, read-only six-domain discovery layer: knowledge, repository, data, digital assets, computational, and infrastructure. It can observe public identifiers, token metadata, transaction references, and source provenance through explicitly registered adapters.

Discovery does not unlock wallets, infer ownership, recover private keys, sign transactions, transfer assets, or establish legal authority. Secrets are rejected from observation payloads. An inactive or apparently abandoned wallet is not authority to access it.

## 7. Minting boundary

Minting is a separate state machine and authorization domain:

```text
ASSET_OBSERVED -> IDENTITY_NORMALIZED -> PROVENANCE_VALIDATED
      -> MINT_PROPOSED -> POLICY_APPROVED -> SIGNED_BY_AUTHORIZED_CUSTODIAN
      -> SUBMITTED -> CHAIN_CONFIRMED -> FINALIZED
```

Mining can supply evidence or computational work only where a mint policy explicitly requires it. A mining receipt never grants mint authority. Mint requests require chain/network identity, canonical asset identity, metadata digest, idempotency key, policy decision, authorized signer, transaction reference, and independent confirmation. No signing key or seed phrase belongs in the browser or status endpoint.

## 8. Read-only status projection

The accessibility client reads `GET /v1/mesh/status` (schema `1.0`) and displays only service-reported values. It must not synthesize workers, hashrate, jobs, wallet balances, mint counts, or verified receipts.

The API response contains:
- mesh state and observed timestamp;
- mining profiles, active jobs, workers, pending receipts, coverage;
- mint service state and pending/finalized counts;
- append-only ledger and replay-verifier availability;
- ADAM gate and current stage.

Unknown values remain `UNKNOWN` / `UNAVAILABLE`. The API is read-only, HTTPS outside localhost, credential-free from the browser, and excludes secrets/private wallet material. The endpoint is implemented in the CRYPTIC Neutronality PR #57 branch as a local-ledger-only projection. It truthfully reports DEGRADED/YELLOW, no registered mining profiles, mint disabled, and replay verification unavailable. It is not yet merged or deployed, and does not represent remote cross-repository connectivity.

## 9. Production gates

1. **Job source:** authenticated job adapter for each profile; no inferred jobs.
2. **Algorithm conformance:** known-answer vectors, byte-order tests, target-boundary tests, and profile-specific verifier.
3. **Stride coverage:** property tests for disjointness, wraparound, bounded exhaustion, checkpoint tampering, interruption/resume, and full replay.
4. **Receipt lineage:** authenticated worker identities, signed receipts, durable append-only storage, and independent replay.
5. **Network acceptance:** upstream node/pool confirmation before any accepted/reward status.
6. **Mint controls:** separate policy approval, signer authorization, idempotency, chain confirmation, and finality checks.
7. **Accessibility:** keyboard-only flow, screen-reader labels, live status, high contrast, zoom/reflow, reduced motion, and automated plus manual WCAG review.
8. **ADAM promotion:** GREEN only when all required evidence is verified; unknown/incomplete evidence remains YELLOW; integrity contradiction is RED.

## 10. Non-goals

This mesh does not reverse cryptographic hashes, predict a winning nonce, bypass proof-of-work, automatically unlock dormant wallets, or guarantee rewards or asset value. It coordinates bounded authorized work and preserves independently verifiable evidence.


## 11. Satellite repository adapters

The mesh inventory declares these roles and PR handoffs; it does not claim they are merged or live-connected:

| Repository | Mesh role | Handoff |
|---|---|---|
| `Azazeleous/CRYPTIC` | Bitcoin Core solo mining, SHA-256d scanner, multi-engine replication, mining presets, and Neutronality event runtime | [Solo miner #68](https://github.com/Azazeleous/CRYPTIC/pull/68), [presets #64](https://github.com/Azazeleous/CRYPTIC/pull/64), [power admission #65](https://github.com/Azazeleous/CRYPTIC/pull/65), [multi-engine #66](https://github.com/Azazeleous/CRYPTIC/pull/66), [mesh #57](https://github.com/Azazeleous/CRYPTIC/pull/57) |
| `machackabook/Acessibilities-Read-Screens` | Accessible operator view and NCSV-1.6 reference client | [PR #1](https://github.com/machackabook/Acessibilities-Read-Screens/pull/1) |
| `Azazeleous/Defi-` | Read-only EVM asset observation | [PR #4](https://github.com/Azazeleous/Defi-/pull/4) |
| `Azazeleous/CVC` | Hash/Merkle verification evidence; known-input FNV state reversal only | [PR #1](https://github.com/Azazeleous/CVC/pull/1) |
| `Azazeleous/The-Golden-Atlas-Forge` | Archive/source discovery, repair proposals, and validation evidence | [PR #6](https://github.com/Azazeleous/The-Golden-Atlas-Forge/pull/6) |
| `machackabook/A-Space-Above-Clouds`, `Sovereign-Operating-System`, `The-Pearl-of-The-Oasis`, `The-Updated-Pearl` | Mining-correlated app, repair/hash boundary, and SHA-256d profile adapters | [A-Space #2](https://github.com/machackabook/A-Space-Above-Clouds/pull/2), [Sovereign #7](https://github.com/machackabook/Sovereign-Operating-System/pull/7), [Pearl #2](https://github.com/machackabook/The-Pearl-of-The-Oasis/pull/2), [Updated Pearl #1](https://github.com/machackabook/The-Updated-Pearl/pull/1) |

The local Neutronality event runtime adds metadata-only event types for mining job observations, computed receipts, replay claims, upstream acceptance observations, asset observations, mint proposals and decisions, chain confirmation observations, accessibility status, repair evidence, and cryptographic verification. Event allowlisting is not proof of truth: each producer remains responsible for authorization, signatures, and independent verification.

## 12. Promotion state

All listed handoffs remain review artifacts until their PRs are merged and each repository's CI and integration checks pass. The mesh inventory is explicitly `DECLARED_ONLY_NOT_LIVE_NETWORK`. A PR being open, a manifest entry existing, or an event being accepted into the local ledger does not prove remote connectivity, chain acceptance, mint finality, or production readiness.


### NCSV-1.6 execution bounds

The reference implementation caps each scan call at 1,000,000 candidates and resumes through validated checkpoints. A lane's next nonce is explicitly null when its finite lane interval is exhausted. The receipt verifier checks lane bounds, job/header identity, target, cursor fields, and the complete replayed hit set. Worker identity, signed receipt lineage, durable append, and upstream node acceptance remain separate production requirements.
