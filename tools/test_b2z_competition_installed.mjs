/** Loopback only. The SDK creates ephemeral signers and reveals only their public principals. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {existsSync,readFileSync,writeFileSync,renameSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {Actor,HttpAgent,HttpFetchErrorCode,TransportError} from '@icp-sdk/core/agent';
import {Principal} from '@icp-sdk/core/principal';
import {Ed25519KeyIdentity} from '@icp-sdk/core/identity';
import {accountIdentifier} from '../apps/b2z-observer/identity.mjs';
import {accountHistoryActor} from '../packages/protocol/index-history.mjs';
import {playerAliases,parse,stringify} from '../packages/agents/b2z/common.mjs';
import {allocatePlayer} from './b2z_funding.mjs';
import {GameExecutor,policyHash} from '../packages/agents/b2z/executor.mjs';
import {VerifiedObserver} from '../packages/agents/b2z/observer.mjs';
import {DfxGameLedger,gameTransfer} from '../packages/agents/b2z/ledger-dfx.mjs';
import {structureAction} from '../packages/agents/b2z/actions.mjs';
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
observer.refreshOnce=async options=>{
  if(options?.atomic)console.log('Preflight atomic observation requested');
  const r=await refreshOnce(options);
  console.log('Observed',r.status,String(r.snapshot.reference.head),String(r.snapshot.observed_ns),
    'age_ms',Date.now()-Number(r.snapshot.observed_ns/1000000n));
  return r;
};
await observer.refresh();
await observer.operational();
const {reference,operational}=observer.current;
for(const key of ['rules_hash','config_hash','schema_hash'])assert.equal(reference[key],RULES21_IDENTITY[key]);
save('first-observation.json',{reference,operational});
// Fixed disposable allowances cover distribution, entry and the requested
// number of builds including fees. Each decision still competes with Wait.
const builds=Number(process.env.B2Z_COMPETITION_BUILDS??0);
assert([0,1,3].includes(builds));
const buildTrial=builds>0;
const match=process.env.B2Z_COMPETITION_MATCH==='1';
assert(!match||!buildTrial);
const perPlayer=buildTrial?1020000n+BigInt(builds)*20000n:10000000n;
const expected=players.length*(1+builds);
const campaign={...parse(readFileSync('config/agents/pilot.proposed.json','utf8')),
  id:'disposable-rules21',schema:'b2z-campaign/2',revision:1,players,
  network:config.network,backend:config.canister_id,ledger:config.ledger,index:config.index,
  recipient:config.recipient,controlled_fixture_accounts:config.controlled_fixture_accounts,
  identity:{...RULES21_IDENTITY,epoch:reference.epoch},distribution_account:accountIdentifier(funding.getPrincipal().toText()),
  max_quantity:1,allowed_actions:buildTrial?['New','BuildReservoir']:['New'],min_action_interval_seconds:30,
  ...(match?{max_cannons_per_player:128,max_balls_per_player:64,max_quantity:64,
    allowed_actions:['New','Fire','Move','BuildReservoir','BuildDiverter','MoveDiverter','ReorientDiverter']}:{}),
  per_player_max_e8s:'10000000',per_action_max_e8s:'10000000',total_max_e8s:'100000000',duration_seconds:Number(process.env.B2Z_REHEARSAL_SECONDS)};
if(match)assert([3*3600,8*3600].includes(campaign.duration_seconds));
else assert.equal(campaign.duration_seconds,540*expected);
const started_ns=BigInt(Date.now())*1000000n;
const approval={campaign:campaign.id,limits_hash:policyHash(campaign),started_ns,
  expires_ns:started_ns+BigInt(campaign.duration_seconds)*1000000000n,aftermath:'leave_running'};

// Only this local test uses in-memory SDK signers. The production DFX adapter is never enabled.
async function sender(identity){
  const agent=await HttpAgent.create({identity,host:policy.host,rootKey:policy.rootKey,
    shouldFetchRootKey:false,shouldSyncTime:false,verifyQuerySignatures:true,retryTimes:0});
  return Actor.createActor(({IDL})=>{
    const tokens=IDL.Record({e8s:IDL.Nat64});
    const args=IDL.Record({memo:IDL.Nat64,amount:tokens,fee:tokens,from_subaccount:IDL.Opt(IDL.Vec(IDL.Nat8)),
      to:IDL.Vec(IDL.Nat8),created_at_time:IDL.Opt(IDL.Record({timestamp_nanos:IDL.Nat64}))});
    const blob=IDL.Vec(IDL.Nat8);
    const payment=IDL.Record({memo:IDL.Opt(blob),amount:IDL.Nat,fee:IDL.Opt(IDL.Nat),
      from_subaccount:IDL.Opt(blob),created_at_time:IDL.Opt(IDL.Nat64),
      to:IDL.Record({owner:IDL.Principal,subaccount:IDL.Opt(blob)})});
    return IDL.Service({
      icrc1_transfer:IDL.Func([payment],[IDL.Variant({Ok:IDL.Nat,Err:IDL.Reserved})],[]),
      transfer:IDL.Func([args],[IDL.Variant({Ok:IDL.Nat64,Err:IDL.Reserved})],[])});
  },{agent,canisterId:policy.ledger});
}
async function send(actor,to,amount,fee,memo,time){
  const result=await actor.transfer({to:Buffer.from(to,'hex'),amount:{e8s:amount},fee:{e8s:fee},memo,
    from_subaccount:[],created_at_time:[{timestamp_nanos:time}]});
  assert.equal(typeof result.Ok,'bigint','Local Ledger did not accept transfer');
  return result.Ok;
}
const ledger=new DfxGameLedger({policy,players,identityRoot:dir});
let lost=false, delayedPlan;
const attempted=new Map();
ledger.submit=async(plan,{canDispatch})=>{
  const build=plan.action.BuildReservoir;
  const type=Object.keys(plan.action)[0];
  assert(campaign.allowed_actions.includes(type));
  if(!match)assert((buildTrial && build) || plan.action.New);
  assert.equal(gameTransfer(plan,policy).method,structureAction(type)?'icrc1_transfer':'transfer');
  const attempt=match?policyHash(plan):plan.player+'/'+(build?'build-'+build.cell:'entry');
  const identity=identities.get(plan.player);
  assert.equal(accountIdentifier(identity.getPrincipal().toText()),plan.account);
  const actor=await sender(identity);
  // In the continuous witness rehearsal, cross the operational freshness
  // limit once during signer setup. The existing executor must deny this
  // attempt without sending it. The open match has no artificial delay.
  if(!match && lost && !delayedPlan){
    delayedPlan=policyHash(plan);
    // An async sleep lets the pilot refresh the sample while we wait.
    // Stall only this disposable Node process, using the real clock and
    // the unmodified authenticated observer. No polling callback can run
    // between measuring the age and invoking the synchronous guard.
    const snapshot=observer.current;
    const sampled=snapshot.operational_observed_at_ms;
    const before=Date.now()-sampled;
    assert(Number.isSafeInteger(before) && before>=0);
    if(before<15000){
      const cell=new Int32Array(new SharedArrayBuffer(4));
      assert.equal(Atomics.wait(cell,0,0,15010-before),'timed-out');
    }
    const after=Date.now()-sampled;
    assert.equal(observer.current,snapshot);
    console.log('Pre-sign operational sample',delayedPlan,{sampled,before,after});
    assert(after>=15000);
  }
  assert(canDispatch());
  if(!match && build){
    assert(attempted.has(plan.player+'/entry'));
    assert([...attempted.keys()].filter(a=>a.startsWith(plan.player+'/build-')).length<builds);
  }
  assert(!attempted.has(attempt));
  attempted.set(attempt,policyHash(plan));
  let block_index;
  assert.equal(plan.fee_e8s,10000n);
  if(structureAction(type)){
    if(build){
      assert.equal(plan.amount_e8s,10000n);
      assert.equal(plan.text_memo,'RESERVOIR '+build.cell);
    }
    const result=await actor.icrc1_transfer({
      to:{owner:Principal.fromText(policy.canister_id),subaccount:[]},
      fee:[plan.fee_e8s],amount:plan.amount_e8s,memo:[Buffer.from(plan.memo_hex,'hex')],
      created_at_time:[plan.created_at_time_ns],from_subaccount:[]});
    assert.equal(typeof result.Ok,'bigint','Local Ledger did not accept structure payment');
    block_index=result.Ok;
  }else block_index=await send(actor,plan.destination,plan.amount_e8s,plan.fee_e8s,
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
const operator={
  ledger,index,account:campaign.distribution_account,
  transfer:async args=>(await broker.transfer(args)).Ok,
  indexed:(account_identifier,block)=>until(async function indexed(){
    const result=await index.get_account_identifier_transactions({account_identifier,start:[],max_results:4n});
    return result.Ok.transactions.find(r=>r.id===block);
  },60000)
};
for(const p of players){
  const existing=await ledger.balance(p.account_identifier);
  assert.equal(existing,0n);
  const block=await allocatePlayer(executor,operator,p.alias,existing,perPlayer-fee,fee);
  assert.equal(await ledger.balance(p.account_identifier),perPlayer-fee);
  console.log('Allocated',p.alias,String(block));
}
assert.equal(await ledger.balance(campaign.distribution_account),100000000n-BigInt(players.length)*perPlayer);
assert.equal(executor.totals().total_e8s,10n*fee);
executor.close();
let retried=false;
if(match){
  // Inject one delivery failure before the first supervised read. The retry
  // must still traverse the real pinned replica and certificate verifier.
  const transport=observer.connection.client;
  let first=true;
  observer.connection.client={...transport,async observation(options){
    if(first){
      first=false;
      console.log('Controlled observation deadline before bootstrap');
      throw TransportError.fromCode(new HttpFetchErrorCode(new DOMException('controlled','TimeoutError')));
    }
    observer.connection.client=transport;
    assert(readFileSync(path('episodes.jsonl'),'utf8').split('\n').filter(Boolean)
      .map(line=>parse(line)).some(event=>event.kind==='query_timeout'&&event.attempt===1));
    retried=true;
    return transport.observation(options);
  }};
}
const browser=spawn('python3',['-B','tools/test_b2z_competition_browser.py',dir],{stdio:'inherit'});
const monitor=setInterval(()=>{
  if(match && BigInt(Date.now())*1000000n>=approval.expires_ns-600000000000n &&
      !existsSync(path('HOLD')))writeFileSync(path('HOLD'),'final reconciliation');
  if((!match || !existsSync(path('state.json')) || !Object.keys(read('state.json').witnessed).length) &&
      (browser.exitCode!==null || existsSync(path('browser/failure.json'))))writeFileSync(path('STOP'),'witness ended');
  if(!match && existsSync(path('state.json'))&&Object.keys(read('state.json').witnessed).length===expected)
    writeFileSync(path('STOP'),'all observed');
},1000);
try{
  await runPilot({campaign,approval,dir,browserDir,observer,ledger,qualifyEveryAction:!match});
  const state=read('state.json');
  assert.equal(Object.keys(state.witnessed).length,match?1:expected);
  const reopened=new GameExecutor({campaign,approval,journal,observer,ledger});
  assert(reopened.bootstrapConfirmed());
  assert(reopened.stopped());
  if(match){
    assert(BigInt(Date.now())*1000000n>=approval.expires_ns);
    assert(existsSync(path('HOLD')));
    assert(retried);
    assert(!existsSync(path('browser/failure.json')),'Inspect retained browser failure');
    assert(state.verified_samples>0,'No verified routine visual sample');
  }
  const journalRows=reopened.rows();
  // Check both unsigned paths against the durable trace, bounded Index
  // history, exact adapter call count and final balances below.
  const unsigned=journalRows.filter(r=>r.status==='cancelled');
  for(const row of unsigned){
    if(row.submitted_ns===null){
      assert.equal(row.error,'unsubmitted proposal expired');
    }else{
      const trace=reopened.db.prepare('SELECT kind,data FROM events WHERE plan_id=? ORDER BY seq').all(row.id);
      assert.deepEqual(trace.map(e=>e.kind),['prepared','submitting','dispatch_denied']);
      assert.equal(parse(trace.at(-1).data).reason,row.error);
      assert(![...attempted.values()].includes(row.id));
    }
    assert.equal(row.block_index,null);
    assert.equal(row.receipt,null);
    assert(!state.witnessed[row.id]);
    const history=await ledger.find(reopened.row(row.id).immutable);
    assert.equal(history.status,'not_found_in_bounded_history');
    if(!match)assert.equal(history.scanned,2+builds);
  }
  if(!match){
    const delayed=unsigned.find(r=>r.id===delayedPlan);
    assert(delayed?.submitted_ns);
    assert(['STALE_SNAPSHOT','STALE_OPERATIONAL_SAMPLE'].includes(delayed.error));
  }
  const rows=journalRows.filter(r=>r.status!=='cancelled');
  if(!match)assert.equal(rows.length,expected);
  else assert(rows.length>players.length,'No post-entry competition');
  assert.equal(attempted.size,rows.length);
  assert.equal(new Set(rows.map(r=>r.block_index)).size,rows.length);
  const spent=new Map();
  assert.equal(new Set(rows.map(r=>r.player)).size,10);
  for(const row of rows){
    if(match){
      assert(['applied','partially_applied','game_rejected'].includes(row.status));
      assert.equal(parse(row.receipt).receipt.position,BigInt(row.block_index));
    }else assert.equal(row.status,'applied');
    const plan=reopened.row(row.id).immutable;
    const found=await ledger.find(plan);
    assert.equal(found.status,'found');
    if(!match)assert.equal(found.scanned,2+builds);
    assert.equal(String(found.block_index),row.block_index);
    spent.set(plan.account,(spent.get(plan.account)??0n)+plan.full_cost_e8s);
    if(match && !state.witnessed[row.id])continue;
    const proof=read('browser/'+row.id+'.json');
    assert.equal(proof.status,'PASS');
    assert.equal(proof.plan_id,row.id);
    assert.equal(proof.activity.account,plan.account);
    assert(proof.activity.stamp.endsWith(' · Block '+row.block_index));
  }
  const totals=reopened.totals();
  assert.equal(totals.total_e8s,totals.distribution_fees_e8s+[...spent.values()].reduce((a,b)=>a+b,0n));
  assert.equal(totals.earmarked_e8s,perPlayer*BigInt(players.length));
  for(const p of players){
    const actions=rows.filter(r=>r.player===p.alias).map(r=>reopened.row(r.id).immutable.action);
    if(match)assert(actions[0].New);
    else{
      assert.equal(actions.filter(a=>a.New).length,1);
      assert.equal(actions.filter(a=>a.BuildReservoir).length,builds);
    }
    assert.equal(totals.players[p.alias],fee+spent.get(p.account_identifier));
    const remainder=perPlayer-fee-spent.get(p.account_identifier);
    assert.equal(await ledger.balance(p.account_identifier),remainder);
    if(buildTrial)assert.equal(remainder,0n);
  }
  assert(lost);
  save('competition-result.json',{status:'PASS',network:config.network,reference:observer.current.reference,
    mode:match?'open-match':'continuous-witness',
    expired_unsigned:unsigned.filter(r=>r.submitted_ns===null).map(r=>r.id),
    denied_before_signing:unsigned.filter(r=>r.submitted_ns!==null).map(r=>r.id),
    players:rows.map(r=>({alias:r.player,plan:r.id,block:r.block_index,status:r.status})),totals});
  reopened.close();
}finally{
  clearInterval(monitor);
  writeFileSync(path('browser-stop'),'finished');
}
