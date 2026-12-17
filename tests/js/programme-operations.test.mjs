import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';
import {cmcRoute,initializeOperations,provisionJournal,operatingJournal} from '../../packages/agents/b2z/operations.mjs';

const wallet=accountIdentifier('aaaaa-aa');
const backend='s5ir5-gqaaa-aaaas-amyna-cai';
const frontend='s2jxj-liaaa-aaaas-amynq-cai';
const start=BigInt(Date.parse('2026-12-11T20:00:00Z'))*1000000n;
const sample={target:backend,cyclesPerIcp:1000000000000n,shortfallCycles:500000000001n,
  walletBalance:300000000n,gameplayReserve:100000000n,recoveryReserve:50000000n,
  fee:10000n,observedNs:start,preflightSha256:'a'.repeat(64)};
function setup(t){
  let now=start;
  const dir=mkdtempSync(join(tmpdir(),'operations-')),dbs=[];
  t.after(()=>{dbs.forEach(db=>db.close());rmSync(dir,{recursive:true,force:true});});
  return {amend:()=>activateRollingGrant(dbs.at(-1),wallet,now),advance:n=>now+=n,open:(payer=wallet)=>{
    const db=new DatabaseSync(join(dir,'journal.db'));dbs.push(db);
    if(dbs.length===1)initializeOperations(db,wallet,now);
    return operatingJournal(db,payer,()=>now);
  }};
}
test('fixed CMC routes, rounded necessary debit, cumulative solvency and fixed window',t=>{
  const s=setup(t),j=s.open();
  assert.equal(cmcRoute(backend),'01db2df26557f23705b1733728e728d3f44d17e30ffd79ee9886a9642fe59109');
  assert.notEqual(cmcRoute(frontend),cmcRoute(backend));
  assert.throws(()=>cmcRoute('aaaaa-aa'),/TARGET/);
  assert.throws(()=>s.open(accountIdentifier('2vxsx-fae')),/IMMUTABLE/);
  assert.throws(()=>j.reserve({...sample,gameplayReserve:0n}),/SOLVENCY/);
  assert.throws(()=>j.reserve({...sample,walletBalance:200010000n}),/SOLVENCY/);
  assert.throws(()=>j.reserve({...sample,recoveryReserve:149990000n}),/CEILING/);
  assert.throws(()=>j.reserve({...sample,observedNs:start-60000000000n}),/STALE/);
  s.advance(-1n);
  assert.throws(()=>j.reserve(sample),/ROLLBACK/);
  s.advance(14n*86400n*1000000000n);
  assert.throws(()=>j.reserve(sample),/EXPIRED/);
  assert.equal(j.inventory().committed,0n);
});
test('interrupted transfer and notification stay reserved across both canisters and restarts',t=>{
  const s=setup(t),j=s.open();
  const {id,plan}=j.reserve(sample);
  assert.equal(plan.amount,50000001n);
  assert.equal(s.open().inventory().committed,50010001n);
  assert.throws(()=>s.open().reserve({...sample,target:frontend}),/UNRESOLVED/);
  const tx={id:100n,transaction:{memo:plan.memo,icrc1_memo:[],
    created_at_time:[{timestamp_nanos:start}],operation:{Transfer:{from:wallet,to:plan.to,
      fee:{e8s:plan.fee},amount:{e8s:plan.amount},spender:[]}}}};
  const wrong=structuredClone(tx);wrong.transaction.operation.Transfer.to=cmcRoute(frontend);
  assert.throws(()=>j.recordTransfer(id,wrong),/LEDGER_MISMATCH/);
  j.recordTransfer(id,tx);
  assert.deepEqual(s.open().beginNotification(id),{canister_id:backend,block_index:100n});
  assert.throws(()=>j.beginNotification(id),/STAGE/);
  assert.throws(()=>j.reserve(sample),/UNRESOLVED/);
  const credit={burn:{id:101n,transaction:{operation:{Burn:{from:plan.to,amount:{e8s:plan.amount},spender:[]}}}},
    creditedCycles:500000010000n,walletAfter:249989999n,creditEvidence:{
      target:backend,block:100n,observedCredit:500000010000n,settled:true,sha256:'b'.repeat(64)}};
  assert.throws(()=>j.settle(id,{...credit,creditedCycles:1n}),/SETTLEMENT/);
  assert.throws(()=>j.settle(id,{...credit,burn:{...credit.burn,id:99n}}),/BURN_MISMATCH/);
  s.open().settle(id,credit);
  assert.equal(j.inventory().remaining,149989999n);
  assert.throws(()=>j.reserve(sample),/ALREADY_USED/);
  const next={...sample,walletBalance:credit.walletAfter,preflightSha256:'c'.repeat(64),target:frontend};
  assert.throws(()=>j.reserve({...next,recoveryReserve:100000000n}),/CEILING/);
  j.reserve(next);
  assert.equal(s.open().inventory().committed,100020002n);
});

