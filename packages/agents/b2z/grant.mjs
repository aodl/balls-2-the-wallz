/** The one authorized programme window and its existing private WAL journal. */
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {userInfo} from 'node:os';
import {dirname,join} from 'node:path';
import {canonicalAccount} from '../../../apps/b2z-observer/identity.mjs';
import {check,stringify} from './common.mjs';

export const operationsCap=200000000n;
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

export function requireGrant(db,wallet){
  const grant=db.prepare('SELECT binding FROM operator_grant WHERE singleton=1').get();
  check(grant?.binding===grantBinding(wallet),'IMMUTABLE_OPERATING_GRANT');
  db.prepare('SELECT id,plan,stage FROM conversions LIMIT 0').get();
}
