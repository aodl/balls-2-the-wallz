/** Run the pinned original DFX asset canister's real serialization hook. */
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {IDL} from '@icp-sdk/core/candid';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {blob, contentType, digest, fixtureClient, loadRelease, measuredStage,
  serialize, sha, text} from './frontend_incremental_fixture.mjs';

const [endpoint,bundle,work,output,legacyFile] = process.argv.slice(2);
const legacy = await readFile(legacyFile);
const embedded = await readFile(join(bundle,'recovery-frontend.wasm'));
assert.equal(sha(legacy),'04e565b3425fe7510ee16b02adcfe3f01abc9a2725c82a21cb08969241debd62');
assert.equal(sha(embedded),'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee');
const assets = await loadRelease(join(work,'base'));
const store = IDL.Record({key:text,content_type:text,content_encoding:text,content:blob,sha256:IDL.Opt(blob)});
const replica = disposableReplica(endpoint);
const topology = await replica.open();
try {
  const id = await replica.create(2_000_000_000_000n);
  const {call,http} = fixtureClient(replica,id);
  const result = {topology, id:id.toText(), initial:await measuredStage(replica,id,legacy,'install')};
  let bytes = 0;
  for (const [key,variants] of Object.entries(assets)) {
    for (const {encoding,body} of variants) {
      bytes += body.length;
      await call('store',[store],[{key,content_type:contentType(key),content_encoding:encoding,
        content:body,sha256:[digest(body)]}]);
    }
  }
  result.seed_payload_bytes = bytes;
  result.legacy_seeded = await replica.status(id);
  assert.equal(result.legacy_seeded.memory_metrics.stable_memory_size,0n);
  result.exact_embedded_upgrade = await measuredStage(replica,id,embedded,'upgrade');
  assert(result.exact_embedded_upgrade.installed.memory_metrics.stable_memory_size >= BigInt(bytes));
  assert.equal(sha((await http('/index.html')).body),assets['/index.html'][0].sha256);
  await writeFile(output,serialize(result));
  console.log('Legacy asset payload',bytes,'billed stable bytes after exact embedded upgrade',
    String(result.exact_embedded_upgrade.installed.memory_metrics.stable_memory_size));
} finally {
  await replica.close();
}
