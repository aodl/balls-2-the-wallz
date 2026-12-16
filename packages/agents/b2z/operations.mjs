/** Trusted operator accounting only. No signer, player RPC or transfer method. */
import {closeSync,mkdirSync,openSync,realpathSync} from 'node:fs';
import {dirname} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {DatabaseSync} from 'node:sqlite';
import {acquireRunner} from './runner-lock.mjs';
import {Principal} from '@icp-sdk/core/principal';
import {accountIdentifier} from '../../../apps/b2z-observer/identity.mjs';
import {check,money,parse,stringify} from './common.mjs';
import {policyHash,grantBinding,requireGrant,programmeJournal,checkJournalFiles,start,expiry,operationsCap} from './grant.mjs';

const CMC='rkp4c-7iaaa-aaaaa-aaaca-cai';
const beneficiaries=['s5ir5-gqaaa-aaaas-amyna-cai','s2jxj-liaaa-aaaas-amynq-cai'];
export function cmcRoute(target){
  check(beneficiaries.includes(target),'B2Z_TARGET_REQUIRED');
  const bytes=Principal.fromText(target).toUint8Array();
  const sub=Buffer.alloc(32);
  sub[0]=bytes.length;
  sub.set(bytes,1);
  return accountIdentifier(CMC,sub.toString('hex'));
}

// The Index page is newest first. Stop at the signed pre-dispatch head.
// Only the already reconciled block belongs to this conversion. Keep compact
// evidence of intervening cash movements without copying other projects' memos.
function reconcilePool(plan,block,transfer,walletAfter,history){
  if(plan.walletHead===undefined){
    // Earlier reservations did not bind a history boundary.
    check(walletAfter===plan.walletBalance-plan.amount-plan.fee,'CMC_SETTLEMENT_MISMATCH');
    return [];
  }
  check(Array.isArray(history)&&history.length<=100,'WALLET_HISTORY');
  let previous,found=false,balance=plan.walletBalance;
  const movements=[];
  for(const row of history){
    const {id,transaction:tx}=row;
    check(typeof id==='bigint'&&(previous===undefined||id<previous),'WALLET_ORDER');
    previous=id;
    if(id===plan.walletHead)break;
    check(id>plan.walletHead,'WALLET_BOUNDARY');
    const t=tx.operation.Transfer;
    check(t&&(t.from===plan.from||t.to===plan.from),'WALLET_TRANSFER');
    const amount=money(t.amount.e8s),fee=money(t.fee.e8s);
    const delta=(t.to===plan.from?amount:0n)-(t.from===plan.from?amount+fee:0n);
    balance+=delta;
    if(id===block){
      check(isDeepStrictEqual(row,transfer),'WALLET_BLOCK');
      found=true;
    }else{
      check(!(t.from===plan.from&&t.to===plan.to&&tx.memo===plan.memo&&
        tx.created_at_time?.[0]?.timestamp_nanos===plan.created_at_time_ns),'WALLET_DUPLICATE');
      movements.push({id,delta});
    }
  }
  check(previous===plan.walletHead&&found&&balance===walletAfter&&walletAfter>=0n,'WALLET_RECONCILIATION');
  return movements;
}

// Reuse the existing private WAL journal. Operations span the whole grant,
// including preparation before the first player joins and post-play recovery.
const configure='PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000;';