import {checkJournalFiles,requireGrant} from '../../packages/agents/b2z/grant.mjs';
import {chmodSync,linkSync,symlinkSync,unlinkSync,writeFileSync} from 'node:fs';

test('missing journal, unsafe directory, linked journal and redirected WAL fail closed',t=>{
  const dir=mkdtempSync(join(tmpdir(),'grant-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const path=join(dir,'journal.db');
  assert.throws(()=>checkJournalFiles(path),/PRIVATE_PROGRAMME_JOURNAL/);
  writeFileSync(path,'',{mode:0o600});
  checkJournalFiles(path);
  chmodSync(dir,0o750);
  assert.throws(()=>checkJournalFiles(path),/PRIVATE_PROGRAMME_DIRECTORY/);
  chmodSync(dir,0o700);
  linkSync(path,path+'.link');
  assert.throws(()=>checkJournalFiles(path),/PRIVATE_PROGRAMME_JOURNAL/);
  unlinkSync(path+'.link');
  symlinkSync(path,path+'-wal');
  assert.throws(()=>checkJournalFiles(path),/PRIVATE_PROGRAMME_JOURNAL/);
});

test('worker requires the operator’s existing charter and distribution account binding',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  assert.throws(()=>requireGrant(db,wallet),/no such table/);
  initializeOperations(db,wallet,start);
  requireGrant(db,wallet);
  assert.throws(()=>requireGrant(db,accountIdentifier(backend)),/IMMUTABLE_OPERATING_GRANT/);
  db.exec("UPDATE operator_grant SET binding='different-grant'");
  assert.throws(()=>requireGrant(db,wallet),/IMMUTABLE_OPERATING_GRANT/);
});

test('opening a journal cannot initialize or replace a grant or lost conversion history',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const open=()=>operatingJournal(db,wallet,()=>start);
  assert.throws(open,/no such table/);
  assert.throws(()=>initializeOperations(db,wallet,0n),/EXPIRED/);
  initializeOperations(db,wallet,start);
  const j=open(), {id}=j.reserve(sample);
  assert.throws(()=>initializeOperations(db,wallet,start),/already exists/);
  assert.equal(open().inventory().pending.id,id);
  db.exec('DROP TABLE conversions');
  assert.throws(open,/no such table/);
  assert.throws(()=>initializeOperations(db,wallet,start),/already exists/);
  assert.throws(()=>requireGrant(db,wallet),/no such table/);
});

test('private journal provisioning refuses a partial or repeated initialization',t=>{
  const base=mkdtempSync(join(tmpdir(),'provision-'));
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const path=join(base,'grant','journal.db');
  assert.throws(()=>provisionJournal(path,wallet,0n),/EXPIRED/);
  provisionJournal(path,wallet,start);
  checkJournalFiles(path);
  assert.throws(()=>provisionJournal(path,wallet,start),/EEXIST/);
  const db=new DatabaseSync(path);
  try{
    const j=operatingJournal(db,wallet,()=>start);
    j.reserve(sample);
    assert.equal(j.inventory().committed,50010001n);
  }finally{db.close();}
  unlinkSync(path);
  assert.throws(()=>provisionJournal(path,wallet,start),/EEXIST/);
  assert.throws(()=>checkJournalFiles(path),/PRIVATE_PROGRAMME_JOURNAL/);
});

import {fundCanister} from '../../tools/b2z_funding.mjs';

