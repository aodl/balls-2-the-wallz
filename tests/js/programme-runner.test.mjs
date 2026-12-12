import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {mkdtempSync,rmSync,statSync,symlinkSync,writeFileSync} from 'node:fs';
import {acquireRunner} from '../../packages/agents/b2z/runner-lock.mjs';

function directory(t){
  const dir=mkdtempSync(join(tmpdir(),'b2z-runner-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}

test('live runner excludes a second writer and releases the same inode on abrupt exit',async t=>{
  const dir=directory(t);
  const module=new URL('../../packages/agents/b2z/runner-lock.mjs',import.meta.url);
  const child=spawn(process.execPath,['--input-type=module','-e',
    `import {acquireRunner} from '${module}';
     acquireRunner(process.argv[1]);process.send('locked');setInterval(()=>{},10000);`,dir],
    {stdio:['ignore','ignore','inherit','ipc']});
  t.after(()=>{if(child.exitCode===null && !child.signalCode)child.kill();});
  const signal=await Promise.race([once(child,'message'),once(child,'exit')]);
  assert.deepEqual(signal,['locked',undefined]);
  const inode=statSync(join(dir,'runner.lock')).ino;
  assert.throws(()=>acquireRunner(dir),/RUNNER_ALREADY_ACTIVE/);
  const exit=once(child,'exit');
  child.kill('SIGKILL');
  await exit;
  const release=acquireRunner(dir);
  try{
    assert.equal(statSync(join(dir,'runner.lock')).ino,inode);
    assert.throws(()=>acquireRunner(dir),/RUNNER_ALREADY_ACTIVE/);
  }finally{release();}
  acquireRunner(dir)();
});

test('an unrelated lock file cannot be selected by symlink',t=>{
  const dir=directory(t),target=join(dir,'other');
  writeFileSync(target,'fixture',{mode:0o600});
  symlinkSync(target,join(dir,'runner.lock'));
  assert.throws(()=>acquireRunner(dir),/ELOOP/);
});

import {appendEpisode} from '../../tools/b2z_pilot.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';

test('rotation keeps ordered failures and recovers interruption after sealed segment',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl');
 const first='{"error":"missing frame"}\n', next='{"receipt":12}\n';
 appendEpisode(dir,first,32);
 appendEpisode(dir,next,32);
 const part=join(dir,'episodes.0001.jsonl.gz');
 assert.equal(gunzipSync(readFileSync(part)).toString(),first);
 assert.equal(readFileSync(file,'utf8'),next);
 writeFileSync(file,first);
 appendEpisode(dir,next,32);
 assert.equal(readdirSync(dir).length,2);
 assert.equal(readFileSync(file,'utf8'),next);
 assert.throws(()=>appendEpisode(dir,'x'.repeat(33),32),/EPISODE_TOO_LARGE/);
 assert.equal(gunzipSync(readFileSync(part)).toString(),first);
});
