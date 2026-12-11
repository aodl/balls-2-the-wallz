/** Loopback only. The SDK creates ephemeral signers and reveals only their public principals. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Actor,HttpAgent} from '@icp-sdk/core/agent';
import {Ed25519KeyIdentity} from '@icp-sdk/core/identity';
import {accountIdentifier} from '../apps/b2z-observer/identity.mjs';
import {accountHistoryActor} from '../packages/protocol/index-history.mjs';
import {playerAliases,parse,stringify} from '../packages/agents/b2z/common.mjs';
import {GameExecutor,policyHash} from '../packages/agents/b2z/executor.mjs';
import {VerifiedObserver} from '../packages/agents/b2z/observer.mjs';
import {DfxGameLedger,gameTransfer} from '../packages/agents/b2z/ledger-dfx.mjs';
import {RESERVOIR_PROFILES} from '../packages/agents/b2z/policies.mjs';
import {RULES21_IDENTITY} from '../packages/kernels/b2z/world.mjs';
import {deploymentPolicy} from './fixtures/s14-local-deployment.mjs';
import {runPilot} from './b2z_pilot.mjs';

process.umask(0o077);
const dir=process.argv[2], path=name=>join(dir,name);
assert.equal(process.env.B2Z_COMPETITION_REHEARSAL,'1');
assert.equal(process.env.DFX_IDENTITY,'codex_local');
assert(!existsSync(path('journal.db')) && !existsSync(path('distribution.principal')));
const read=name=>parse(readFileSync(path(name),'utf8'));
const save=(name,data)=>writeFileSync(path(name),stringify(data)+'\n',{flag:'wx'});
async function until(fn,ms){
  const end=Date.now()+ms;
  do{
    const result=await fn();
    if(result)return result;
    await delay(500);
  }while(Date.now()<end);
  throw Error('Timed out awaiting '+fn.name);
}
const native=fileURLToPath(new URL('../native/target/release/native-conformance-v4',import.meta.url));
const digest=createHash('sha256').update(readFileSync(native)).digest('hex');
if(process.env.B2Z_AGENT_NATIVE_SHA256)assert.equal(digest,process.env.B2Z_AGENT_NATIVE_SHA256);
process.env.B2Z_AGENT_NATIVE=native;
process.env.B2Z_AGENT_NATIVE_SHA256=digest;
console.log('Disposable native forecast SHA256',digest);
const funding=Ed25519KeyIdentity.generate();
writeFileSync(path('distribution.tmp'),funding.getPrincipal().toText());
renameSync(path('distribution.tmp'),path('distribution.principal'));
await until(function installed(){return existsSync(path('metadata.json'));},90000);
const config=deploymentPolicy(read('metadata.json'));
const policy={...config,rootKey:Buffer.from(config.root_key_hex,'hex')};
const identities=new Map();
const players=playerAliases.map((alias,i)=>{
  const identity=Ed25519KeyIdentity.generate();
  identities.set(alias,identity);
  const principal=identity.getPrincipal().toText();
  return {alias,principal,account_identifier:accountIdentifier(principal),strategy:Object.keys(RESERVOIR_PROFILES)[i]};
});
save('players.json',{players});
const browserDir=path('browser');
mkdirSync(browserDir);
const observer=await VerifiedObserver.connect({policy,store:path('mirror'),
  trackAccounts:players.map(p=>p.account_identifier)});
// Capture real certificate progression independently of changes to the game root.
const refreshOnce=observer.refreshOnce.bind(observer);
observer.refreshOnce=async()=>{
  const r=await refreshOnce();
  console.log('Observed',r.status,String(r.snapshot.reference.head),String(r.snapshot.observed_ns),
    'age_ms',Date.now()-Number(r.snapshot.observed_ns/1000000n));
  return r;
};
await observer.refresh();
await observer.operational();
const {reference,operational}=observer.current;
for(const key of ['rules_hash','config_hash','schema_hash'])assert.equal(reference[key],RULES21_IDENTITY[key]);
save('first-observation.json',{reference,operational});
const campaign={...parse(readFileSync('config/agents/pilot.proposed.json','utf8')),
  id:'disposable-rules21',schema:'b2z-campaign/2',revision:1,players,
  network:config.network,backend:config.canister_id,ledger:config.ledger,index:config.index,
  recipient:config.recipient,controlled_fixture_accounts:config.controlled_fixture_accounts,
  identity:{...RULES21_IDENTITY,epoch:reference.epoch},distribution_account:accountIdentifier(funding.getPrincipal().toText()),
  max_quantity:1,allowed_actions:['New'],min_action_interval_seconds:30,
  per_player_max_e8s:'10000000',per_action_max_e8s:'10000000',total_max_e8s:'100000000',duration_seconds:3300};
const started_ns=BigInt(Date.now())*1000000n;
const approval={campaign:campaign.id,limits_hash:policyHash(campaign),started_ns,
  expires_ns:started_ns+3300000000000n,aftermath:'leave_running'};

// Only this local test uses in-memory SDK signers. The production DFX adapter is never enabled.
async function sender(identity){
  const agent=await HttpAgent.create({identity,host:policy.host,rootKey:policy.rootKey,
    shouldFetchRootKey:false,shouldSyncTime:false,verifyQuerySignatures:true,retryTimes:0});
  return Actor.createActor(({IDL})=>{
    const tokens=IDL.Record({e8s:IDL.Nat64});
    const args=IDL.Record({memo:IDL.Nat64,amount:tokens,fee:tokens,from_subaccount:IDL.Opt(IDL.Vec(IDL.Nat8)),
      to:IDL.Vec(IDL.Nat8),created_at_time:IDL.Opt(IDL.Record({timestamp_nanos:IDL.Nat64}))});
    return IDL.Service({transfer:IDL.Func([args],[IDL.Variant({Ok:IDL.Nat64,Err:IDL.Reserved})],[])});
  },{agent,canisterId:policy.ledger});
}
async function send(actor,to,amount,fee,memo,time){
  const result=await actor.transfer({to:Buffer.from(to,'hex'),amount:{e8s:amount},fee:{e8s:fee},memo,
    from_subaccount:[],created_at_time:[{timestamp_nanos:time}]});
  assert.equal(typeof result.Ok,'bigint','Local Ledger did not accept transfer');
  return result.Ok;
}
const ledger=new DfxGameLedger({policy,players,identityRoot:dir});
let lost=false;
const attempted=new Set();
ledger.submit=async(plan,{canDispatch})=>{
  assert.equal(gameTransfer(plan,policy).method,'transfer');
  const identity=identities.get(plan.player);
  assert.equal(accountIdentifier(identity.getPrincipal().toText()),plan.account);
  const actor=await sender(identity);
  assert(canDispatch());
  assert(!attempted.has(plan.player));
  attempted.add(plan.player);
  const block_index=await send(actor,plan.destination,plan.amount_e8s,plan.fee_e8s,
    BigInt('0x'+plan.memo_hex),plan.created_at_time_ns);
  console.log('Ledger accepted',plan.player,String(block_index));
  if(!lost){
    lost=true;
    throw Error('Deliberate lost response after Ledger acceptance');
  }
  return {status:'accepted',block_index};
};
const broker=await sender(funding);
const index=accountHistoryActor(await ledger.queryActor(),config.index);
const journal=path('journal.db');
const executor=new GameExecutor({campaign,approval,journal,observer,ledger});
assert.equal(await ledger.balance(campaign.distribution_account),100000000n);
const fee=await ledger.fee();
assert.equal(fee,10000n);
for(const p of players){
  const existing=await ledger.balance(p.account_identifier);
  assert.equal(existing,0n);
  const {id,plan}=executor.reserveAllocation(p.alias,existing,10000000n-fee,fee);
  const block=await send(broker,plan.to,plan.amount,fee,BigInt('0x'+id.slice(0,16)),plan.created_at_time_ns);
  const row=await until(async function indexed(){
    const result=await index.get_account_identifier_transactions({account_identifier:plan.to,start:[],max_results:4n});
    return result.Ok.transactions.find(r=>r.id===block);
  },60000);
  executor.confirmAllocation(id,row);
  assert.equal(await ledger.balance(plan.to),plan.amount);
  console.log('Allocated',p.alias,String(block));
}
assert.equal(await ledger.balance(campaign.distribution_account),0n);
assert.equal(executor.totals().total_e8s,10n*fee);
executor.close();
const browser=spawn('python3',['-B','tools/test_b2z_competition_browser.py',dir],{stdio:'inherit'});
const monitor=setInterval(()=>{
  if(browser.exitCode!==null || existsSync(path('browser/failure.json')))writeFileSync(path('STOP'),'witness ended');
  if(existsSync(path('state.json'))&&Object.keys(read('state.json').witnessed).length===10)
    writeFileSync(path('STOP'),'ten observed');
},1000);
try{
  await runPilot({campaign,approval,dir,browserDir,observer,ledger});
  const state=read('state.json');
  assert.equal(Object.keys(state.witnessed).length,10);
  const reopened=new GameExecutor({campaign,approval,journal,observer,ledger});
  const rows=reopened.rows();
  assert.equal(rows.length,10);
  assert.equal(new Set(rows.map(r=>r.player)).size,10);
  for(const row of rows){
    assert.equal(row.status,'applied');
    const plan=reopened.row(row.id).immutable;
    const found=await ledger.find(plan);
    assert.equal(found.status,'found');
    assert.equal(String(found.block_index),row.block_index);
    assert.equal(await ledger.balance(plan.account),10000000n-fee-plan.full_cost_e8s);
    assert.equal(read('browser/'+row.id+'.json').status,'PASS');
  }
  assert(lost);
  save('competition-result.json',{status:'PASS',network:config.network,reference:observer.current.reference,
    players:rows.map(r=>({alias:r.player,plan:r.id,block:r.block_index,status:r.status})),totals:reopened.totals()});
  reopened.close();
}finally{
  clearInterval(monitor);
  writeFileSync(path('browser-stop'),'finished');
}
