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

test('restart recovers a committed result without demanding a routine visual sample',async()=>{
 const {needsOutcome}=await import('../../tools/b2z_pilot.mjs');
 const row={id:'original',status:'applied'},state={seen:{},witnessed:{}};
 for(const status of ['prepared','cancelled'])assert.equal(needsOutcome({...row,status},state,true),false);
 for(const status of ['applied','partially_applied','game_rejected','ledger_rejected','duplicate'])
   assert.equal(needsOutcome({...row,status},state,false),true);
 state.seen.original=true;
 assert.equal(needsOutcome(row,state,false),false);
 assert.equal(needsOutcome(row,state,true),true);
 assert.equal(needsOutcome({...row,status:'game_rejected'},state,true),false);
 state.witnessed.original=true;
 assert.equal(needsOutcome(row,state,true),false);
 assert.equal(needsOutcome({...row,status:'ambiguous'},state,false),true);
});

test('supervisor termination leaves a hold, interrupt and expiry end authority',async t=>{
  const dir=directory(t),module=new URL('../../tools/b2z_pilot.mjs',import.meta.url);
  const child=spawn(process.execPath,['--input-type=module','-e',`
    import {bindRunnerSignals} from '${module}';
    import {once} from 'node:events';
    import {readFileSync,writeFileSync,unlinkSync,symlinkSync} from 'node:fs';
    import assert from 'node:assert/strict';
    const dir=process.argv[1],hold=dir+'/HOLD',stop=dir+'/STOP';
    let stopped=false,approved=true,resume;
    const executor={sustained:true,stopped:()=>stopped,isApproved:()=>approved,emergency_stop(){stopped=true;}};
    const unbind=bindRunnerSignals(dir,executor,value=>{resume=value;});
    const send=async(name,expected)=>{
      resume=undefined;
      const received=once(process,name);
      process.kill(process.pid,name);
      await received;
      assert.equal(resume,expected);
      assert.equal(stopped,!expected);
    };
    const keepAlive=setInterval(()=>{},10000);
    await send('SIGTERM',true);
    assert.match(readFileSync(hold,'utf8'),/Reconcile/);
    writeFileSync(hold,'existing');
    await send('SIGTERM',true);
    assert.equal(readFileSync(hold,'utf8'),'existing');
    await send('SIGINT',false);
    await send('SIGTERM',false);
    stopped=false;writeFileSync(stop,'stop');
    await send('SIGTERM',false);
    stopped=false;unlinkSync(stop);approved=false;
    await send('SIGTERM',false);
    stopped=false;approved=true;executor.sustained=false;
    await send('SIGTERM',false);
    stopped=false;executor.sustained=true;unlinkSync(hold);symlinkSync('missing',hold);
    await send('SIGTERM',false);
    unbind();
    clearInterval(keepAlive);
  `,dir],{stdio:'inherit',timeout:15000,killSignal:'SIGKILL'});
  assert.deepEqual(await once(child,'exit'),[0,null]);
});