// Explicit one-time operator step. Never repair a missing grant or recreate
// conversion history on the worker or reconciliation path.
export function initializeOperations(db,wallet,now){
  check(typeof now==='bigint'&&now>=start&&now<expiry,'OPERATING_GRANT_EXPIRED');
  const binding=grantBinding(wallet);
  db.exec(configure+' BEGIN IMMEDIATE');
  try{
    db.exec(`CREATE TABLE operator_grant (
      singleton INTEGER PRIMARY KEY CHECK(singleton=1), binding TEXT NOT NULL,last_ns TEXT NOT NULL);
      CREATE TABLE conversions (
      id TEXT PRIMARY KEY, preflight TEXT NOT NULL UNIQUE, plan TEXT NOT NULL, stage TEXT NOT NULL,
      block TEXT UNIQUE, burn TEXT UNIQUE, transfer TEXT, credit TEXT, settlement TEXT);`);
    db.prepare('INSERT INTO operator_grant VALUES(1,?,?)').run(binding,String(now));
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
}

// Only an operator can provision the fixed directory. Even an interrupted
// attempt leaves the directory in place for manual reconciliation.
export function provisionJournal(path,wallet,now){
  const dir=dirname(path);
  grantBinding(wallet);
  check(typeof now==='bigint'&&now>=start&&now<expiry,'OPERATING_GRANT_EXPIRED');
  check(realpathSync(dirname(dir))===dirname(dir),'PRIVATE_PROGRAMME_DIRECTORY');
  mkdirSync(dir,{mode:0o700});
  closeSync(openSync(path,'wx',0o600));
  checkJournalFiles(path);
  const db=new DatabaseSync(path);
  try{initializeOperations(db,wallet,now);}finally{db.close();}
}

// The operator and live executor share the same lock, including while a
// transfer response or notification is pending. A crash releases only the lock.
export async function withOperations(wallet,clock,run){
  checkJournalFiles(programmeJournal);
  const release=acquireRunner(dirname(programmeJournal));
  try{
    const db=new DatabaseSync(programmeJournal);
    try{return await run(operatingJournal(db,wallet,clock));}finally{db.close();}
  }finally{release();}
}

export function operatingJournal(db, wallet, clock){
  requireGrant(db,wallet);
  const binding=grantBinding(wallet);
  db.exec(configure);
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE');
    try{
      const grant=db.prepare('SELECT * FROM operator_grant').get();
      check(grant?.binding===binding,'IMMUTABLE_OPERATING_GRANT');
      const now=clock();
      check(typeof now==='bigint','OPERATOR_CLOCK');
      const answer=fn(now,grant);
      db.exec('COMMIT');
      return answer;
    }catch(e){db.exec('ROLLBACK');throw e;}
  }
  function guard(now,grant){
    check(now>=start&&now<expiry,'OPERATING_GRANT_EXPIRED');
    check(now>=BigInt(grant.last_ns),'OPERATOR_CLOCK_ROLLBACK');
    db.prepare('UPDATE operator_grant SET last_ns=?').run(String(now));
  }
  function inventory(){
    let committed=0n,pending=null;
    for(const row of db.prepare('SELECT * FROM conversions').all()){
      const plan=parse(row.plan);
      check(plan.binding===binding&&policyHash(plan)===row.id,'OPERATING_PLAN_INTEGRITY');
      committed+=plan.amount+plan.fee;
      if(row.stage!=='settled'){
        check(!pending,'MULTIPLE_PENDING_CONVERSIONS');
        pending={...row,plan};
      }
    }
    return {committed,remaining:operationsCap-committed,pending};
  }
  function active(id,stage){
    const row=inventory().pending;
    check(row?.id===id&&row.stage===stage,'UNEXPECTED_CONVERSION_STAGE');
    return row;
  }
  return {
    account:wallet,
    inventory,
    // Reserve before an external transfer. This journal cannot itself
    // authenticate a preflight, authorize a signer or prove nonexecution.
    reserve({target,shortfallCycles,cyclesPerIcp,fee,walletBalance,gameplayReserve,
      recoveryReserve,observedNs,preflightSha256,walletHead}){
      return atomic((now,grant)=>{
        guard(now,grant);
        check(typeof observedNs==='bigint'&&now>=observedNs&&now-observedNs<60000000000n,
          'STALE_OPERATING_PREFLIGHT');
        check(/^[0-9a-f]{64}$/.test(preflightSha256),'PREFLIGHT_EVIDENCE');
        for(const value of [shortfallCycles,cyclesPerIcp,fee,walletBalance,gameplayReserve,recoveryReserve])
          check(typeof value==='bigint'&&money(value)===value,'OPERATING_INTEGER');
        check(shortfallCycles>0n&&cyclesPerIcp>0n&&fee>0n,'NECESSARY_CONVERSION_ONLY');
        const {pending,remaining}=inventory();
        check(!pending,'CONVERSION_UNRESOLVED');
        check(!db.prepare("SELECT 1 FROM conversions WHERE preflight=?").get(preflightSha256),'PREFLIGHT_ALREADY_USED');
        let unallocated=100000000n;
        if(db.prepare("SELECT 1 FROM sqlite_master WHERE name='allocations'").get()){
          for (const row of db.prepare("SELECT * FROM allocations").all()) {
            const a=parse(row.plan);
            check(a.from===wallet&&policyHash(a)===row.id,'PROGRAMME_WALLET_BINDING');
            check(a.amount===0n||row.block_index!==null,'DISTRIBUTION_UNRESOLVED');
            unallocated-=(a.earmark??a.existing)+a.amount+a.fee;
          }
        }
        const amount=(shortfallCycles*100000000n+cyclesPerIcp-1n)/cyclesPerIcp;
        check(amount+fee+recoveryReserve<=remaining,'OPERATING_CEILING');
        check(unallocated>=0n&&gameplayReserve>=unallocated&&gameplayReserve<=100000000n&&amount+fee+recoveryReserve+gameplayReserve<=walletBalance,
          'AGGREGATE_SOLVENCY');
        const plan=Object.freeze({binding,preflightSha256,observedNs,target,from:wallet,to:cmcRoute(target),
          amount,fee,memo:1347768404n,created_at_time_ns:now,shortfallCycles,cyclesPerIcp,
          walletBalance,gameplayReserve,recoveryReserve,...(walletHead===undefined?{}:{walletHead:money(walletHead)})});
        const id=policyHash(plan);
        db.prepare("INSERT INTO conversions(id,preflight,plan,stage) VALUES(?,?,?,'transfer_pending')").run(id,preflightSha256,stringify(plan,0));
        return {id,plan};
      });
    },
    recordTransfer(id,row){
      atomic(()=>{
        const {plan}=active(id,'transfer_pending'),tx=row.transaction,t=tx.operation.Transfer;
        check(typeof row.id==='bigint'&&row.id>=0n&&(plan.walletHead===undefined||row.id>plan.walletHead)&&
          t?.from===wallet&&t.to===plan.to&&
          t.amount.e8s===plan.amount&&t.fee.e8s===plan.fee&&!t.spender.length&&
          tx.memo===plan.memo&&!tx.icrc1_memo.length&&
          tx.created_at_time[0]?.timestamp_nanos===plan.created_at_time_ns,'CMC_LEDGER_MISMATCH');
        db.prepare("UPDATE conversions SET block=?,transfer=?,stage='transferred' WHERE id=?")
          .run(String(row.id),stringify(row,0),id);
      });
    },
    beginNotification(id){
      return atomic((now,grant)=>{
        guard(now,grant);
        const {plan,block}=active(id,'transferred');
        db.prepare("UPDATE conversions SET stage='notify_pending' WHERE id=?").run(id);
        return {canister_id:plan.target,block_index:BigInt(block)};
      });
    },
    settle(id,{burn,creditedCycles,walletAfter,creditEvidence,walletHistory}){
      atomic(()=>{
        const {plan,block,transfer}=active(id,'notify_pending');
        const b=burn.transaction.operation.Burn;
        check(typeof burn.id==='bigint'&&burn.id>BigInt(block)&&b?.from===plan.to&&
          b.amount.e8s===plan.amount&&Array.isArray(b.spender)&&b.spender.length===0,'CMC_BURN_MISMATCH');
        const external=reconcilePool(plan,BigInt(block),parse(transfer),walletAfter,walletHistory);
        check(typeof creditedCycles==='bigint'&&creditedCycles>0n&&
          creditEvidence.target===plan.target&&creditEvidence.block===BigInt(block)&&
          creditEvidence.settled===true&&creditEvidence.observedCredit===creditedCycles&&
          /^[0-9a-f]{64}$/.test(creditEvidence.sha256),'CMC_SETTLEMENT_MISMATCH');
        db.prepare("UPDATE conversions SET burn=?,credit=?,settlement=?,stage='settled' WHERE id=?")
          .run(String(burn.id),String(creditedCycles),stringify({burn,creditEvidence,walletAfter,external},0),id);
      });
    },
  };
}
