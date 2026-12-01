/** Same-ID stable-memory lifecycle with exact release executables. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {fixtureClient, loadRelease, localHttpProofs, verifyEmbeddedContract} from './frontend_incremental_fixture.mjs';

const [endpoint, bundle, build, output, profile] = process.argv.slice(2);
const replica = disposableReplica(endpoint);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const data = {
  legacy: await readFile(join(build, 'legacy.wasm')),
  zero: await readFile(join(build, 'zero.wasm')),
  original: await readFile(join(bundle, 'recovery-frontend.wasm')),
  compact: await readFile(join(bundle, 'rules20-compact-actions-developer-frontend.wasm')),
};
assert.equal(sha(data.original), 'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee');
assert.equal(sha(data.compact), 'b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d');
const results = {};
const topology = await replica.open();
try {
  const id = await replica.create(profile === 'boundary' ? 800_000_000_000n : 2_000_000_000_000n);
  const status = await replica.status(id);
  const {http} = fixtureClient(replica,id);
  const policy = JSON.parse(await readFile(join(build,'policy.json')));
  for (const [label, artifact, mode, stable] of [
    ['legacy', 'legacy', 'install', 0n],
    ['embedded_upgrade', 'original', 'upgrade', 75_890_688n],
    ['zeroed_upgrade', 'zero', 'upgrade', 75_890_688n],
    ['clean_same_id_compact', 'compact', 'reinstall', 0n],
    ['raw_immediate_recovery', 'original', 'upgrade', 0n],
  ].filter(([label]) => !['direct','certified','boundary'].includes(profile) || label !== 'zeroed_upgrade')) {
    if (profile === 'certified' && label === 'clean_same_id_compact') {
      const trap = await readFile(join(build,'trap.wasm'));
      const stagedTrap = await replica.stage(id,trap);
      let failure = await replica.install(id,trap,stagedTrap,'reinstall',false);
      if (failure.error?.error_code === 'CanisterInstallCodeRateLimited') {
        for (let round = 0; round < 160; round++) await replica.api('update/tick',{});
        failure = await replica.install(id,trap,stagedTrap,'reinstall',false);
      }
      assert.match(failure.error?.error_code,/Trap|Wasm/i);
      await replica.clear(id);
      const old = await replica.status(id);
      assert.equal(old.module_sha256,sha(data.original));
      assert.equal(old.memory_metrics.stable_memory_size,75_890_688n);
      assert.deepEqual(old.settings,status.settings);
      const inventory = await loadRelease(join(build,'base'));
      assert.equal(sha((await http('/index.html')).body),inventory['/index.html'][0].sha256);
      results.rejected_reinstall = {failure,unchanged:old};
    }
    if (profile === 'boundary' && label === 'clean_same_id_compact') {
      const before = await replica.balance(id);
      await replica.add(id,863_000_000_000n - before);
      assert.equal(await replica.balance(id),863_000_000_000n);
    }
    const start = await replica.balance(id);
    const chunked = await replica.stage(id, data[artifact]);
    const staged = await replica.status(id);
    let install = await replica.install(id, data[artifact], chunked, mode, true);
    if (install.error?.error_code === 'CanisterInstallCodeRateLimited') {
      for (let round = 0; round < 160; round++) await replica.api('update/tick', {});
      install = await replica.install(id, data[artifact], chunked, mode, true);
    }
    assert(!install.error, JSON.stringify(install.error));
    const clear = await replica.clear(id);
    const end = await replica.status(id);
    assert.equal(end.module_sha256, sha(data[artifact]));
    assert.equal(end.memory_metrics.stable_memory_size, stable);
    assert.equal(end.memory_metrics.wasm_chunk_store_size, 0n);
    assert.equal(end.memory_metrics.snapshots_size, 0n);
    assert.deepEqual(end.settings, status.settings);
    results[label] = {
      mode, staged, install, clear, end, observed_net_cycles: start - end.balance,
      affordability_from_observed_freezing: start - staged.balance + staged.estimated_freezing
        + install.before - install.after_first_round,
      conservative_peak_projection: start - staged.balance + staged.estimated_freezing
        + 300_005_000_000n + BigInt(1_460_000 + 2000 * install.payload_bytes),
    };
    if (profile === 'certified' && ['clean_same_id_compact', 'raw_immediate_recovery'].includes(label)) {
      const inventory = await loadRelease(join(build,label==='clean_same_id_compact'?'candidate':'base'));
      try {
        const certified = await localHttpProofs(replica,id,topology,endpoint);
        results[label].contract = {
          status:'PASS', ...await verifyEmbeddedContract(certified.http,certified.proof,inventory,policy),
        };
      } catch (error) {
        results[label].contract = {status:'FAIL',error:error.message};
        results[label].direct_http_contract = await verifyEmbeddedContract(http,null,inventory,policy);
      }
    }
    await writeFile(output, JSON.stringify({
      scope: 'Synthetic legacy hook, exact frozen frontend candidate and recovery',
      same_id: id.toText(), topology, results,
    }, (_, value) => typeof value === 'bigint' ? String(value) : value, 2) + '\n');
    console.log(label, String(stable), String(results[label].observed_net_cycles));
  }
} finally {
  await replica.close();
}