const burnFaults=['omitted spender','malformed spender','delegated burn'];
for(const fault of ['transfer','index','notification','credit',...burnFaults,null]){
  test('operator conversion preserves the last committed stage after '+(fault??'settlement'),async t=>{
    const s=setup(t),j=s.open();
    let sent,notifications=0,transfers=0;
    const ledger={balance:async()=>sent?249989999n:sample.walletBalance,fee:async()=>sample.fee};
    const operator={account:wallet,ledger,
      index:{async get_account_identifier_transactions({account_identifier}){
        assert.equal(account_identifier,wallet);
        const transactions=[{id:96n}];
        if(sent)transactions.unshift(await operator.indexed(cmcRoute(backend),100n));
        return {Ok:{balance:await ledger.balance(),transactions}};
      }},
      async transfer(args){
        transfers++;
        assert.equal(j.inventory().pending.stage,'transfer_pending');
        assert.equal(args.memo,1347768404n);
        assert.equal(args.to.toString('hex'),cmcRoute(backend));
        assert.equal(args.amount.e8s,50000001n);
        assert.deepEqual(args.from_subaccount,[]);
        sent=args;
        if(fault==='transfer')throw Error('response lost');
        return 100n;
      },
      async indexed(to,id){
        assert.equal(to,sent.to.toString('hex'));
        return {id:fault==='index'?99n:id,transaction:{memo:sent.memo,icrc1_memo:[],
          created_at_time:sent.created_at_time,operation:{Transfer:{from:wallet,to,
            fee:sent.fee,amount:sent.amount,spender:[]}}}};
      },
      async notifyTopUp(request){
        notifications++;
        assert.deepEqual(request,{canister_id:backend,block_index:100n});
        assert.equal(j.inventory().pending.stage,'notify_pending');
        if(fault==='notification')throw Error('response lost');
        return 500000010000n;
      },
      async reconcileCredit(plan,block){
        const burn={from:plan.to,amount:sent.amount,spender:[]};
        if(fault==='omitted spender')delete burn.spender;
        if(fault==='malformed spender')burn.spender='';
        if(fault==='delegated burn')burn.spender=[wallet];
        return {burn:{id:101n,transaction:{operation:{Burn:burn}}},
          walletAfter:249989999n,creditEvidence:{target:backend,block,settled:true,
            observedCredit:fault==='credit'?1n:500000010000n,sha256:'b'.repeat(64)}};
      }};
    const result=fundCanister(j,operator,sample);
    if(burnFaults.includes(fault))
      await assert.rejects(result,/CMC_BURN_MISMATCH/);
    else if(fault)await assert.rejects(result,/response lost|BLOCK_MISMATCH|SETTLEMENT/);
    else assert.equal((await result).block,100n);
    const reopened=s.open();
    assert.equal(reopened.inventory().committed,50010001n);
    const notified=!['transfer','index'].includes(fault);
    assert.equal(reopened.inventory().pending?.stage,
      fault?(notified?'notify_pending':'transfer_pending'):undefined);
    await assert.rejects(fundCanister(reopened,operator,sample),/UNRESOLVED|ALREADY_USED/);
    assert.equal(transfers,1);
    assert.equal(notifications,Number(notified));
  });
}

test('shared pool activity changes cash without changing the exact B2Z conversion liability', t=>{
  const s=setup(t),j=s.open();
  const {id,plan}=j.reserve({...sample,walletHead:96n});
  const transfer=(id,from,to,amount,fee=10000n)=>({id,transaction:{memo:0n,icrc1_memo:[],
    created_at_time:[{timestamp_nanos:start}],operation:{Transfer:{from,to,
      fee:{e8s:fee},amount:{e8s:amount},spender:[]}}}});
  const paid=transfer(100n,wallet,plan.to,plan.amount);
  paid.transaction.memo=plan.memo;
  assert.throws(()=>j.recordTransfer(id,{...paid,id:96n}),/CMC_LEDGER_MISMATCH/);
  j.recordTransfer(id,paid);
  j.beginNotification(id);
  const external=accountIdentifier('2vxsx-fae');
  const rows=[transfer(102n,wallet,external,1n),paid,transfer(98n,external,wallet,50000n),
    transfer(96n,wallet,external,123n)];
  const evidence={burn:{id:101n,transaction:{operation:{Burn:{from:plan.to,amount:{e8s:plan.amount},spender:[]}}}},
    creditedCycles:500000010000n,walletAfter:250029998n,walletHistory:rows,creditEvidence:{
      target:backend,block:100n,observedCredit:500000010000n,settled:true,sha256:'b'.repeat(64)}};
  const refused=patch=>{
    assert.throws(()=>s.open().settle(id,{...evidence,...patch}),/WALLET|SETTLEMENT/);
    assert.equal(j.inventory().pending.stage,'notify_pending');
  };
  refused({walletAfter:evidence.walletAfter+1n});
  refused({walletHistory:rows.slice(0,-1)});
  refused({walletHistory:rows.slice(1)});
  refused({walletHistory:[rows[0],rows[2],paid,rows[3]]});
  refused({walletHistory:[rows[0],paid,...rows.slice(1)]});
  refused({walletHistory:[rows[0],transfer(100n,wallet,external,plan.amount),...rows.slice(2)]});
  refused({walletHistory:[{...paid,id:103n},...rows],walletAfter:evidence.walletAfter-plan.amount-plan.fee});
  s.open().settle(id,evidence);
  assert.equal(j.inventory().pending,null);
  assert.equal(j.inventory().committed,50010001n);
  assert.equal(j.inventory().remaining,149989999n);
});

