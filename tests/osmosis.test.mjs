import test from 'node:test';
import assert from 'node:assert/strict';
import { buildOsmosisBundle, verifyOsmosisBundle } from '../src/engines/osmosis.ts';

test('creates evidence cards and explicit commonality edges', async () => {
  const bundle = await buildOsmosisBundle([
    { repository:'Azazeleous/CRYPTIC', ref:'osmosis/beta-0.1.0', path:'a.ts', content:'export class LineageGraph {}' },
    { repository:'Azazeleous/The-Mint', ref:'osmosis/beta-0.1.0', path:'b.ts', content:'export class LineageGraph {}' },
  ], '2026-12-07T00:00:00Z');
  assert.equal(bundle.card_count, 2);
  assert.ok(bundle.edges.some((edge) => edge.relation === 'symbol'));
  assert.equal(await verifyOsmosisBundle(bundle), true);
});
test('rejects tampered bundle', async () => {
  const bundle = await buildOsmosisBundle([{path:'README.md',content:'# OSMOSIS'}], '2026-12-07T00:00:00Z');
  bundle.cards[0].title = 'tampered';
  assert.equal(await verifyOsmosisBundle(bundle), false);
});
test('rejects secret-like content', async () => {
  await assert.rejects(() => buildOsmosisBundle([{path:'config.ts',content:'const api_key = "0123456789abcdef0123456789abcdef";'}]), /sensitive_content_rejected/);
});
