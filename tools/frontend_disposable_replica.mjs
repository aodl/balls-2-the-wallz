/** Shared disposable 13-node Application fixture. No production endpoints. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {gzipSync} from 'node:zlib';
import {IDL} from '@icp-sdk/core/candid';

export function disposableReplica(endpoint) {
const root=new URL(endpoint);
assert(root.protocol==='http:'&&root.hostname==='127.0.0.1'&&root.port&&root.pathname==='/'&&!root.search&&!root.hash&&!root.username&&!root.password);
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const CHUNK=1024*1024;
const OBSERVED_STABLE_BYTES=75_890_688;
// Disposable size fixture, containing no production bytes.
const stableFixture=gzipSync(Buffer.alloc(OBSERVED_STABLE_BYTES),{level:1});
const amount=value=>Number(value); // All experimental cycle amounts are safe JSON integers.
const base64=bytes=>Buffer.from(bytes).toString('base64');
const principal=IDL.Principal;
const blob=IDL.Vec(IDL.Nat8);
const idRecord=IDL.Record({canister_id:principal});
const hashRecord=IDL.Record({hash:blob});
const noArg=IDL.encode([],[]);
const installMode=IDL.Variant({install:IDL.Null,upgrade:IDL.Null,reinstall:IDL.Null});
const chunkInstall=IDL.Record({mode:installMode,target_canister:principal,store_canister:IDL.Opt(principal),
  chunk_hashes_list:IDL.Vec(hashRecord),wasm_module_hash:blob,arg:blob,sender_canister_version:IDL.Opt(IDL.Nat64)});
const statusType=IDL.Record({cycles:IDL.Nat,reserved_cycles:IDL.Nat,memory_size:IDL.Nat,
  idle_cycles_burned_per_day:IDL.Nat, module_hash:IDL.Opt(blob),
  memory_metrics:IDL.Record({wasm_memory_size:IDL.Nat,snapshots_size:IDL.Nat,stable_memory_size:IDL.Nat,wasm_chunk_store_size:IDL.Nat,wasm_binary_size:IDL.Nat}),
  settings:IDL.Record({controllers:IDL.Vec(principal),freezing_threshold:IDL.Nat,memory_allocation:IDL.Nat,compute_allocation:IDL.Nat})});
const json=object=>JSON.stringify(object,(_,v)=>typeof v==='bigint'?String(v):v,2)+'\n';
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
 signedQueryFetch(url,options){
  const requestUrl = new URL(url);
  assert.equal(requestUrl.origin,root.origin);
  return fetch(new URL(this.path+requestUrl.pathname+requestUrl.search,root),
   {...options,redirect:'error',signal:AbortSignal.timeout(90_000)});
 }
 async open({gateway=false}={}){
  const subnet={state_config:'New',instruction_config:'Production',cost_schedule:'Normal'};
  const [status,reply]=await request('/instances','POST',{subnet_config_set:{
   application:[subnet],...(gateway?{nns:subnet}:{}),
   system:[],verified_application:[]}});
  assert.equal(status,201,json(reply));
  assert(reply.Created,json(reply));
  this.path='/instances/'+reply.Created.instance_id;
  const topology=reply.Created.topology;
  assert.equal(Object.values(topology.subnet_configs).filter(s=>s.subnet_kind==='Application').length,1);
  return topology;
 }
 async openGateway(){
  const [,reply]=await request('/http_gateway','POST',{
   ip_addr:'127.0.0.1',forward_to:{PocketIcInstance:Number(this.path.split('/').at(-1))},
  });
  assert(reply.Created,json(reply));
  return 'http://127.0.0.1:'+reply.Created.port;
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
  let after_first_round,round_balances,r;
  if(observe==='rounds'){
   round_balances=[];
   for(let i=0;i<256;i++){
    await this.api('update/tick',{});
    round_balances.push(await this.balance(id));
    r=await this.api('read/ingress_status',{raw_message_id:message,raw_caller:null});
    if(r)break;
   }
   assert(r,'install did not finish within 256 observed replica rounds');
   after_first_round=round_balances[0];
  }else if(observe){
   await this.api('update/tick',{});
   after_first_round=await this.balance(id);
  }
  r??=await this.wait(message);
  const after=await this.balance(id);
  return {before,after_submit,after_first_round,round_balances,after,debit:before-after,payload_bytes,error:r.Err??null};
 }
}

return new Replica();
}
