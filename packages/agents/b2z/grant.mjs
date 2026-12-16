/** The original programme, rolling amendment and its existing private WAL journal. */
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {userInfo} from 'node:os';
import {dirname,join} from 'node:path';
import {canonicalAccount} from '../../../apps/b2z-observer/identity.mjs';
import {check,parse,stringify} from './common.mjs';

export const operationsCap=200000000n;
export const activation=BigInt(Date.parse('2026-12-16T21:21:12Z'))*1000000n;
export const windowNs=604800000000000n;
export const rollingCap=500000000n;
export const start=BigInt(Date.parse('2026-12-11T19:53:40Z'))*1000000n;
export const expiry=start+14n*86400n*1000000000n;
const charter='3b86ba3440037188a112e06f8acf0d114688b7587cd6f1fc20477149727f52db';
export const programmeJournal=join(userInfo().homedir,'.local/share/b2z-goal-20261211/journal.db');
export const policyHash=p=>createHash('sha256').update(stringify(p,0)).digest('hex');

export function grantBinding(wallet){
  check(canonicalAccount(wallet)===wallet,'OPERATOR_ACCOUNT');
  return policyHash({charter,start,expiry,operationsCap,wallet});
}

// Only the trusted operator initializes the journal. A worker cannot create
// replacement financial history when a mount, file or launch parameter is lost.
export function checkJournalFiles(path){
  const dir=dirname(path);
  const parent=lstatSync(dir);
  check(realpathSync(dir)===dir && parent.isDirectory() && parent.uid===process.getuid() &&
    (parent.mode&0o077)===0,'PRIVATE_PROGRAMME_DIRECTORY');
  for(const suffix of ['','-wal','-shm','-journal']){
    const file=lstatSync(path+suffix,{throwIfNoEntry:false});
    if(!file && suffix)continue;
    check(file?.isFile() && file.uid===process.getuid() && file.nlink===1 &&
      (file.mode&0o077)===0,'PRIVATE_PROGRAMME_JOURNAL');
  }
}

// Preserve the original grant and plan hashes. Supersede the binding so
// a worker running the old fixed-cap code cannot open an amended journal.
function amendment(wallet){
  return {previous:grantBinding(wallet),activation,windowNs,rollingCap};
}
export function requireGrant(db,wallet){
  const grant=db.prepare('SELECT * FROM operator_grant WHERE singleton=1').get();
  const revision=amendment(wallet);
  const rolling=grant?.amendment===stringify(revision,0);
  check(grant?.binding===(rolling?policyHash(revision):revision.previous) &&
    (rolling||grant.amendment===undefined),'IMMUTABLE_OPERATING_GRANT');
  db.prepare('SELECT id,plan,stage FROM conversions LIMIT 0').get();
  return {...grant,rolling,previous:revision.previous};
}

// Explicit operator transition under the existing exclusive runner lock.
// Never create a replacement journal or infer consent from a balance change.
export function activateRollingGrant(db,wallet,now){
  db.exec('BEGIN IMMEDIATE');
  try{
    const grant=requireGrant(db,wallet);
    check(!grant.rolling,'ALREADY_AMENDED');
    check(typeof now==='bigint'&&now>=activation&&now>=BigInt(grant.last_ns),'AMENDMENT_CLOCK');
    const revision=amendment(wallet);
    db.exec('ALTER TABLE operator_grant ADD COLUMN amendment TEXT');
    db.prepare('UPDATE operator_grant SET binding=?,amendment=?,last_ns=? WHERE singleton=1')
      .run(policyHash(revision),stringify(revision,0),String(now));
    operatingInventory(db,requireGrant(db,wallet),now);
    db.exec('COMMIT');
  }catch(error){db.exec('ROLLBACK');throw error;}
}

const terminal = new Set([
  "applied",
  "partially_applied",
  "game_rejected",
  "duplicate",
  "ledger_rejected",
  "cancelled",
]);
export const isTerminal=status=>terminal.has(status);

// The player budget includes distribution fees. Downstream plans draw from
// that same allocation. Keep its full value while any handoff is unresolved.
function allocatedInWindow(db,cutoff){
  const present=name=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  if(!present('allocations')){
    check(!present('plans'),'MISSING_ALLOCATIONS');
    return 0n;
  }
  const open=new Set();
  for(const {player,status} of db.prepare('SELECT DISTINCT player,status FROM plans').all())
    if(!isTerminal(status))open.add(player);
  const settled=new Map();
  for(const event of db.prepare("SELECT at_ns,data FROM events WHERE kind='allocation_settled'").all()){
    const {id}=parse(event.data);
    check(!settled.has(id),'ALLOCATION_INTEGRITY');
    settled.set(id,BigInt(event.at_ns));
  }
  let charged=0n;
  for(const row of db.prepare('SELECT * FROM allocations').all()){
    const a=parse(row.plan);
    check(policyHash(a)===row.id&&a.player===row.player,'ALLOCATION_INTEGRITY');
    const end=a.amount===0n?a.created_at_time_ns:settled.get(row.id);
    const unresolved=open.delete(a.player);
    if(unresolved||!end||end>cutoff||a.created_at_time_ns>cutoff||
       (a.amount>0n&&row.block_index===null))charged+=(a.earmark??a.existing)+a.amount+a.fee;
  }
  check(!open.size,'UNFUNDED_LIABILITY');
  return charged;
}

export function operatingInventory(db,grant,now){
  let committed=0n,pending=null;
  const cutoff=now-windowNs;
  for(const row of db.prepare('SELECT * FROM conversions').all()){
    const plan=parse(row.plan);
    check((plan.binding===grant.binding||plan.binding===grant.previous)&&policyHash(plan)===row.id,'OPERATING_PLAN_INTEGRITY');
    const cost=plan.amount+plan.fee;
    if(row.stage!=='settled'){
      check(!pending,'MULTIPLE_PENDING_CONVERSIONS');
      pending={...row,plan};
      committed+=cost;
    }else{
      // An older settlement without a local timestamp stays charged for
      // the first full window. A late reconciliation never ages out early.
      const settled=parse(row.settlement).settledNs??
        (plan.binding===grant.previous?activation:undefined);
      check(typeof settled==='bigint'&&settled>=plan.created_at_time_ns,'OPERATING_SETTLEMENT_TIME');
      if(!grant.rolling||settled>cutoff||plan.created_at_time_ns>cutoff)committed+=cost;
    }
  }
  if(!grant.rolling)return {committed,remaining:operationsCap-committed,pending};
  const allocated=allocatedInWindow(db,cutoff);
  return {committed,allocated,remaining:rollingCap-committed-allocated,pending};
}

export function checkOperatingPreflight(now,observedNs,preflightSha256){
  check(typeof observedNs==='bigint'&&now>=observedNs&&now-observedNs<60000000000n,
    'STALE_OPERATING_PREFLIGHT');
  check(typeof preflightSha256==='string'&&/^[0-9a-f]{64}$/.test(preflightSha256),'PREFLIGHT_EVIDENCE');
}
