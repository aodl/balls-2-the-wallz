import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Principal} from '@icp-sdk/core/principal';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';
import {parse,playerAliases,stringify} from '../../packages/agents/b2z/common.mjs';
import {GameExecutor,policyHash} from '../../packages/agents/b2z/executor.mjs';
import {decodeWorld,migrateCompetitiveReservoirs,migrateAuthorizationRows,migrateCompactReservoirs,
  RULES21_CONFIG,RULES21_IDENTITY} from '../../packages/kernels/b2z/world.mjs';

const load=path=>JSON.parse(readFileSync(new URL(path,import.meta.url)));
const joinAction={New:{quantity:1,angle:0}};
const players=playerAliases.map(alias=>{
  const principal=Principal.selfAuthenticating(new TextEncoder().encode(alias)).toText();
  return {alias,principal,account_identifier:accountIdentifier(principal)};
});
const [first, second]=playerAliases;
function setup(t,now=1000000000000n) {
  const dir=mkdtempSync(join(tmpdir(),'b2z-programme-'));
  const openExecutors=[];
  t.after(()=>{for(const e of openExecutors)if(e.db.isOpen)e.close();rmSync(dir,{recursive:true,force:true});});
  const campaign={...load('../../config/agents/pilot.proposed.json'),id:'test-programme',schema:'b2z-campaign/2',
    revision:1,network:'mock-local',players,distribution_account:accountIdentifier('aaaaa-aa'),
    bootstrap_player:first,identity:{...RULES21_IDENTITY,epoch:'a'.repeat(64)},
    per_player_max_e8s:'10000000',per_action_max_e8s:'10000000',total_max_e8s:'100000000',
    duration_seconds:604800};
  const prior=decodeWorld(Buffer.from(load('../fixtures/b2z-delegation-v18.json').execution.state,'hex'));
  const world=migrateCompetitiveReservoirs(migrateAuthorizationRows(migrateCompactReservoirs(prior)));
  const observer={current:{trust:'local-synthetic',world,configuration:RULES21_CONFIG,
    reference:{network:campaign.network,canister:campaign.backend,source_cursor:0n,...campaign.identity},
    source:{ledger:campaign.ledger,index:campaign.index,recipient:campaign.recipient}},
    receipts:[],async refresh(){return this.current;}};
  let calls=0;
  const started_ns=now,expires_ns=now+604800000000000n;
  const ledger={async fee(){return 10000n;},async balance(){return 9000000n;},
    async submit(plan,{canDispatch}){assert.ok(canDispatch());calls++;throw Error('uncertain after signing');},
    async find(){return {status:'not_found_in_bounded_history'};}};
  function open(c=campaign,override={}){
    const approval={campaign:c.id,limits_hash:policyHash(c),started_ns,expires_ns,aftermath:'leave_running',...override};
    const e=new GameExecutor({campaign:c,approval,journal:join(dir,'journal.db'),observer,ledger,
      clock:()=>now,localMock:true});
    openExecutors.push(e);
    return e;
  }
  return {dir,campaign,observer,ledger,open,advance:n=>now+=BigInt(n)*1000000000n,get calls(){return calls;}};
}
for(const size of [1,2,4,7])test('bounded sustained roster of '+size+' without placeholder identities',async t=>{
  const s=setup(t),subset=players.slice(-size);
  const c={...s.campaign,players:subset,bootstrap_player:subset[0].alias,max_outstanding:1,
    total_max_e8s:String(size*10000000)};
  const e=s.open(c);
  const player=c.bootstrap_player;
  e.reserveAllocation(player,9000000n,0n,0n);
  const p=await e.prepare_action(player,joinAction);
  assert.equal(p.plan.account,subset[0].account_identifier);
  e.close();
  assert.throws(()=>s.open({...c,revision:2,players:[players[0],...subset.slice(1)],bootstrap_player:first}),/IMMUTABLE_PROGRAMME/);
  assert.equal(s.open(c).action_status(p.plan_id).status,'prepared');
  assert.equal(s.calls,0);
});
test('smaller rosters retain the closed signer set, distinct accounts and proposal bound',t=>{
  const s=setup(t),c={...s.campaign,players:players.slice(0,2),max_outstanding:2};
  assert.throws(()=>s.open({...c,players:[]}),/PLAYER_COUNT/);
  assert.throws(()=>s.open({...c,players:[...players,players[0]]}),/PLAYER_COUNT/);
  assert.throws(()=>s.open({...c,max_outstanding:3}),/OUTSTANDING_LIMIT/);
  assert.throws(()=>s.open({...c,players:[players[0],{...players[1],alias:'operator'}]}),/PLAYER_ALIAS/);
  assert.throws(()=>s.open({...c,players:[players[0],{...players[0],alias:second}]}),/DISTINCT/);
});

test('ten immutable account bindings and one nonrenewable root across policy changes',async t=>{
  const s=setup(t),e=s.open(),c=s.campaign;
  assert.equal(c.players.length,10);
  assert.throws(()=>s.open({...c,players:[players[0],...players.slice(0,9)]}),/DISTINCT/);
  assert.throws(()=>s.open({...c,per_player_max_e8s:'10000001'}),/PLAYER_CEILING/);
  assert.throws(()=>s.open({...c,total_max_e8s:'100000001'}),/PROGRAMME_CEILING/);
  assert.throws(()=>s.open({...c,id:'new-period'}),/IMMUTABLE_PROGRAMME/);
  assert.throws(()=>s.open(c,{started_ns:1000000000001n}),/IMMUTABLE_PROGRAMME/);
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  const successor=s.open({...c,revision:2,identity:{...c.identity,epoch:'b'.repeat(64)}});
  assert.equal(successor.action_status(p.plan_id).status,'cancelled');
  await assert.rejects(e.prepare_action(second,joinAction),/POLICY_SUPERSEDED/);
  assert.throws(()=>s.open(),/POLICY_REVISION/);
  assert.equal(s.calls,0);
});
test('ambiguous liabilities survive restart, policy revision, clock rollback and expiry',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  assert.equal((await e.submit_action(p.plan_id,s.campaign.id)).status,'ambiguous');
  const reopened=s.open({...s.campaign,revision:2});
  assert.equal(reopened.totals().total_e8s,p.plan.full_cost_e8s);
  await assert.rejects(reopened.prepare_action(first,joinAction),/PLAYER_UNRESOLVED/);
  s.advance(-1);
  await assert.rejects(reopened.prepare_action(second,joinAction),/CLOCK_ROLLBACK/);
  s.advance(604801);
  await assert.rejects(reopened.prepare_action(second,joinAction),/PROGRAMME_EXPIRED/);
  assert.equal((await reopened.reconcile(p.plan_id)).status,'ambiguous');
  assert.equal(reopened.totals().total_e8s,p.plan.full_cost_e8s);
  assert.equal(s.calls,1);
});
test('earmarks include distribution fees without double counting gameplay principal',async t=>{
  const s=setup(t),e=s.open();
  assert.throws(()=>e.reserveAllocation(first,1n,9990000n,10000n),/ALLOCATION_LIMIT/);
  const {id,plan}=e.reserveAllocation(first,0n,9990000n,10000n);
  const next=s.open();
  assert.throws(()=>next.reserveAllocation(first,0n,9990000n,10000n),/ALREADY_RESERVED/);
  assert.throws(()=>next.reserveAllocation(second,0n,1n,10000n),/DISTRIBUTION_UNRESOLVED/);
  await assert.rejects(next.prepare_action(first,joinAction),/UNFUNDED/);
  const row={id:7n,transaction:{memo:BigInt('0x'+id.slice(0,16)),icrc1_memo:[],
    created_at_time:[{timestamp_nanos:plan.created_at_time_ns}],operation:{Transfer:{
      from:plan.from,to:plan.to,amount:{e8s:plan.amount},fee:{e8s:1n},spender:[]}}}};
  assert.throws(()=>next.confirmAllocation(id,row),/ALLOCATION_EVIDENCE/);
  row.transaction.operation.Transfer.fee.e8s=10000n;
  next.confirmAllocation(id,row);
  const p=await next.prepare_action(first,joinAction);
  const totals=next.totals();
  assert.equal(totals.earmarked_e8s,10000000n);
  assert.equal(totals.distribution_e8s,10000000n);
  assert.equal(totals.total_e8s,10000n+p.plan.full_cost_e8s);
  assert.equal(totals.players[first],totals.total_e8s);
  s.ledger.balance=async()=>0n;
  await assert.rejects(next.submit_action(p.plan_id,s.campaign.id),/INSUFFICIENT_PLAYER_FUNDS/);
  assert.equal(s.calls,0);
});
test('pending work, stale operating data and a changed head fence dispatch',async t=>{
  const s=setup(t),e=s.open(),world=s.observer.current;
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  world.operational={run:{running:true,pace:{admission_open:true},last_error:[],world_transition:false},
    source:{binding_checked:true,last_error:[],pending_records:1,admitted_to_exclusive:0n}};
  world.operational_observed_at_ms=1000000;
  await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/AUTHORITY_NOT_SETTLED/);
  world.operational.source.pending_records=0;
  s.advance(15);
  await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/STALE_OPERATIONAL/);
  world.operational_observed_at_ms+=15000;
  s.observer.current={...world,reference:{...world.reference,root:'later'}};
  await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/HEAD_CHANGED/);
  assert.equal(s.calls,0);
});
test('a mismatched transfer cannot clear a liability even at the expected position',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  s.ledger.submit=async()=>({status:'accepted',block_index:21n});
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  await e.submit_action(plan_id,s.campaign.id);
  const receipt={position:21n,status:'rejected',account:plan.account,amount:plan.amount_e8s,
    transfer:{to:plan.destination,spender:null,fee:plan.fee_e8s,created_at_ns:plan.created_at_time_ns,
      memo:null,legacy_memo:0n}};
  s.observer.receipts.push({receipt});
  s.observer.current={...s.observer.current,reference:{...s.observer.current.reference,source_cursor:22n}};
  assert.equal((await e.reconcile(plan_id)).status,'ledger_accepted');
  s.ledger.find=async()=>({status:'found',block_index:22n,record:{id:22n}});
  await assert.rejects(e.reconcile(plan_id),/INDEX_TRANSFER_MISMATCH/);
  s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
  await assert.rejects(e.reconcile(plan_id),/RECEIPT_TRANSFER_MISMATCH/);
  assert.equal(e.action_status(plan_id).status,'ledger_accepted');
  receipt.transfer.legacy_memo=BigInt('0x'+plan.memo_hex);
  assert.equal((await e.reconcile(plan_id)).status,'game_rejected');
  assert.equal(e.totals().total_e8s,plan.full_cost_e8s);
});

