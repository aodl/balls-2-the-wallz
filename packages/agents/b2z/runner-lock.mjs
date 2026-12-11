/** Local Linux runner ownership. The open descriptor is the lease, never the PID file. */
import {closeSync,constants,fstatSync,openSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {check} from './common.mjs';

export function acquireRunner(dir){
  const fd=openSync(join(dir,'runner.lock'),constants.O_RDWR|constants.O_CREAT|constants.O_NOFOLLOW,0o600);
  try{
    const file=fstatSync(fd);
    check(file.isFile() && file.uid===process.getuid() && file.nlink===1 &&
      (file.mode&0o077)===0,'PRIVATE_RUNNER_LOCK_REQUIRED');
    // flock(2) follows the shared open file description. A killed parent
    // automatically releases ownership. Never unlink the lock inode.
    const result=spawnSync('flock',['--nonblock','3'],{stdio:['ignore','ignore','ignore',fd]});
    check(result.status===0,result.status===1?'RUNNER_ALREADY_ACTIVE':'RUNNER_LOCK_FAILED');
    return ()=>closeSync(fd);
  }catch(error){
    closeSync(fd);
    throw error;
  }
}
