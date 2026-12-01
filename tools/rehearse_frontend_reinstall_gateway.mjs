/** Real signed HTTP gateway rehearsal with exact frozen frontend bytes. Loopback only. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {measuredStage, serialize, sha} from './frontend_incremental_fixture.mjs';

const [endpoint,bundle,work,resultFile,browserPython,profile] = process.argv.slice(2);
const phases = [
  {name:'baseline',mode:'install',release:'base-release',file:'recovery-frontend.wasm',
    hash:'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee',stable:75_890_688n},
  {name:'candidate',mode:'reinstall',release:'candidate-release',file:'rules20-compact-actions-developer-frontend.wasm',
    hash:'b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d',stable:0n},
  {name:'recovery',mode:'upgrade',release:'base-release',file:'recovery-frontend.wasm',
    hash:'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee',stable:0n},
];
async function run(command,args) {
  await new Promise((resolve,reject)=>{
    const child=spawn(command,args,{stdio:'inherit'});
    child.once('error',reject);
    child.once('exit',(code,signal)=>code===0?resolve():reject(new Error(command+' '+args[0]+' exited '+(signal??code))));
  });
}
const replica = disposableReplica(endpoint);
const topology = await replica.open({gateway:true});
const result = {topology, phases:{}};
const save = () => writeFile(resultFile,serialize(result));
try {
  // Initialize wall clock before any cycles or allocations exist so a 2021-to-now
  // accounting interval cannot freeze the fixture at its first HTTP request.
  await replica.api('update/set_certified_time',{nanos_since_epoch:Date.now()*1e6});
  const gateway = await replica.openGateway();
  const id = await replica.create(4_000_000_000_000n);
  result.id = id.toText();
  const browserUrl = 'http://'+id.toText()+'.localhost:'+new URL(gateway).port;
  const settings = (await replica.status(id)).settings;
  for (const phase of phases) {
    const bytes = await readFile(join(bundle,phase.file));
    assert.equal(sha(bytes),phase.hash);
    const install = await measuredStage(replica,id,bytes,phase.mode);
    if (phase.name==='baseline') await replica.emulateStableFootprint(id);
    const current = await replica.status(id);
    assert.deepEqual(current.settings,settings);
    assert.equal(current.memory_metrics.stable_memory_size,phase.stable);
    assert.equal(current.memory_metrics.snapshots_size,0n);
    assert.equal(current.memory_metrics.wasm_chunk_store_size,0n);
    assert.equal(current.module_sha256,phase.hash);
    const output = join(work,phase.name+'-gateway.json');
    result.phases[phase.name] = {install,current};
    await save();
    await replica.api('auto_progress',{artificial_delay_ms:null});
    if (profile !== 'browser-only') {
      await run(process.execPath,['tools/verify_embedded_frontend_http.mjs',gateway,id.toText(),
        join(work,phase.release),output]);
      const certificate = JSON.parse(await readFile(output));
      result.phases[phase.name].gateway = {
        module:certificate.module,assets:certificate.files.length,
        representations:certificate.files.reduce((n,file)=>n+file.verified_variants.length,0),
        heads:certificate.files.filter(file=>file.head).length,routes:certificate.routes.length,
        mutation_rejected:certificate.negative,
      };
    }
    await save();
    if (browserPython) {
      try {
        await run(browserPython,['-B','tools/verify_frontend_reinstall_browser.py',
          browserUrl,work,phase.name]);
        result.phases[phase.name].browser = 'PASS';
      } catch (error) {
        result.phases[phase.name].browser = {status:'FAIL',error:error.message};
      }
      await save();
    }
    await replica.api('stop_progress',{});
  }
  if (browserPython) {
    assert(Object.values(result.phases).every(row=>row.browser==='PASS'),
      'one or more browser continuity phases failed');
  }
} finally {
  await replica.close();
}