test('pre-funded ordinary player protects excess and reconciles the exact opening balance',async t=>{
  const s=setup(t),e=s.open();
  const opening=89730000n;
  assert.throws(()=>e.reserveAllocation(first,opening,1n,10000n),/ALLOCATION_LIMIT/);
  const {plan}=e.reserveAllocation(first,opening,0n,0n);
  assert.equal(plan.existing,opening);
  assert.equal(plan.earmark,10000000n);
  assert.equal(e.allocations().get(first).protected,79730000n);
  assert.equal(e.totals().distribution_e8s,0n);
  assert.equal(e.totals().earmarked_e8s,10000000n);
  const p=await e.prepare_action(first,joinAction);
  for(const delta of [-1n,1n]){
    s.ledger.balance=async()=>opening+delta;
    await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/PLAYER_BALANCE_RECONCILIATION/);
  }
  assert.equal(s.calls,0);
  s.ledger.balance=async()=>opening;
  assert.equal((await e.submit_action(p.plan_id,s.campaign.id)).status,'ambiguous');
  assert.equal(s.calls,1);
});

import {initializeOperations,operatingJournal} from '../../packages/agents/b2z/operations.mjs';
test('operations and player distribution cannot race or borrow one another’s reserves',t=>{
  const s=setup(t),e=s.open();
  const now=BigInt(Date.parse('2026-12-11T21:00:00Z'))*1000000n;
  initializeOperations(e.db,s.campaign.distribution_account,now);
  const j=operatingJournal(e.db,s.campaign.distribution_account,()=>now);
  const sample={target:'s5ir5-gqaaa-aaaas-amyna-cai',cyclesPerIcp:1000000000000n,
    shortfallCycles:100000000000n,walletBalance:300000000n,gameplayReserve:90000000n,
    recoveryReserve:0n,fee:10000n,observedNs:now,preflightSha256:'a'.repeat(64)};
  assert.throws(()=>j.reserve(sample),/SOLVENCY/);
  e.reserveAllocation(first,89730000n,0n,0n);
  j.reserve(sample);
  assert.throws(()=>e.reserveAllocation(second,0n,9990000n,10000n),/CONVERSION_UNRESOLVED/);
  const other=setup(t),worker=other.open();
  worker.reserveAllocation(first,0n,9990000n,10000n);
  initializeOperations(worker.db,other.campaign.distribution_account,now);
  const ledger=operatingJournal(worker.db,other.campaign.distribution_account,()=>now);
  assert.throws(()=>ledger.reserve(sample),/DISTRIBUTION_UNRESOLVED/);
});

test('a changed decision head cannot reserve funds before or during the fee query',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const ref=s.observer.current.reference;
  ref.root='old';
  await assert.rejects(e.prepare_action(first,joinAction,{expectedRoot:'older'}),/DECISION_HEAD_CHANGED/);
  s.ledger.fee=async()=>{ref.root='new';return 10000n;};
  await assert.rejects(e.prepare_action(first,joinAction,{expectedRoot:'old'}),/DECISION_HEAD_CHANGED/);
  assert.equal(e.rows().length,0);
  assert.equal(s.calls,0);
});

test('restart releases only expired, never dispatched proposals before computing available funds',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  assert.ok(e.totals().total_e8s>0n);
  assert.deepEqual(e.expireUnsubmitted(),[]);
  s.advance(s.campaign.proposal_ttl_seconds);
  const restarted=s.open();
  assert.deepEqual(restarted.expireUnsubmitted(),[p.plan_id]);
  assert.equal(restarted.totals().total_e8s,0n);
  const q=await restarted.prepare_action(first,joinAction);
  assert.equal((await restarted.submit_action(q.plan_id,s.campaign.id)).status,'ambiguous');
  s.advance(s.campaign.proposal_ttl_seconds+1);
  assert.deepEqual(restarted.expireUnsubmitted(),[]);
  assert.equal(restarted.totals().total_e8s,q.plan.full_cost_e8s);
  assert.equal(s.calls,1);
});

test('mainnet executor cannot select a replacement journal or disguise the network',t=>{
  const {campaign,observer}=setup(t);
  const ledger={policy:{network:'ic'}};
  const config={campaign,ledger,observer,journal:join(tmpdir(),'unused-b2z-journal.db')};
  assert.throws(()=>new GameExecutor(config),/LEDGER_NETWORK/);
  assert.throws(()=>new GameExecutor({...config,campaign:{...campaign,network:'ic'}}),/FIXED_PROGRAMME_JOURNAL/);
});

test('runner suspension during approval and immediately before signing can only deny dispatch',async t=>{
 const s=setup(t),e=s.open();
 e.reserveAllocation(first,9000000n,0n,0n);
 const p=await e.prepare_action(first,joinAction);
 let allowed=false;
 const dispatchAllowed=()=>allowed;
 await assert.rejects(e.submit_action(p.plan_id,s.campaign.id,{dispatchAllowed}),/PILOT_HELD_OR_STOPPING/);
 assert.equal(e.row(p.plan_id).status,'prepared');
 assert.equal(s.calls,0);
 allowed=true;
 let dispatches=0;
 s.ledger.submit=async(plan,{canDispatch})=>{
  allowed=false;
  if(canDispatch())dispatches++;
  throw Error('unexpected permission result');
 };
 const result=await e.submit_action(p.plan_id,s.campaign.id,{dispatchAllowed});
 assert.equal(result.status,'cancelled');
 assert.equal(result.error,'PILOT_HELD_OR_STOPPING');
 assert.equal(dispatches,0);
 assert.equal(e.totals().total_e8s,0n);
});

