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
import {gzipSync,gunzipSync} from 'node:zlib';

test('rotation preserves identical consecutive segments and ordered failures',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl');
 const first='{"error":"missing frame"}\n', next='{"receipt":12}\n';
 appendEpisode(dir,first,32);
 appendEpisode(dir,first,32);
 appendEpisode(dir,next,32);
 const part=join(dir,'episodes.0001.jsonl.gz');
 assert.equal(gunzipSync(readFileSync(part)).toString(),first);
 assert.equal(readFileSync(file,'utf8'),next);
 assert.equal(readdirSync(dir).length,3);
 assert.equal(gunzipSync(readFileSync(join(dir,'episodes.0002.jsonl.gz'))).toString(),first);
 assert.throws(()=>appendEpisode(dir,'x'.repeat(33),32),/EPISODE_TOO_LARGE/);
 assert.equal(gunzipSync(readFileSync(part)).toString(),first);
});

test('restart isolates torn bytes without losing either neighbouring episode',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl');
 const prior='{"kind":"prior"}\n',after='{"kind":"after"}\n';
 const cut=Buffer.from('{"detail":"⚽').subarray(0,-1);
 writeFileSync(file,Buffer.concat([Buffer.from(prior),cut]));
 appendEpisode(dir,after,100);
 const sealed=gunzipSync(readFileSync(join(dir,'episodes.0001.jsonl.gz'))).toString();
 const [first,fragment,end]=sealed.split('\n');
 assert.equal(first+'\n',prior);
 assert.equal(end,'');
 const record=JSON.parse(fragment);
 assert.equal(record.kind,'interrupted_episode');
 assert.deepEqual(Buffer.from(record.fragment_base64,'base64'),cut);
 assert.equal(readFileSync(file,'utf8'),after);
});

test('a near-full segment leaves room to preserve an interrupted UTF-8 decision',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl');
 const first=JSON.stringify({prior:'a'.repeat(80)})+'\n';
 const decision=JSON.stringify({decision:'⚽'.repeat(12)})+'\n';
 const limit=Buffer.byteLength(first+decision);
 appendEpisode(dir,first,limit);
 appendEpisode(dir,decision,limit);
 assert.equal(readFileSync(file,'utf8'),decision);
 const sealed=join(dir,'episodes.0001.jsonl.gz');
 assert.equal(gunzipSync(readFileSync(sealed)).toString(),first);
 const cut=Buffer.from(decision).subarray(0,-4);
 writeFileSync(file,cut);
 appendEpisode(dir,'{}\n',limit);
 const restored=gunzipSync(readFileSync(join(dir,'episodes.0002.jsonl.gz')));
 assert(restored.length<=limit);
 const marker=JSON.parse(restored);
 assert.equal(marker.kind,'interrupted_episode');
 assert.deepEqual(Buffer.from(marker.fragment_base64,'base64'),cut);
 assert.equal(readFileSync(file,'utf8'),'{}\n');
});

test('unterminated records remain evidence and cannot silently exceed a segment',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl');
 writeFileSync(file,'{"kind":"decision"}');
 assert.throws(()=>appendEpisode(dir,'{}\n',32),/EPISODE_FRAGMENT_LIMIT/);
 assert.equal(readFileSync(file,'utf8'),'{"kind":"decision"}');
 appendEpisode(dir,'{}\n');
 const [marker,next]=readFileSync(file,'utf8').trimEnd().split('\n').map(JSON.parse);
 assert.equal(marker.kind,'interrupted_episode');
 assert.equal(Buffer.from(marker.fragment_base64,'base64').toString(),'{"kind":"decision"}');
 assert.deepEqual(next,{});
});

test('an interrupted rotation finishes before even a short restart record',t=>{
 const first='{"error":"missing frame"}\n', short='{}\n';
 for(const active of [true,false]){
  const dir=directory(t),file=join(dir,'episodes.jsonl');
  if(active)writeFileSync(file,first);
  writeFileSync(join(dir,'episodes.pending.jsonl.gz'),gzipSync(first));
  appendEpisode(dir,short,32);
  assert.deepEqual(readdirSync(dir).sort(),['episodes.0001.jsonl.gz','episodes.jsonl']);
  assert.equal(gunzipSync(readFileSync(join(dir,'episodes.0001.jsonl.gz'))).toString(),first);
  assert.equal(readFileSync(file,'utf8'),short);
 }
});

test('conflicting episode evidence stops the append and preserves both files',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl'),pending=join(dir,'episodes.pending.jsonl.gz');
 writeFileSync(file,'{"a":1}\n');
 writeFileSync(pending,gzipSync('{"a":2}\n'));
 assert.throws(()=>appendEpisode(dir,'{}\n'),/EPISODE_CONFLICT/);
 assert.equal(readFileSync(file,'utf8'),'{"a":1}\n');
 assert.equal(gunzipSync(readFileSync(pending)).toString(),'{"a":2}\n');
});

test('an unterminated pending segment cannot become sealed history',t=>{
 const dir=directory(t),pending=join(dir,'episodes.pending.jsonl.gz');
 const bytes=gzipSync('{"kind":"unfinished"');
 writeFileSync(pending,bytes);
 assert.throws(()=>appendEpisode(dir,'{}\n'),/EPISODE_CONFLICT/);
 assert.deepEqual(readdirSync(dir),['episodes.pending.jsonl.gz']);
 assert.deepEqual(readFileSync(pending),bytes);
});

test('a gap or full archive keeps the active episode intact',t=>{
 const dir=directory(t),file=join(dir,'episodes.jsonl'),line='{}\n';
 const part=i=>join(dir,'episodes.'+String(i).padStart(4,'0')+'.jsonl.gz');
 const bytes=gzipSync(line);
 appendEpisode(dir,line,3);
 writeFileSync(part(2),bytes);
 assert.throws(()=>appendEpisode(dir,line,3),/EPISODE_SEQUENCE/);
 assert.equal(readFileSync(file,'utf8'),line);
 for(let i=1;i<=256;i++)if(i!==2)writeFileSync(part(i),bytes);
 assert.throws(()=>appendEpisode(dir,line,3),/EPISODE_STORAGE_LIMIT/);
 assert.equal(readFileSync(file,'utf8'),line);
 assert.deepEqual(readFileSync(part(256)),bytes);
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

test('a superseded decision records the chosen and replacement roots before preparation',async()=>{
 const {decisionExpired}=await import('../../tools/b2z_pilot.mjs');
 const recorded=[],episode=row=>recorded.push(row);
 const selected={head:59n,root:'original'},advanced={head:60n,root:'replacement'};
 assert.equal(decisionExpired('defender',selected.root,selected,episode),false);
 assert.deepEqual(recorded,[]);
 assert.equal(decisionExpired('defender',selected.root,advanced,episode),true);
 assert.deepEqual(recorded,[{kind:'decision_expired_before_preparation',player:'defender',
  selectedRoot:selected.root,reference:advanced}]);
});
