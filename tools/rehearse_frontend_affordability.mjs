/** Measure upgrade and recovery against the normal 13-node PocketIC tariff.
 * Only a loopback PocketIC REST endpoint is accepted. The runner starts an
 * unprivileged disposable instance and uses valueless provisional balances.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import {disposableReplica} from './frontend_disposable_replica.mjs';

const [endpoint,bundle,output,...options] = process.argv.slice(2);
assert(endpoint && bundle && output,'usage: node tools/rehearse_frontend_affordability.mjs http://127.0.0.1:PORT BUNDLE OUTPUT.json [raw|gzip|gzip-raw-recovery ...]');
const floating=options[0]==='--floating-shout';
const requested=floating?options.slice(1):options;
if(floating)assert.deepEqual(requested,['raw']);
const release=floating?JSON.parse(await readFile(new URL('../config/frontend/floating-shout-upgrade.json',import.meta.url))):null;
const supported=['raw','gzip','gzip-raw-recovery'];
assert(requested.every(name=>supported.includes(name)),'unknown delivery profile');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const rawFile=release?.candidate_file??'rules20-compact-actions-developer-frontend.wasm';
const pins=release?{candidate:release.candidate,recovery:release.recovery}:{candidate:'b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d',
  recovery:'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee'};
const raw={candidate:await readFile(join(bundle,rawFile)),recovery:await readFile(join(bundle,'recovery-frontend.wasm'))};
for(const key of Object.keys(pins))assert.equal(sha(raw[key]),pins[key]);
const CHUNK=1024*1024;
const PRODUCTION_START=floating?650_000_000_000n:658800322734n;
const OBSERVED_STABLE_BYTES=floating?0:75_890_688;
const out={scope:'PocketIC 16.1.0 default Application, Production limits, normal 13-node tariff; no mainnet traffic',
  pins,production_preflight_balance:PRODUCTION_START,disposable_stable_bytes:OBSERVED_STABLE_BYTES,
  gzip_toolchain:{node:process.version,zlib:process.versions.zlib,level:9},encoding:{},profiles:{}};
const json=object=>JSON.stringify(object,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
const save=()=>writeFile(output,json(out));
function shortfall(attempt){
 const e=attempt.error;
 assert(e&&String(e.error_code).match(/207|InstallCodeNotEnoughCycles|CanisterOutOfCycles/i),json(e));
 const match=/at least ([\d_]+) additional cycles/.exec(e.reject_message);
 assert(match,json(e));
 return BigInt(match[1].replaceAll('_',''));
}
async function have(replica,id,target){
 const before=await replica.balance(id);
 assert(before<=target,`fixture balance ${before} exceeds requested bound ${target}`);
 await replica.add(id,target-before);
 assert.equal(await replica.balance(id),target);
}
async function bootstrap(replica){
 const id=await replica.create(800_000_000_000n);
 const staging=await replica.stage(id,raw.recovery);
 const result=await replica.install(id,raw.recovery,staging,'install',false);
 assert(!result.error,json(result));
 await replica.clear(id);
 assert.equal((await replica.status(id)).module_sha256,pins.recovery);
 if(OBSERVED_STABLE_BYTES)await replica.emulateStableFootprint(id);
 const state=await replica.status(id);
 assert.equal(state.memory_metrics.stable_memory_size,BigInt(OBSERVED_STABLE_BYTES));
 return id;
}
async function probe(replica,id,bytes,observe){
 const first=await replica.install(id,bytes.data,bytes.staged,'upgrade',false);
 const missing=shortfall(first);
 const exact=first.before+missing;
 await have(replica,id,exact-1n);
 const below=await replica.install(id,bytes.data,bytes.staged,'upgrade',false);
 assert.equal(shortfall(below),1n,json(below));
 await have(replica,id,exact);
 const pass=await replica.install(id,bytes.data,bytes.staged,'upgrade',observe);
 assert(!pass.error,json(pass));
 return {minimum_install_call_balance:exact,first_rejection:first,shortfall:missing,one_cycle_below:below,successful_install:pass};
}
async function profile(name,data){
 const replica=disposableReplica(endpoint);
 const confirm=disposableReplica(endpoint);
 const topology=await replica.open();
 try {
  const row=out.profiles[name]={topology};
  const id=await bootstrap(replica);
  row.original=await replica.status(id);
  await have(replica,id,PRODUCTION_START);
  row.start=await replica.balance(id);
  const staged=await replica.stage(id,data.candidate);
  row.candidate_stage={...staged,hashes:undefined,status:await replica.status(id)};
  row.candidate=await probe(replica,id,{data:data.candidate,staged},true);
  row.candidate.cleanup=await replica.clear(id);
  row.candidate.final=await replica.status(id);
  assert.equal(row.candidate.final.module_sha256,sha(data.candidate));
  assert.equal(row.candidate.final.memory_metrics.wasm_chunk_store_size,0n);
  row.candidate.minimum_start=row.candidate.minimum_install_call_balance+staged.debit;
  row.candidate.net=rereadNet(staged,row.candidate);
  const recovered=await replica.stage(id,data.recovery);
  row.recovery_stage={...recovered,hashes:undefined,status:await replica.status(id)};
  row.recovery=await probe(replica,id,{data:data.recovery,staged:recovered},true);
  row.recovery.cleanup=await replica.clear(id);
  row.recovery.final=await replica.status(id);
  assert.equal(row.recovery.final.module_sha256,sha(data.recovery));
  assert.equal(row.recovery.final.memory_metrics.wasm_chunk_store_size,0n);
  row.recovery.minimum_start=row.recovery.minimum_install_call_balance+recovered.debit;
  row.recovery.net=rereadNet(recovered,row.recovery);
  if(floating)for(const leg of [row.original,row.candidate.final,row.recovery.final]){
   assert.equal(leg.memory_metrics.stable_memory_size,0n);
   assert.equal(leg.memory_metrics.snapshots_size,0n);
   assert.equal(leg.memory_metrics.wasm_chunk_store_size,0n);
   assert.deepEqual(leg.settings,row.original.settings);
  }
  row.pair_minimum_start=max(row.candidate.minimum_start,row.candidate.net+row.recovery.minimum_start);
  await save();
  console.log(name,'single',String(row.candidate.minimum_start),'pair',String(row.pair_minimum_start));

  // Confirm the pair with a fresh canister at the algebraic minimum, without
  // management-status probes between staging, install and cleanup.
  await replica.close();
  await confirm.open();
  const fresh=await bootstrap(confirm);
  await have(confirm,fresh,row.pair_minimum_start);
  const a=await confirm.stage(fresh,data.candidate);
  const aResult=await confirm.install(fresh,data.candidate,a,'upgrade',false);
  assert(!aResult.error,json(aResult));
  const aCleanup=await confirm.clear(fresh);
  const b=await confirm.stage(fresh,data.recovery);
  const bResult=await confirm.install(fresh,data.recovery,b,'upgrade',false);
  assert(!bResult.error,json(bResult));
  const bCleanup=await confirm.clear(fresh);
  row.pair_boundary={starting_balance:row.pair_minimum_start,candidate:aResult,candidate_cleanup:aCleanup,
   recovery:bResult,recovery_cleanup:bCleanup,final:await confirm.status(fresh)};
  assert.equal(row.pair_boundary.final.module_sha256,sha(data.recovery));
  assert.equal(row.pair_boundary.final.memory_metrics.wasm_chunk_store_size,0n);
  await save();
 } finally { await replica.close(); await confirm.close(); }
}
function rereadNet(staged,result){
 return staged.debit+result.successful_install.debit+result.cleanup.debit;
}
const max=(a,b)=>a>b?a:b;
for(const name of requested.length?requested:supported){
 const data=Object.fromEntries(Object.entries(raw).map(([key,bytes])=>[key,name==='gzip'||name==='gzip-raw-recovery'&&key==='candidate'?gzipSync(bytes,{level:9}):bytes]));
 for(const key of Object.keys(data))if(data[key]!==raw[key])assert.equal(sha(gunzipSync(data[key])),pins[key]);
 out.encoding[name]=Object.fromEntries(Object.entries(data).map(([key,bytes])=>[key,{
  raw_sha256:pins[key],delivery_sha256:sha(bytes),bytes:bytes.length,chunks:Math.ceil(bytes.length/CHUNK),
 }]));
 await save();
 await profile(name,data);
}