test('plan capacity is checked before insertion and leaves the journal readable',async t=>{
 const s=setup(t),e=s.open();
 e.reserveAllocation(first,9000000n,0n,0n);
 const rows=e.rows.bind(e);
 e.rows=()=>Array(16384).fill({status:'cancelled'});
 await assert.rejects(e.prepare_action(first,joinAction),/JOURNAL_PLAN_BOUND/);
 assert.equal(rows().length,0);
 assert.equal(s.open().rows().length,0);
});

import {DatabaseSync} from 'node:sqlite';
import {acquireRunner} from '../../packages/agents/b2z/runner-lock.mjs';
import {start} from '../../packages/agents/b2z/grant.mjs';

test('one journal survives suspension, operating credit, resumption and post-expiry reconciliation',async t=>{
  // Exercise the same lock and SQL transactions with a disposable journal.
  // Only the production wrapper selects the fixed programme path.
  const s=setup(t,start),wallet=s.campaign.distribution_account;
  const path=join(s.dir,'journal.db');
  let db=new DatabaseSync(path);
  initializeOperations(db,wallet,start);
  db.close();
  const pause=acquireRunner(s.dir);
  const e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  await assert.rejects(e.submit_action(plan_id,s.campaign.id,{dispatchAllowed:()=>false}),/HELD/);
  assert.throws(()=>acquireRunner(s.dir),/RUNNER_ALREADY_ACTIVE/);
  e.close();
  pause();

  const release=acquireRunner(s.dir);
  try{
    db=new DatabaseSync(path);
    const ops=operatingJournal(db,wallet,()=>start);
    const target=s.campaign.backend;
    const {id,plan:p}=ops.reserve({target,cyclesPerIcp:1000000000000n,shortfallCycles:100000000000n,
      walletBalance:200000000n,gameplayReserve:91000000n,recoveryReserve:10000000n,
      fee:10000n,observedNs:start,preflightSha256:'1'.repeat(64)});
    assert.throws(()=>acquireRunner(s.dir),/RUNNER_ALREADY_ACTIVE/);
    ops.recordTransfer(id,{id:7n,transaction:{memo:p.memo,icrc1_memo:[],
      created_at_time:[{timestamp_nanos:start}],operation:{Transfer:{
        from:wallet,to:p.to,fee:{e8s:p.fee},amount:{e8s:p.amount},spender:[]}}}});
    assert.equal(ops.beginNotification(id).block_index,7n);
    ops.settle(id,{burn:{id:8n,transaction:{operation:{Burn:{from:p.to,amount:{e8s:p.amount},spender:[]}}}},
      creditedCycles:100000000000n,walletAfter:189990000n,creditEvidence:{
        target,block:7n,observedCredit:100000000000n,settled:true,sha256:'2'.repeat(64)}});
  }finally{db.close();release();}

  const resume=acquireRunner(s.dir);
  try{
    const next=s.open();
    assert.equal(next.totals().total_e8s,plan.full_cost_e8s);
    // The settled conversion and its fee remain charged even if cash is replenished.
    assert.throws(()=>next.reserveAllocation(second,0n,9990000n,10000n,{
      operatingReserve:189990001n,walletBalance:300000000n,walletHead:7n,
      observedNs:start,preflightSha256:'3'.repeat(64)}),/OPERATING_CEILING/);
    assert.equal(next.allocations().has(second),false);
    assert.equal((await next.submit_action(plan_id,s.campaign.id)).status,'ambiguous');
    next.close();
    s.advance(604801);
    const end=s.open();
    await assert.rejects(end.prepare_action(first,joinAction),/PROGRAMME_EXPIRED/);
    end.emergency_stop();
    s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
    s.observer.current={...s.observer.current,reference:{...s.observer.current.reference,source_cursor:22n}};
    s.observer.receipts.push({receipt:{position:21n,status:'rejected',account:plan.account,
      amount:plan.amount_e8s,transfer:{to:plan.destination,spender:null,fee:plan.fee_e8s,
        created_at_ns:plan.created_at_time_ns,memo:null,legacy_memo:BigInt('0x'+plan.memo_hex)}}});
    assert.equal((await end.reconcile(plan_id)).status,'game_rejected');
    assert.equal(s.calls,1);
    assert.equal(end.totals().total_e8s,plan.full_cost_e8s);
    assert.equal(end.totals().earmarked_e8s,9000000n);
    assert.equal(operatingJournal(end.db,wallet,()=>start).inventory().committed,10010000n);
  }finally{resume();}
});

function pendingConversion(e,stage){
  const wallet=e.campaign.distribution_account,target=e.campaign.backend;
  const ops=operatingJournal(e.db,wallet,()=>start);
  const {id,plan:p}=ops.reserve({target,cyclesPerIcp:1000000000000n,shortfallCycles:100000000000n,
   walletBalance:200000000n,gameplayReserve:91000000n,recoveryReserve:10000000n,
   fee:10000n,observedNs:start,preflightSha256:'1'.repeat(64)});
  if(stage!=='transfer_pending')ops.recordTransfer(id,{id:7n,transaction:{memo:p.memo,icrc1_memo:[],
   created_at_time:[{timestamp_nanos:start}],operation:{Transfer:{
    from:wallet,to:p.to,fee:{e8s:p.fee},amount:{e8s:p.amount},spender:[]}}}});
  if(stage==='notify_pending')ops.beginNotification(id);
}
for(const stage of ['transfer_pending','transferred','notify_pending']){
 for(const prepared of [false,true]){
  test(`restart with ${stage} blocks gameplay ${prepared?'submission':'reservation'} until settlement`,async t=>{
   const s=setup(t,start),wallet=s.campaign.distribution_account,e=s.open();
   initializeOperations(e.db,wallet,start);
   e.reserveAllocation(first,9000000n,0n,0n);
   const proposal=prepared?await e.prepare_action(first,joinAction):null;
   pendingConversion(e,stage);
   e.close();
   const next=s.open();
   await assert.rejects(proposal?next.submit_action(proposal.plan_id,s.campaign.id):
     next.prepare_action(first,joinAction),/CONVERSION_UNRESOLVED/);
   assert.equal(s.calls,0);
   assert.equal(next.totals().total_e8s,proposal?.plan.full_cost_e8s??0n);
   s.advance(1+s.campaign.proposal_ttl_seconds);
   assert.deepEqual(next.expireUnsubmitted(),proposal?[proposal.plan_id]:[]);
   assert.equal(next.totals().total_e8s,0n);
   const inventory=operatingJournal(next.db,wallet,()=>start).inventory();
   assert.equal(inventory.committed,10010000n);
   assert.equal(inventory.pending.stage,stage);
  });
 }
}

test('a conversion discovered at the final guard denies permission before signing',async t=>{
 const s=setup(t,start),e=s.open();
 initializeOperations(e.db,s.campaign.distribution_account,start);
 e.reserveAllocation(first,9000000n,0n,0n);
 const {plan_id}=await e.prepare_action(first,joinAction);
 let allowed=false;
 s.ledger.submit=async(_, {canDispatch})=>{
  pendingConversion(e,'transfer_pending');
  allowed=canDispatch();
 };
 const result=await e.submit_action(plan_id,s.campaign.id);
 assert.equal(allowed,false);
 assert.equal(result.status,'cancelled');
 assert.equal(e.row(plan_id).error,'CONVERSION_UNRESOLVED');
 assert.equal(e.totals().total_e8s,0n);
});

