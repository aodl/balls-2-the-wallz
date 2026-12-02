import assert from 'node:assert/strict';
import test from 'node:test';
import {sha} from '../../tools/frontend_incremental_fixture.mjs';
import {stockRelease, stockPublication} from '../../tools/frontend_stock_release.mjs';

const variant = value => {
  const body = Buffer.from(value);
  return [{encoding:'identity', bytes:body.length, sha256:sha(body), body}];
};
const source = {
  '/index.html':variant('<link href="./style.css"><script src="./app.mjs"></script><img src="/icon.svg">'),
  '/404.html':variant('Missing'),
  '/app.mjs':variant('export {};'),
  '/style.css':variant('a{color:green}'),
  '/icon.svg':variant('<svg/>'),
  '/audio/b2z-v1/tutorial.flac':variant('immutable media'),
};
const route = (plan, from) => plan.rules.find(rule=>rule.from.Exact===from)?.to;

test('active HTML pins a complete version, including module-relative assets', () => {
  const legacy = stockRelease(source,{legacy:true});
  const first = stockRelease({...source,'/style.css':variant('a{color:blue}')});
  const plan = stockPublication({active:first,previous:legacy,legacy});
  const version = first.manifest.prefix;
  const html = plan.assets.get(route(plan,'/')).variants[0].body.toString();
  for (const dependency of ['/style.css','/app.mjs','/icon.svg']) {
    assert(html.includes(version+dependency));
  }
  const audio = '/audio/b2z-v1/tutorial.flac';
  assert.equal(route(plan,version+audio),route(plan,audio));
  assert.equal(route(plan,'/style.css'),legacy.manifest.routes['/style.css'].key);
  assert.equal(route(plan,'/_b2z/active.json'),first.manifestKey);
  assert.equal(route(plan,'/_b2z/previous.json'),legacy.manifestKey);
  assert.equal(plan.rules.at(-1).status,404);
});

test('rollback switches aliases and retains both immutable versions without new assets', () => {
  const a = stockRelease(source);
  const b = stockRelease({...source,'/style.css':variant('a{color:blue}')});
  const active = stockPublication({active:b,previous:a});
  const rollback = stockPublication({active:a,previous:b});
  assert.deepEqual([...active.assets.keys()].sort(),[...rollback.assets.keys()].sort());
  assert.notEqual(route(active,'/'),route(rollback,'/'));
  assert.equal(route(active,b.manifest.prefix+'/style.css'),route(rollback,b.manifest.prefix+'/style.css'));
});
