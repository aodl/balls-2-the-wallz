import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {spawnSync} from 'node:child_process';

test('release build rejects linked dependencies before writing a bundle', t=>{
  mkdirSync('.work',{recursive:true});
  const cwd=mkdtempSync('.work/linked-build-');
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  symlinkSync(resolve('node_modules'),join(cwd,'node_modules'),'junction');
  const attempt=spawnSync(process.execPath,[resolve('tools/build_observer_playability.mjs'),
    '--canister','s5ir5-gqaaa-aaaas-amyna-cai','--output','out'],{cwd,encoding:'utf8'});
  assert.equal(attempt.status,1);
  assert.match(attempt.stderr,/npm ci --ignore-scripts/);
  assert.equal(existsSync(join(cwd,'out')),false);
});