test('unsettled operating spend leaves gameplay reconciliation available after restart',async t=>{
 const s=setup(t,start),e=s.open();
 initializeOperations(e.db,s.campaign.distribution_account,start);
 e.reserveAllocation(first,9000000n,0n,0n);
 const {plan_id,plan}=await e.prepare_action(first,joinAction);
 assert.equal((await e.submit_action(plan_id,s.campaign.id)).status,'ambiguous');
 pendingConversion(e,'notify_pending');
 e.close();
 const next=s.open();
 s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
 assert.equal((await next.reconcile(plan_id)).status,'awaiting_game');
 assert.equal(next.totals().total_e8s,plan.full_cost_e8s);
 assert.equal(s.calls,1);
 assert.equal(operatingJournal(next.db,s.campaign.distribution_account,()=>start).inventory().pending.stage,'notify_pending');
});

import {allocatePlayer} from '../../tools/b2z_funding.mjs';

test('shared cash must cover operating recovery as well as undistributed gameplay',async t=>{
  const now=BigInt(Date.parse('2026-12-16T10:00:00Z'))*1000000n;
  const s=setup(t,now),e=s.open(),wallet=s.campaign.distribution_account;
  initializeOperations(e.db,wallet,now);
  const preflight={operatingReserve:50000000n,observedNs:now,preflightSha256:'d'.repeat(64)};
  let cash=149999999n,sends=0;
  const operator={account:wallet,
    ledger:{balance:async account=>account===wallet?cash:0n,fee:async()=>10000n},
    index:{get_account_identifier_transactions:async()=>({Ok:{balance:cash,transactions:[{id:17n}]}})},
    async transfer(){sends++;throw Error('response lost');}};
  const allocate=proof=>allocatePlayer(e,operator,first,0n,9990000n,10000n,proof);
  await assert.rejects(allocate(preflight),/DISTRIBUTION_SOLVENCY/);
  cash++;
  await assert.rejects(allocate(),/OPERATING_PREFLIGHT_REQUIRED/);
  await assert.rejects(allocate({...preflight,observedNs:now-60000000000n}),/STALE_OPERATING_PREFLIGHT/);
  await assert.rejects(allocate({...preflight,observedNs:now+1n}),/STALE_OPERATING_PREFLIGHT/);
  await assert.rejects(allocate({...preflight,preflightSha256:''}),/PREFLIGHT_EVIDENCE/);
  await assert.rejects(allocate({...preflight,operatingReserve:-1n}),/OPERATING_CEILING/);
  await assert.rejects(allocate({...preflight,operatingReserve:200000001n}),/OPERATING_CEILING/);
  assert.equal(sends,0);
  assert.equal(e.allocations().size,0);
  await assert.rejects(allocate(preflight),/response lost/);
  e.close();
  const reopened=s.open(),a=reopened.allocations().get(first);
  assert.equal(a.settled,false);
  assert.deepEqual(a.plan.solvency,{...preflight,walletBalance:cash,walletHead:17n});
  assert.equal(operatingJournal(reopened.db,wallet,()=>now).inventory().committed,0n);
  assert.equal(reopened.totals().earmarked_e8s,10000000n);
  await assert.rejects(allocatePlayer(reopened,operator,first,0n,9990000n,10000n,preflight),/ALREADY_RESERVED/);
  assert.equal(sends,1);
});

test('operator distributes only against a fresh reservation and never repeats a lost transfer',async t=>{
  const s=setup(t),e=s.open();
  let sends=0;
  let cash=89999999n;
  const operator={account:s.campaign.distribution_account,
    ledger:{balance:async account=>account===operator.account?cash:
      account===players[0].account_identifier?11000000n:0n,fee:async()=>10000n},
    index:{get_account_identifier_transactions:async()=>({Ok:{balance:cash,transactions:[{id:1n}]}})},
    async transfer(args){
    sends++;
    const a=e.allocations().get(second);
    assert.equal(a.settled,false);
    assert.equal(args.to.toString('hex'),players[1].account_identifier);
    assert.equal(args.amount.e8s,9990000n);
    assert.equal(args.fee.e8s,10000n);
    assert.equal(args.memo,BigInt('0x'+a.id.slice(0,16)));
    assert.equal(args.created_at_time[0].timestamp_nanos,a.plan.created_at_time_ns);
    throw Error('response lost');
  }};
  await assert.rejects(allocatePlayer(e,operator,first,12000000n,0n,0n),/ALLOCATION_BALANCE/);
  assert.equal(e.allocations().size,0);
  assert.equal(await allocatePlayer(e,operator,first,11000000n,0n,0n),null);
  await assert.rejects(allocatePlayer(e,operator,second,0n,9990000n,10000n),/DISTRIBUTION_SOLVENCY/);
  assert.equal(e.allocations().has(second),false);
  assert.equal(sends,0);
  cash=90000000n;
  await assert.rejects(allocatePlayer(e,operator,second,0n,9990000n,10000n),/response lost/);
  e.close();
  const restart=s.open();
  await assert.rejects(allocatePlayer(restart,operator,second,0n,9990000n,10000n),/ALREADY_RESERVED/);
  const {id,plan}=restart.allocations().get(second);
  restart.close();
  s.advance(604801);
  const options={campaign:s.campaign,approval:e.approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    observer:{history:[],stop(){}},ledger:{policy:{network:s.campaign.network}}};
  const status=()=>parse(readFileSync(join(s.dir,'status.json'),'utf8'));
  await runPilot(options);
  assert.equal(status().stage,'reconciliation-pending');
  assert.equal(status().players[1].pending_allocation_id,id);
  assert.deepEqual(status().players[1].pending_ids,[]);
  assert.equal(status().budgets.earmarked_e8s,20000000n);
  assert.equal(status().budgets.total_e8s,10000n);

  // Only the operator can supply the original distribution evidence.
  const settled=s.open();
  settled.confirmAllocation(id,{id:7n,transaction:{memo:BigInt('0x'+id.slice(0,16)),icrc1_memo:[],
    created_at_time:[{timestamp_nanos:plan.created_at_time_ns}],operation:{Transfer:{
      from:plan.from,to:plan.to,amount:{e8s:plan.amount},fee:{e8s:plan.fee},spender:[]}}}});
  settled.close();
  await runPilot(options);
  assert.equal(status().stage,'stopped');
  assert.equal(status().players[1].pending_allocation_id,null);
  assert.equal(status().budgets.earmarked_e8s,20000000n);
  assert.equal(status().budgets.total_e8s,10000n);
  assert.equal(sends,1);
});

test('operational freshness lost inside the final permission check leaves no uncertain dispatch',async t=>{
  const s=setup(t),e=s.open(),world=s.observer.current;
  e.reserveAllocation(first,9000000n,0n,0n);
  world.operational={run:{running:true,pace:{admission_open:true},last_error:[],world_transition:false},
    source:{binding_checked:true,last_error:[],pending_records:0,admitted_to_exclusive:0n}};
  world.operational_observed_at_ms=1000000;
  const p=await e.prepare_action(first,joinAction);
  s.advance(14);
  let dispatches=0;
  s.ledger.submit=async(plan,{canDispatch})=>{
    s.advance(1);
    if(canDispatch())dispatches++;
    throw Error('unexpected return from final gate');
  };
  const result=await e.submit_action(p.plan_id,s.campaign.id);
  assert.equal(dispatches,0);
  assert.equal(result.status,'cancelled');
  assert.equal(result.error,'STALE_OPERATIONAL_SAMPLE');
  assert.equal(e.row(p.plan_id).submitted_ns,'1014000000000');
  assert.equal(result.reserved_or_spent_e8s,0n);
  const restarted=s.open();
  assert.equal(restarted.action_status(p.plan_id).status,'cancelled');
  assert.deepEqual(restarted.db.prepare('SELECT kind FROM events WHERE plan_id=? ORDER BY seq')
    .all(p.plan_id).map(r=>r.kind),['prepared','submitting','dispatch_denied']);
  await assert.rejects(restarted.submit_action(p.plan_id,s.campaign.id),/NO_FRESH_TRANSFER/);
});

