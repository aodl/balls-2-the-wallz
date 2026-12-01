/** Measure upgrade and recovery against the normal 13-node PocketIC tariff.
 * Only a loopback PocketIC REST endpoint is accepted. The runner starts an
 * unprivileged disposable instance and uses valueless provisional balances.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {gzipSync,gunzipSync} from 'node:zlib';
import {IDL} from '@icp-sdk/core/candid';
import {Principal} from '@icp-sdk/core/principal';

const [endpoint,bundle,output,...requested] = process.argv.slice(2);
assert(endpoint && bundle && output,'usage: node tools/rehearse_frontend_affordability.mjs http://127.0.0.1:PORT BUNDLE OUTPUT.json [raw|gzip|gzip-raw-recovery ...]');
const supported=['raw','gzip','gzip-raw-recovery'];
assert(requested.every(name=>supported.includes(name)),'unknown delivery profile');
const root=new URL(endpoint);
assert(root.protocol==='http:'&&root.hostname==='127.0.0.1'&&root.port&&root.pathname==='/'&&!root.search&&!root.hash&&!root.username&&!root.password);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const rawFile='rules20-compact-actions-developer-frontend.wasm';
const pins={candidate:'b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d',
  recovery:'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee'};
const raw={candidate:await readFile(join(bundle,rawFile)),recovery:await readFile(join(bundle,'recovery-frontend.wasm'))};
for(const key of Object.keys(pins))assert.equal(sha(raw[key]),pins[key]);
const CHUNK=1024*1024;
const PRODUCTION_START=658800322734n;
const OBSERVED_STABLE_BYTES=75_890_688;
// A disposable size fixture. It contains no bytes from production.
const stableFixture=gzipSync(Buffer.alloc(OBSERVED_STABLE_BYTES),{level:1});
const amount=value=>Number(value); // All experimental cycle amounts are safe JSON integers.
const base64=bytes=>Buffer.from(bytes).toString('base64');
const principal=IDL.Principal;
const blob=IDL.Vec(IDL.Nat8);
const idRecord=IDL.Record({canister_id:principal});
const hashRecord=IDL.Record({hash:blob});
const noArg=IDL.encode([],[]);
const installMode=IDL.Variant({install:IDL.Null,upgrade:IDL.Null});
const chunkInstall=IDL.Record({mode:installMode,target_canister:principal,store_canister:IDL.Opt(principal),
  chunk_hashes_list:IDL.Vec(hashRecord),wasm_module_hash:blob,arg:blob,sender_canister_version:IDL.Opt(IDL.Nat64)});
const statusType=IDL.Record({cycles:IDL.Nat,reserved_cycles:IDL.Nat,memory_size:IDL.Nat,
  idle_cycles_burned_per_day:IDL.Nat, module_hash:IDL.Opt(blob),
  memory_metrics:IDL.Record({stable_memory_size:IDL.Nat,wasm_chunk_store_size:IDL.Nat,wasm_binary_size:IDL.Nat}),
  settings:IDL.Record({freezing_threshold:IDL.Nat,memory_allocation:IDL.Nat,compute_allocation:IDL.Nat})});
const out={scope:'PocketIC 16.1.0 default Application, Production limits, normal 13-node tariff; no mainnet traffic',
  pins,production_preflight_balance:PRODUCTION_START,disposable_stable_bytes:OBSERVED_STABLE_BYTES,
  gzip_toolchain:{node:process.version,zlib:process.versions.zlib,level:9},encoding:{},profiles:{}};
const json=object=>JSON.stringify(object,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
const save=()=>writeFile(output,json(out));
const digest=bytes=>Buffer.from(sha(bytes),'hex');
const effective=id=>id?{CanisterId:base64(id.toUint8Array())}:'None';

async function request(path,method='GET',value){
 const url=new URL(path,root);
 assert.equal(url.origin,root.origin);
 const response=await fetch(url,{method,redirect:'error',signal:AbortSignal.timeout(90_000),
  ...(value===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(value)})});
 const reply=await response.text();
 return [response.status,reply?JSON.parse(reply):null];
}
class Replica {
 async open(){
  const [status,reply]=await request('/instances','POST',{subnet_config_set:{
   application:[{state_config:'New',instruction_config:'Production',cost_schedule:'Normal'}],
   system:[],verified_application:[]}});
  assert.equal(status,201,json(reply));
  assert(reply.Created,json(reply));
  this.path='/instances/'+reply.Created.instance_id;
  const topology=reply.Created.topology;
  assert.equal(Object.values(topology.subnet_configs).filter(s=>s.subnet_kind==='Application').length,1);
  return topology;
 }
 async close(){
  const path=this.path;
  this.path=null;
  if(path)await request(path,'DELETE');
 }
 async api(path,value){
  const method=value===undefined?'GET':'POST';
  let [status,reply]=await request(this.path+'/'+path,method,value);
  if(status===202){
   const suffix='/'+reply.state_label+'/'+reply.op_id;
   const deadline=Date.now()+90_000;
   do {
    await sleep(30);
    [status,reply]=await request('/read_graph'+suffix);
    assert(Date.now()<deadline,`PocketIC operation timed out: ${path}`);
   } while(status===404||status===202);
   await request('/prune_graph'+suffix,'DELETE');
  }
  assert(status>=200&&status<300,`${path} ${status} ${json(reply)}`);
  return reply;
 }
 async submit(id,method,type,value){
  const args=IDL.encode([type],[value]);
  const result=await this.api('update/submit_ingress_message',{sender:'BA==',canister_id:'',
   effective_principal:effective(id),method,payload:base64(args)});
  assert(result.Ok,json(result));
  return {message:result.Ok,payload_bytes:args.byteLength};
 }
 async wait(message){return this.api('update/await_ingress_message',message);}
 async call(id,method,type,value,resultType){
  const {message,payload_bytes}=await this.submit(id,method,type,value);
  const reply=await this.wait(message);
  if(reply.Err)return {error:reply.Err,payload_bytes};
  assert(typeof reply.Ok==='string',json(reply));
  return {value:resultType?IDL.decode([resultType],Uint8Array.from(Buffer.from(reply.Ok,'base64')))[0]:null,payload_bytes};
 }
 async create(cycles){
  const type=IDL.Record({amount:IDL.Opt(IDL.Nat),
   settings:IDL.Opt(IDL.Record({freezing_threshold:IDL.Opt(IDL.Nat)}))});
  const reply=await this.call(null,'provisional_create_canister_with_cycles',type,
   {amount:[cycles],settings:[{freezing_threshold:[2592000n]}]},idRecord);
  assert(!reply.error,json(reply));
  return reply.value.canister_id;
 }
 async balance(id){
  const {cycles}=await this.api('read/get_cycles',{canister_id:base64(id.toUint8Array())});
  assert(Number.isSafeInteger(cycles));
  return BigInt(cycles);
 }
 async add(id,cycles){
  assert(cycles>=0n&&Number.isSafeInteger(amount(cycles)));
  if(cycles)await this.api('update/add_cycles',{canister_id:base64(id.toUint8Array()),amount:amount(cycles)});
 }
 async emulateStableFootprint(id){
  const response=await fetch(new URL('/blobstore/',root),{method:'POST',redirect:'error',
   signal:AbortSignal.timeout(90_000),headers:{'content-encoding':'gzip'},body:stableFixture});
  const hash=await response.text();
  assert(response.ok&&/^[0-9a-f]{64}$/.test(hash),hash);
  await this.api('update/set_stable_memory',{canister_id:base64(id.toUint8Array()),blob_id:base64(Buffer.from(hash,'hex'))});
 }
 async status(id){
  const before=await this.balance(id);
  const r=await this.call(id,'canister_status',idRecord,{canister_id:id},statusType);
  assert(!r.error,json(r));
  const after=await this.balance(id);
  const s=r.value;
  return {balance:after,measurement_debit:before-after,module_sha256:Buffer.from(s.module_hash[0]??[]).toString('hex'),
    memory_size:s.memory_size,idle_cycles_burned_per_day:s.idle_cycles_burned_per_day,
    estimated_freezing:s.idle_cycles_burned_per_day*s.settings.freezing_threshold/86400n,
    reserved_cycles:s.reserved_cycles,settings:s.settings,memory_metrics:s.memory_metrics};
 }
 async clear(id){
  const start=await this.balance(id);
  const r=await this.call(id,'clear_chunk_store',idRecord,{canister_id:id});
  assert(!r.error,json(r));
  return {debit:start-await this.balance(id),payload_bytes:r.payload_bytes};
 }
 async stage(id,bytes){
  const type=IDL.Record({canister_id:principal,chunk:blob});
  const start=await this.balance(id);
  const hashes=[],rows=[];
  const unique=new Set();
  let before=start;
  for(let offset=0;offset<bytes.length;offset+=CHUNK){
   const chunk=bytes.subarray(offset,offset+CHUNK),key=sha(chunk);
   hashes.push({hash:Buffer.from(key,'hex')});
   if(unique.has(key))continue;
   unique.add(key);
   const r=await this.call(id,'upload_chunk',type,{canister_id:id,chunk},hashRecord);
   assert(!r.error,json(r));
   assert.equal(Buffer.from(r.value.hash).toString('hex'),key);
   const after=await this.balance(id);
   rows.push({bytes:chunk.length,payload_bytes:r.payload_bytes,debit:before-after});
   before=after;
  }
  return {hashes,rows,unique:unique.size,bytes:bytes.length,delivery_sha256:sha(bytes),debit:start-before};
 }
 async install(id,bytes,stage,mode,observe){
  const args={mode:{[mode]:null},target_canister:id,store_canister:[id],chunk_hashes_list:stage.hashes,
   wasm_module_hash:digest(bytes),arg:noArg,sender_canister_version:[]};
  const before=await this.balance(id);
  const {message,payload_bytes}=await this.submit(id,'install_chunked_code',chunkInstall,args);
  const after_submit=await this.balance(id);
  let after_first_round;
  if(observe){
   await this.api('update/tick',{});
   after_first_round=await this.balance(id);
  }
  const r=await this.wait(message);
  const after=await this.balance(id);
  return {before,after_submit,after_first_round,after,debit:before-after,payload_bytes,error:r.Err??null};
 }
}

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
 await replica.emulateStableFootprint(id);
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
 const replica=new Replica();
 const confirm=new Replica();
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