test('conversion rechecks shared funds and fee before reserving or calling the signer',async t=>{
  const s=setup(t),j=s.open();
  let cash=200010000n,fee=sample.fee,calls=0;
  const operator={account:wallet,ledger:{balance:async()=>cash,fee:async()=>fee},
    index:{get_account_identifier_transactions:async()=>({Ok:{balance:cash,transactions:[{id:96n}]}})},
    transfer:async()=>{calls++;throw Error('unexpected call');}};
  await assert.rejects(fundCanister(j,operator,sample),/SOLVENCY/);
  cash=sample.walletBalance;fee++;
  await assert.rejects(fundCanister(j,operator,sample),/FUNDING_FEE/);
  fee=sample.fee;
  operator.ledger.balance=async()=>cash+1n;
  await assert.rejects(fundCanister(j,operator,sample),/FUNDING_BALANCE/);
  assert.equal(calls,0);
  assert.equal(j.inventory().committed,0n);
});

import {activateRollingGrant,activation,windowNs,rollingCap} from '../../packages/agents/b2z/grant.mjs';

test('rolling amendment retains the original unresolved transfer and fences prior writers',t=>{
  const s=setup(t),old=s.open(),{id,plan}=old.reserve(sample);
  assert.throws(()=>s.amend(),/AMENDMENT_CLOCK/);
  s.advance(activation-start);
  s.amend();
  assert.throws(()=>s.amend(),/ALREADY_AMENDED/);
  assert.throws(()=>old.reserve(sample),/IMMUTABLE/);
  s.advance(2n*windowNs);
  const j=s.open(),now=activation+2n*windowNs;
  assert.equal(j.inventory().pending.id,id);
  assert.equal(j.inventory().remaining,500000000n-plan.amount-plan.fee);
  assert.throws(()=>j.reserve({...sample,observedNs:now}),/UNRESOLVED/);
  j.recordTransfer(id,{id:10n,transaction:{memo:plan.memo,icrc1_memo:[],
    created_at_time:[{timestamp_nanos:start}],operation:{Transfer:{
      from:wallet,to:plan.to,fee:{e8s:plan.fee},amount:{e8s:plan.amount},spender:[]}}}});
  s.open().beginNotification(id);
  s.open().settle(id,{burn:{id:11n,transaction:{operation:{Burn:{from:plan.to,amount:{e8s:plan.amount},spender:[]}}}},
    creditedCycles:500000010000n,walletAfter:249989999n,creditEvidence:{
      target:backend,block:10n,observedCredit:500000010000n,settled:true,sha256:'b'.repeat(64)}});
  s.advance(windowNs-1n);
  assert.equal(s.open().inventory().remaining,449989999n);
  s.advance(1n);
  assert.equal(s.open().inventory().remaining,rollingCap);
  s.advance(2n*windowNs);
  assert.equal(s.open().inventory().remaining,500000000n);
});

test('operations can use flexible headroom but cannot spend fees or recovery twice',t=>{
  const s=setup(t);s.open();s.advance(activation-start);s.amend();
  const j=s.open(),exact={...sample,observedNs:activation,walletBalance:500000000n,
    gameplayReserve:0n,shortfallCycles:4499900000000n};
  assert.throws(()=>j.reserve({...exact,shortfallCycles:exact.shortfallCycles+1n}),/CEILING/);
  assert.throws(()=>j.reserve({...exact,walletBalance:499999999n}),/SOLVENCY/);
  assert.throws(()=>j.reserve({...exact,gameplayReserve:1n}),/CEILING/);
  const {plan}=j.reserve(exact);
  assert.equal(plan.amount+plan.fee+plan.recoveryReserve,500000000n);
  assert.equal(s.open().inventory().remaining,exact.recoveryReserve);
});

test('failed amendment rolls back atomically and the original reservation remains necessary',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  initializeOperations(db,wallet,start);
  const {id,plan}=operatingJournal(db,wallet,()=>start).reserve(sample);
  const before=db.prepare('SELECT * FROM operator_grant').get();
  db.prepare('UPDATE conversions SET id=?').run('altered');
  assert.throws(()=>activateRollingGrant(db,wallet,activation),/OPERATING_PLAN_INTEGRITY/);
  assert.deepEqual(db.prepare('SELECT * FROM operator_grant').get(),before);
  db.prepare('UPDATE conversions SET id=?').run(id);
  activateRollingGrant(db,wallet,activation);
  assert.deepEqual(operatingJournal(db,wallet,()=>activation).inventory().pending.plan,plan);
  db.exec("UPDATE operator_grant SET amendment='{}'");
  assert.throws(()=>requireGrant(db,wallet),/IMMUTABLE_OPERATING_GRANT/);
});