test('a signer cannot turn an uncertain dispatch into a cancellation by echoing a guard error',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  let calls=0;
  s.ledger.submit=async(plan,{canDispatch})=>{
    assert.ok(canDispatch());
    calls++;
    assert.throws(canDispatch,/DISPATCH_ALREADY_CHECKED/);
    throw Error('STALE_OPERATIONAL_SAMPLE');
  };
  const result=await e.submit_action(p.plan_id,s.campaign.id);
  assert.equal(calls,1);
  assert.equal(result.status,'ambiguous');
  assert.equal(result.reserved_or_spent_e8s,p.plan.full_cost_e8s);
  assert.equal((await s.open().reconcile(p.plan_id)).status,'ambiguous');
});

test('sustained submission rechecks admission before Ledger reads even with a recent cached status',async t=>{
  const {VerifiedObserver}=await import('../../packages/agents/b2z/observer.mjs');
  const s=setup(t), e=s.open();
  let reads=0, open=true;
  const status=new VerifiedObserver({connection:{async readStatus(){
    reads++;
    return {run:{running:true,pace:{admission_open:open},last_error:[],world_transition:false},
      source:{binding_checked:true,last_error:[],pending_records:0,admitted_to_exclusive:0n}};
  }}});
  s.observer.operational=async options=>{
    const current=s.observer.current;
    current.operational=await status.operational(options);
    current.operational_observed_at_ms=1000000;
  };
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  open=false;
  s.ledger.fee=async()=>assert.fail('closed admission must stop before Ledger checks');
  await s.observer.operational();
  assert.equal(reads,1);
  await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/GAME_ADMISSION_CLOSED/);
  assert.equal(reads,2);
  assert.equal(s.calls,0);
  assert.equal(e.row(p.plan_id).status,'prepared');
});

test('final stop at expiry closes only the never-submitted reservation across restart',async t=>{
  const s=setup(t), e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  s.advance(604799);
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  s.advance(1);
  assert.equal(e.isApproved(),false);
  assert.equal(e.totals().total_e8s,plan.full_cost_e8s);
  const stopped=e.emergency_stop();
  e.close();
  const next=s.open();
  assert.equal(next.stopped(),true);
  assert.equal(next.row(plan_id).submitted_ns,null);
  assert.equal(next.row(plan_id).block_index,null);
  assert.equal(next.row(plan_id).status,'cancelled');
  assert.equal(stopped.liabilities.total_e8s,0n);
  assert.equal(next.totals().earmarked_e8s,9000000n);
  assert.equal(next.emergency_stop().liabilities.total_e8s,0n);
  await assert.rejects(next.submit_action(plan_id,s.campaign.id),/CAMPAIGN_NOT_APPROVED/);
  assert.equal(s.calls,0);
});

test('stop during final balance check prevents handoff and records one cancellation',async t=>{
  const s=setup(t), e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const {plan_id}=await e.prepare_action(first,joinAction);
  s.ledger.balance=async()=>{e.emergency_stop();return 9000000n;};
  await assert.rejects(e.submit_action(plan_id,s.campaign.id),/EMERGENCY_STOP/);
  e.emergency_stop();
  assert.equal(s.calls,0);
  assert.equal(e.action_status(plan_id).status,'cancelled');
  assert.equal(e.db.prepare("SELECT count(*) AS n FROM events WHERE plan_id=? AND kind='proposal_stopped_before_dispatch'").get(plan_id).n,1);
});

test('a contradictory prepared record fails closeout without clearing the durable stop',async t=>{
  const s=setup(t), e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  e.db.prepare("UPDATE plans SET block_index='17' WHERE id=?").run(plan_id);
  assert.throws(()=>e.emergency_stop(),/UNSUBMITTED_PROPOSAL_REQUIRED/);
  const next=s.open();
  assert.ok(next.stopped());
  assert.equal(next.totals().total_e8s,plan.full_cost_e8s);
  assert.equal(next.row(plan_id).block_index,'17');
  assert.equal(s.calls,0);
});

test('a stopped handoff stays charged across restart and a delayed receipt after expiry',async t=>{
  const s=setup(t), e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  let sends=0;
  s.ledger.submit=async(_, {canDispatch})=>{
    assert.ok(canDispatch());
    sends++;
    assert.equal(e.emergency_stop().liabilities.total_e8s,plan.full_cost_e8s);
    throw Error('lost reply');
  };
  assert.equal((await e.submit_action(plan_id,s.campaign.id)).status,'ambiguous');
  e.close();
  s.advance(604801);
  const next=s.open();
  assert.equal(next.emergency_stop().liabilities.total_e8s,plan.full_cost_e8s);
  s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
  assert.equal((await next.reconcile(plan_id)).status,'awaiting_game');
  assert.equal(next.emergency_stop().liabilities.total_e8s,plan.full_cost_e8s);
  s.advance(4500);
  s.observer.current={...s.observer.current,reference:{...s.observer.current.reference,source_cursor:22n}};
  assert.equal((await next.reconcile(plan_id)).status,'outcome_unavailable');
  assert.equal(next.emergency_stop().liabilities.total_e8s,plan.full_cost_e8s);
  s.observer.receipts.push({receipt:{position:21n,status:'applied',account:plan.account,
    amount:plan.amount_e8s,transfer:{to:plan.destination,spender:null,fee:plan.fee_e8s,
      created_at_ns:plan.created_at_time_ns,memo:null,legacy_memo:BigInt('0x'+plan.memo_hex)}}});
  assert.equal((await next.reconcile(plan_id)).status,'applied');
  assert.equal(next.totals().total_e8s,plan.full_cost_e8s);
  assert.equal(sends,1);
});
import {competitiveTurns,playerEligibility,runPilot} from '../../tools/b2z_pilot.mjs';

for(const [loss,reason] of [['head','HEAD_CHANGED_REPREPARE'],['expiry','PROPOSAL_EXPIRED'],['hold','PILOT_HELD_OR_STOPPING']]){
 test('unsigned '+loss+' during signer lookup preserves eligibility across restart',async t=>{
  const s=setup(t),e=s.open();
  s.observer.current.reference.root='start';
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  let allowed=true,dispatches=0;
  s.ledger.submit=async(plan,{canDispatch})=>{
    if(loss==='head')s.observer.current={...s.observer.current,
      reference:{...s.observer.current.reference,root:'advanced'}};
    if(loss==='expiry')s.advance(s.campaign.proposal_ttl_seconds);
    if(loss==='hold')allowed=false;
    if(!canDispatch())return {status:'rejected',error:'Cancelled before signing/dispatch'};
    dispatches++;
    throw Error('unexpected permission');
  };
  const result=await e.submit_action(p.plan_id,s.campaign.id,{dispatchAllowed:()=>allowed});
  assert.equal(dispatches,0);
  e.close();
  const next=s.open();
  assert.deepEqual(playerEligibility(first,next.rows(),next.allocations().get(first)),{firstEntry:true});
  assert.equal(result.status,'cancelled');
  assert.equal(result.error,reason);
  assert.equal(next.totals().total_e8s,0n);
  await assert.rejects(next.submit_action(p.plan_id,s.campaign.id),/NO_FRESH_TRANSFER/);
  s.advance(61);
  const fresh=await next.prepare_action(first,joinAction);
  assert.notEqual(fresh.plan_id,p.plan_id);
 });
}

test('a Ledger refusal after permission stays distinct from unsigned cancellation',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  s.ledger.submit=async(plan,{canDispatch})=>{
    assert.ok(canDispatch());
    return {status:'rejected',error:'Cancelled before signing/dispatch'};
  };
  assert.equal((await e.submit_action(p.plan_id,s.campaign.id)).status,'ledger_rejected');
  assert.deepEqual(playerEligibility(first,e.rows(),e.allocations().get(first)),{blocked:'ledger_rejected'});
});

test('a superseding world invalidates the old decision before pricing or population checks',async t=>{
  const s=setup(t),e=s.open({...s.campaign,max_cannons_per_player:1});
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  const old=s.observer.current;
  s.observer.current={...old,reference:{...old.reference,root:'later'},
    world:{...old.world,cannons:[...old.world.cannons,{account:players[0].account_identifier}]}};
  await assert.rejects(e.submit_action(p.plan_id,s.campaign.id),/HEAD_CHANGED_REPREPARE/);
  assert.equal(e.action_status(p.plan_id).status,'prepared');
  assert.equal(s.calls,0);
});

for(const loss of ['stop','campaign expiry']){
 test(loss+' inside permission denies signing and cannot restart play',async t=>{
  const s=setup(t),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  let dispatches=0;
  s.ledger.submit=async(plan,{canDispatch})=>{
    if(loss==='stop')e.emergency_stop();else s.advance(604800);
    if(canDispatch())dispatches++;
    throw Error('unexpected permission');
  };
  const result=await e.submit_action(p.plan_id,s.campaign.id);
  assert.equal(dispatches,0);
  assert.equal(result.status,'cancelled');
  assert.equal(result.error,'PROGRAMME_EXPIRED_OR_STOPPED');
  e.close();
  const next=s.open();
  assert.equal(next.totals().total_e8s,0n);
  await assert.rejects(next.prepare_action(first,joinAction),
    {message:loss==='stop'?'EMERGENCY_STOP':'PROGRAMME_EXPIRED_OR_STOPPED'});
  assert.equal(next.rows().length,1);
 });
}

test('a late submission defers only its player until the executor interval after restart',async t=>{
  const s=setup(t);
  s.campaign.min_action_interval_seconds=90;
  const e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  s.ledger.submit=async()=>({status:'accepted',block_index:21n});
  s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
  const decision=1000000;
  s.advance(10); // observation and forecast before preparation
  const {plan_id,plan}=await e.prepare_action(first,joinAction);
  await e.submit_action(plan_id,s.campaign.id);
  s.observer.receipts.push({receipt:{position:21n,status:'rejected',account:plan.account,amount:plan.amount_e8s,
    transfer:{to:plan.destination,spender:null,fee:plan.fee_e8s,created_at_ns:plan.created_at_time_ns,
      memo:null,legacy_memo:BigInt('0x'+plan.memo_hex)}}});
  s.observer.current={...s.observer.current,reference:{...s.observer.current.reference,source_cursor:22n}};
  assert.equal((await e.reconcile(plan_id)).status,'game_rejected');
  e.close();
  const next=s.open();
  const state={last_decision:{[first]:decision},paused_players:{},baselines:{[first]:{root:'before'}}};
  const turns=elapsed=>competitiveTurns(s.campaign,state,{bootstrap:true,root:'after',
    now:decision+elapsed,rows:next.rows()}).map(p=>p.alias);
  s.advance(82);
  await assert.rejects(next.prepare_action(first,joinAction),/ACTION_RATE_LIMIT/);
  assert.equal(next.rows().length,1);
  assert.equal(next.totals().total_e8s,plan.full_cost_e8s);
  assert.ok(turns(92000).includes(second));
  assert.ok(!turns(92000).includes(first));
  assert.ok(!turns(99999).includes(first));
  s.advance(8);
  assert.ok(turns(100000).includes(first));
  await next.prepare_action(first,joinAction);
  assert.equal(next.rows().length,2);
});

test('runner restarted after expiry stops and reconciles without reopening play',async t=>{
  const s=setup(t),e=s.open(),approval=e.approval;
  e.reserveAllocation(first,9000000n,0n,0n);
  e.reserveAllocation(second,9000000n,0n,0n);
  const paid=await e.prepare_action(first,joinAction);
  assert.equal((await e.submit_action(paid.plan_id,s.campaign.id)).status,'ambiguous');
  const unused=await e.prepare_action(second,joinAction);
  e.close();
  s.advance(604801);
  let reads=0;
  const ledger={policy:{network:s.campaign.network},async find(plan){
    assert.equal(plan.player,first);
    reads++;
    return {status:'not_found_in_bounded_history'};
  }};
  const options={campaign:s.campaign,approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    observer:{history:[],stop(){}},ledger};
  await runPilot(options);
  const next=s.open();
  assert.equal(next.stopped(),true);
  assert.equal(next.action_status(unused.plan_id).status,'cancelled');
  assert.equal(next.action_status(paid.plan_id).status,'ambiguous');
  assert.equal(next.totals().total_e8s,paid.plan.full_cost_e8s);
  assert.equal(reads,1);
  assert.equal(s.calls,1);

  const status=()=>JSON.parse(readFileSync(join(s.dir,'status.json'),'utf8'));
  assert.equal(status().stage,'reconciliation-pending');
  assert.deepEqual(status().players[0].pending_ids,[paid.plan_id]);
  // The existing executor can settle the original payment after expiry.
  const {plan}=paid;
  s.ledger.find=async()=>({status:'found',block_index:21n,record:{id:21n}});
  s.observer.current={...s.observer.current,reference:{...s.observer.current.reference,source_cursor:22n}};
  s.observer.receipts.push({receipt:{position:21n,status:'rejected',account:plan.account,
    amount:plan.amount_e8s,transfer:{to:plan.destination,spender:null,fee:plan.fee_e8s,
      created_at_ns:plan.created_at_time_ns,memo:null,legacy_memo:BigInt('0x'+plan.memo_hex)}}});
  // Simulate a stop after the journal commits but before the runner logs the result.
  const settled=await next.reconcile(paid.plan_id);
  assert.equal(settled.status,'game_rejected');
  next.close();
  await runPilot(options);
  await runPilot(options);
  const results=readFileSync(join(s.dir,'episodes.jsonl'),'utf8').trim().split('\n')
    .map(line=>parse(line)).filter(row=>row.kind==='final_reconciliation');
  assert.deepEqual(results.map(row=>row.outcome.status),['ambiguous','game_rejected']);
  assert.equal(results[1].plan_id,paid.plan_id);
  assert.deepEqual(results[1].outcome,settled);
  assert.equal(status().stage,'stopped');
  assert.deepEqual(status().players[0].pending_ids,[]);
  assert.equal(s.open().totals().total_e8s,paid.plan.full_cost_e8s);
  assert.equal(s.calls,1);
  assert.equal(reads,1);
});

test('runner resumes an interrupted durable stop before approval expiry',async t=>{
  const s=setup(t,BigInt(Date.now())*1000000n),e=s.open();
  e.reserveAllocation(first,9000000n,0n,0n);
  const unused=await e.prepare_action(first,joinAction);
  e.event=()=>{throw Error('interrupted after stop commit');};
  assert.throws(()=>e.emergency_stop(),/interrupted/);
  assert.ok(e.stopped() && e.isApproved());
  assert.equal(e.row(unused.plan_id).status,'prepared');
  e.close();
  await runPilot({campaign:s.campaign,approval:e.approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    observer:{history:[],stop(){}},ledger:{policy:{network:s.campaign.network}}});
  const next=s.open();
  assert.ok(next.stopped());
  assert.equal(next.row(unused.plan_id).status,'cancelled');
  assert.equal(next.totals().total_e8s,0n);
  assert.equal(s.calls,0);
});

import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {existsSync,writeFileSync} from 'node:fs';

for(const tool of ['pilot','executor'])test(tool+' rejects an invalid live journal before reading the receipt mirror',t=>{
  const s=setup(t),path=name=>join(s.dir,name);
  writeFileSync(path('campaign.json'),JSON.stringify({...s.campaign,network:'ic'}));
  writeFileSync(path('approval.json'),'{}');
  writeFileSync(path('floor.json'),'{');
  const launch=()=>spawnSync(process.execPath,[
    '--import','data:text/javascript,globalThis.fetch=()=>{throw Error("NETWORK_DISABLED")}',
    fileURLToPath(new URL('../../tools/b2z_'+tool+'.mjs',import.meta.url)),
    '--campaign',path('campaign.json'),'--approval',path('approval.json'),
    '--directory',s.dir,'--browser-directory',path('browser'),'--store',s.dir,
    '--journal',path('journal.db'),'--stdio'],
    {encoding:'utf8',timeout:15000,env:{PATH:process.env.PATH,DFX_IDENTITY:'codex_local',
      B2Z_PLAYER_DFX_ROOT:'/home/disabled-player-store'}});
  const result=launch();
  assert.ifError(result.error);
  assert.equal(result.status,1);
  assert.match(result.stderr,/FIXED_PROGRAMME_JOURNAL/);
  assert.ok(!existsSync(path('journal.db')));
  if(tool==='pilot'){
    writeFileSync(path('campaign.json'),JSON.stringify(load('../../config/agents/pilot.proposed.json')));
    const release=acquireRunner(s.dir);
    try{assert.match(launch().stderr,/RUNNER_ALREADY_ACTIVE/);}finally{release();}
    assert.ok(!existsSync(path('journal.db')));
    const owner=launch();
    assert.equal(owner.status,1);
    assert.match(owner.stderr,/JSON/);
    assert.equal(parse(readFileSync(path('status.json'),'utf8')).stage,'failed-safe');
    acquireRunner(s.dir)();
  }
});

test('termination while restoring the mirror holds the same campaign before any turn',async t=>{
  const s=setup(t,BigInt(Date.now())*1000000n),e=s.open();
  e.close();
  let locked=false;
  await runPilot({campaign:s.campaign,approval:e.approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    store:s.dir,observer:{history:[],stop(){},async restoreFloor(store){
      assert.equal(store,s.dir);
      assert.throws(()=>acquireRunner(s.dir),/RUNNER_ALREADY_ACTIVE/);
      locked=true;
      process.emit('SIGTERM','SIGTERM');
    }},ledger:{policy:{network:s.campaign.network}}});
  assert.ok(locked && existsSync(join(s.dir,'HOLD')));
  assert.equal(parse(readFileSync(join(s.dir,'status.json'),'utf8')).stage,'restarting');
  assert.ok(!existsSync(join(s.dir,'browser-stop')));
  acquireRunner(s.dir)();
  assert.equal(s.calls,0);
});

test('a 15-second operational query cannot create a new signing window on arrival',async t=>{
  const {VerifiedObserver}=await import('../../packages/agents/b2z/observer.mjs');
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const s=setup(t),e=s.open(),world=s.observer.current;
  let reads=0;
  const status=new VerifiedObserver({connection:{async readStatus(){
    if(++reads===2){
      t.mock.timers.tick(15000);
      s.advance(15);
    }
    return {run:{running:true,pace:{admission_open:true},last_error:[],world_transition:false},
      source:{binding_checked:true,last_error:[],pending_records:0,admitted_to_exclusive:0n}};
  }}});
  s.observer.operational=async options=>{
    world.operational=await status.operational(options);
    world.operational_observed_at_ms=status.operCache.at;
  };
  e.reserveAllocation(first,9000000n,0n,0n);
  const p=await e.prepare_action(first,joinAction);
  const attempt=await e.submit_action(p.plan_id,s.campaign.id).catch(error=>error);
  assert.equal(s.calls,0,'the Ledger signer must not receive this proposal');
  assert.equal(attempt.message,'STALE_OPERATIONAL_SAMPLE');
  assert.equal(e.row(p.plan_id).status,'prepared');
  assert.equal(e.totals().total_e8s,p.plan.full_cost_e8s);
  e.close();
  const next=s.open();
  s.advance(16);
  next.expireUnsubmitted();
  assert.equal(next.row(p.plan_id).status,'cancelled');
  assert.equal(next.totals().total_e8s,0n);
});

import {RESERVOIR_PROFILES} from '../../packages/agents/b2z/policies.mjs';

async function expiryFixture(t,ambiguous){
  t.mock.timers.enable({apis:['Date'],now:1000000});
  const s=setup(t);
  const profiles=Object.keys(RESERVOIR_PROFILES);
  const campaign={...s.campaign,players:players.map((p,i)=>({...p,strategy:profiles[i]}))};
  const e=s.open(campaign);
  e.reserveAllocation(first,9000000n,0n,0n);
  e.reserveAllocation(second,9000000n,0n,0n);
  const paid=ambiguous?await e.prepare_action(first,joinAction):null;
  if(paid)assert.equal((await e.submit_action(paid.plan_id,campaign.id)).status,'ambiguous');
  const pending=await e.prepare_action(second,joinAction);
  e.close();
  // Use the test executor's local snapshot checks only for this mock observer.
  const checkSnapshot=e.checkSnapshot.bind(e);
  t.mock.method(GameExecutor.prototype,'checkSnapshot',function(snapshot,opts){
    assert.equal(this.campaign.network,'mock-local');
    checkSnapshot(snapshot,opts);
  });
  const observer=s.observer;
  return {s,campaign,paid,pending,observer,run:()=>runPilot({
    campaign,approval:e.approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    observer,ledger:{...s.ledger,policy:{network:campaign.network}}
  })};
}

for(const ambiguous of [false,true])test(
 'expiry during an operational refresh closes unsigned work and '+
 (ambiguous?'retains the ambiguous transfer':'finishes without restarting'),async t=>{
  const {s,campaign,paid,pending,observer,run}=await expiryFixture(t,ambiguous);
  let reads=0;
  Object.assign(observer,{history:[],start(){},stop(){},analysis:()=>({observe_game:()=>({})}),
    async operational(){
      if(++reads===2)t.mock.timers.tick(604800000);
      observer.current.operational_observed_at_ms=Date.now();
      observer.current.operational={run:{running:true,last_error:[],pace:{admission_open:true}},
        source:{binding_checked:true,pending_records:0,admitted_to_exclusive:0n,last_error:[]}};
    }});
  await run();
  assert.equal(reads,2);
  assert.equal(s.calls,ambiguous?1:0);
  const status=parse(readFileSync(join(s.dir,'status.json'),'utf8'));
  assert.equal(status.stage,ambiguous?'reconciliation-pending':'expired');
  const episodes=readFileSync(join(s.dir,'episodes.jsonl'),'utf8').trim().split('\n').map(parse);
  assert.equal(episodes.find(row=>row.kind==='expiry_during_turn').error,'PROGRAMME_EXPIRED_OR_STOPPED');
  assert.deepEqual(episodes.filter(row=>row.kind==='final_reconciliation').map(row=>row.plan_id),
    paid?[paid.plan_id]:[]);
  assert.ok(status.stopped);
  const next=s.open(campaign);
  assert.equal(next.row(pending.plan_id).status,'cancelled');
  if(paid)assert.equal(next.row(paid.plan_id).status,'ambiguous');
  assert.equal(next.totals().total_e8s,paid?.plan.full_cost_e8s??0n);
});

for(const stage of ['game-admission-closed','awaiting-authority','operator-compute-hold'])test(
 'unsigned work expires during '+stage+' without releasing ambiguous spending',async t=>{
  const {s,campaign,paid,pending,observer,run}=await expiryFixture(t,true);
  if(stage==='operator-compute-hold')writeFileSync(join(s.dir,'HOLD'),'operator hold');
  Object.assign(observer,{history:[],start(){},stop(){},passiveCadence:()=>15000,
    analysis:()=>({observe_game:()=>({})}),
    async operational(){
      observer.current.operational_observed_at_ms=Date.now();
      observer.current.operational={
        run:{running:true,last_error:[],pace:{admission_open:stage!=='game-admission-closed'}},
        source:{binding_checked:true,pending_records:stage==='awaiting-authority'?1:0,
          admitted_to_exclusive:0n,last_error:[]}};
    }});
  const samples=[];
  t.mock.method(globalThis,'setTimeout',fn=>{
    samples.push(parse(readFileSync(join(s.dir,'status.json'),'utf8')));
    if(samples.length===1)t.mock.timers.tick(campaign.proposal_ttl_seconds*1000);
    else writeFileSync(join(s.dir,'RESTART'),'controlled restart');
    fn();
  });
  await run();
  assert.equal(s.calls,1);
  assert.deepEqual(samples.map(x=>x.stage),[stage,stage]);
  assert.deepEqual(samples.map(x=>x.players[0].pending_ids),[[paid.plan_id],[paid.plan_id]]);
  assert.deepEqual(samples.map(x=>x.players[1].pending_ids),[[pending.plan_id],[]]);
  const next=s.open(campaign);
  assert.equal(next.row(pending.plan_id).status,'cancelled');
  assert.equal(next.row(paid.plan_id).status,'ambiguous');
  assert.equal(next.totals().total_e8s,paid.plan.full_cost_e8s);
});

test('a failed runner startup releases ownership without releasing financial reservations',async t=>{
  const s=setup(t,BigInt(Date.now())*1000000n),e=s.open();
  const {id}=e.reserveAllocation(first,0n,9990000n,10000n);
  const totals=e.totals();
  e.close();
  const options={campaign:s.campaign,approval:e.approval,dir:s.dir,browserDir:join(s.dir,'browser'),
    observer:s.observer,ledger:{...s.ledger,policy:{network:s.campaign.network}}};
  const close=t.mock.method(GameExecutor.prototype,'close');
  const file=join(s.dir,'state.json');
  writeFileSync(file,'{"interrupted":');
  await assert.rejects(runPilot(options),SyntaxError);
  assert.equal(close.mock.callCount(),1);
  assert.equal(close.mock.calls[0].this.db.isOpen,false);
  acquireRunner(s.dir)();
  assert.equal(readFileSync(file,'utf8'),'{"interrupted":');
  assert.equal(s.observer.onQueryTimeout,undefined);
  await assert.rejects(runPilot({...options,ledger:s.ledger}),/LEDGER_NETWORK/);
  acquireRunner(s.dir)();
  const recovered=s.open();
  assert.deepEqual(recovered.totals(),totals);
  assert.equal(recovered.allocations().get(first).id,id);
  assert.equal(recovered.allocations().get(first).settled,false);
  assert.equal(s.calls,0);
});

import {activateRollingGrant,activation,windowNs} from '../../packages/agents/b2z/grant.mjs';

test('rolling allowance counts an allocation once and retains unresolved gameplay after delegation expiry',async t=>{
  const s=setup(t,activation),e=s.open(),wallet=s.campaign.distribution_account;
  initializeOperations(e.db,wallet,activation);
  activateRollingGrant(e.db,wallet,activation);
  const inventory=(db,now)=>operatingJournal(db,wallet,()=>now).inventory();
  e.reserveAllocation(first,9000000n,0n,0n,{
    walletBalance:600000000n,walletHead:1n,observedNs:activation,preflightSha256:'4'.repeat(64),operatingReserve:50000000n});
  assert.equal(inventory(e.db,activation).remaining,491000000n);
  const p=await e.prepare_action(first,joinAction);
  assert.equal((await e.submit_action(p.plan_id,s.campaign.id)).status,'ambiguous');
  assert.equal(inventory(e.db,activation).remaining,491000000n);
  e.close();
  s.advance(604801);
  const next=s.open();
  await assert.rejects(next.prepare_action(second,joinAction),/PROGRAMME_EXPIRED/);
  assert.equal(inventory(next.db,activation+windowNs+1000000000n).remaining,491000000n);
  assert.equal(next.totals().total_e8s,p.plan.full_cost_e8s);
  assert.equal(s.calls,1);
});

test('distribution and recovery share one rolling ceiling through late Index settlement',t=>{
  const s=setup(t,activation),e=s.open(),wallet=s.campaign.distribution_account;
  initializeOperations(e.db,wallet,activation);
  activateRollingGrant(e.db,wallet,activation);
  const reserve=operatingReserve=>e.reserveAllocation(first,0n,9990000n,10000n,{
    walletBalance:600000000n,walletHead:1n,observedNs:activation,preflightSha256:'4'.repeat(64),operatingReserve});
  assert.throws(()=>reserve(490000001n),/ROLLING_CEILING/);
  const {id,plan}=reserve(490000000n);
  const inventory=now=>operatingJournal(e.db,wallet,()=>now).inventory();
  s.advance(604801);
  const later=activation+windowNs+1000000000n;
  assert.equal(inventory(later).remaining,490000000n);
  e.confirmAllocation(id,{id:7n,transaction:{memo:BigInt('0x'+id.slice(0,16)),icrc1_memo:[],
    created_at_time:[{timestamp_nanos:plan.created_at_time_ns}],operation:{Transfer:{
      from:wallet,to:plan.to,amount:{e8s:plan.amount},fee:{e8s:plan.fee},spender:[]}}}});
  assert.equal(inventory(later+windowNs-1n).allocated,10000000n);
  assert.equal(inventory(later+windowNs).remaining,500000000n);
  assert.equal(e.totals().earmarked_e8s,10000000n);
  assert.equal(e.totals().distribution_fees_e8s,10000n);
});

test('rolling earmark protects recovery even when no distribution is needed',async t=>{
  const s=setup(t,activation),e=s.open(),wallet=s.campaign.distribution_account;
  initializeOperations(e.db,wallet,activation);
  activateRollingGrant(e.db,wallet,activation);
  let balance=600000000n;
  const operator={account:wallet,ledger:{balance:async a=>a===wallet?balance:11000000n,fee:async()=>10000n},
    index:{get_account_identifier_transactions:async()=>({Ok:{balance,transactions:[{id:9n}]}})}};
  const reserve=(operatingReserve,observedNs=activation)=>allocatePlayer(e,operator,first,11000000n,0n,0n,{
    operatingReserve,observedNs,preflightSha256:'d'.repeat(64)});
  await assert.rejects(reserve(490000001n),/ROLLING_CEILING/);
  await assert.rejects(allocatePlayer(e,operator,first,11000000n,0n,0n),/OPERATING_PREFLIGHT_REQUIRED/);
  await assert.rejects(reserve(490000000n,activation-60000000000n),/STALE_OPERATING_PREFLIGHT/);
  balance=489999999n;
  await assert.rejects(reserve(490000000n),/DISTRIBUTION_SOLVENCY/);
  assert.equal(e.allocations().size,0);
  balance=490000000n;
  assert.equal(await reserve(490000000n),null);
  const a=e.allocations().get(first);
  assert.equal(a.plan.solvency.walletHead,9n);
  assert.equal(a.full,10000000n);
  assert.equal(a.protected,1000000n);
  assert.equal(operatingJournal(e.db,wallet,()=>activation).inventory().remaining,490000000n);
});

test('rolling ceiling is enforced if reconciled exposure changes before signing', async t => {
  const fixture = setup(t, activation);
  const executor = fixture.open();
  const wallet = fixture.campaign.distribution_account;
  initializeOperations(executor.db, wallet, activation);
  activateRollingGrant(executor.db, wallet, activation);
  executor.reserveAllocation(first, 9000000n, 0n, 0n, {
    walletBalance: 600000000n,
    walletHead: 1n,
    observedNs: activation,
    preflightSha256: '4'.repeat(64),
    operatingReserve: 0n,
  });
  const prepared = await executor.prepare_action(first, joinAction);
  const { binding } = executor.db.prepare('SELECT binding FROM operator_grant').get();
  // Inject a settled record to model an inventory correction between the
  // dispatch transaction and signer handoff. The normal reserve path would refuse it.
  const corrected = { binding, created_at_time_ns: activation, amount: 494990000n, fee: 10000n };
  let signed = false;
  fixture.ledger.submit = async (_plan, { canDispatch }) => {
    executor.db.prepare('INSERT INTO conversions(id,preflight,plan,stage,settlement) VALUES(?,?,?,?,?)')
      .run(policyHash(corrected), 'fixture', stringify(corrected, 0), 'settled',
        stringify({ settledNs: activation }, 0));
    canDispatch();
    signed = true;
    throw new Error('unexpected mock signature');
  };
  const result = await executor.submit_action(prepared.plan_id, fixture.campaign.id);
  assert.equal(result.status, 'cancelled');
  assert.equal(executor.row(prepared.plan_id).error, 'ROLLING_CEILING');
  assert.equal(signed, false);
  assert.equal(operatingJournal(executor.db, wallet, () => activation).inventory().remaining, -4000000n);
  assert.equal(executor.db.prepare('SELECT count(*) AS count FROM conversions').get().count, 1);
});
