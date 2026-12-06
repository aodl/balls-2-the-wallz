import assert from 'node:assert/strict';
import test from 'node:test';
import {sha} from '../../tools/frontend_incremental_fixture.mjs';
import {stockRelease, stockPublication, nextStockPublication, stockRetentionPath} from '../../tools/frontend_stock_release.mjs';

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

test('durable retention shares media across three rapid versions and blocks premature eviction', () => {
  const legacy = stockRelease(source,{legacy:true});
  const [first, second, third, fourth] = ['blue','red','cyan','gold'].map(color =>
    stockRelease({...source,'/style.css':variant('a{color:'+color+'}')}));
  const releases = new Map([legacy,first,second,third,fourth].map(release => [release.manifest.id, release]));
  const publish = (current, release, now) => nextStockPublication({current:JSON.parse(JSON.stringify(current)),
    active:release.manifest.id,releases,now});
  const start = 1_800_000_000_000;
  const day = 86_400_000;
  const one = publish({active:legacy.manifest.id}, first, start);
  const two = publish(one.retention, second, start + 1);
  const three = publish(two.retention, third, start + 2);
  const audio = '/audio/b2z-v1/tutorial.flac';
  const media = route(three,audio);
  for (const release of [first,second,third]) {
    assert.equal(route(three,release.manifest.prefix+audio),media);
    assert(three.assets.has(release.manifest.routes['/style.css'].key));
  }
  assert.deepEqual(JSON.parse(three.assets.get(route(three,stockRetentionPath)).variants[0].body),three.retention);
  assert.throws(()=>publish(three.retention,fourth,start+3),/Retention capacity exhausted/);
  const rolled = publish(three.retention,second,start+4);
  assert.equal(rolled.active,second.manifest.id);
  assert.equal(rolled.previous,third.manifest.id);
  const expired = publish(rolled.retention,fourth,start+day+10);
  assert(!expired.assets.has(first.manifest.routes['/style.css'].key));
  assert(!route(expired,first.manifest.prefix+audio));
  assert(expired.assets.has(media));
  assert(route(expired,third.manifest.prefix+audio) === undefined);
  assert(route(expired,second.manifest.prefix+audio));
  const withoutLegacy = publish(expired.retention,fourth,start+7*day);
  assert(!route(withoutLegacy,audio));
  assert(withoutLegacy.assets.has(media));
  assert.throws(()=>publish(withoutLegacy.retention,legacy,start+7*day+1),/Legacy rollback window expired/);
});

test('stock planning rejects activation of the withdrawn landscape release', () => {
  const active = 'be9453c44a537666c415cff4a3b411e674942c4f9b9997062323cd8afe568344';
  assert.throws(() => nextStockPublication({active}), /Withdrawn gameplay-composition release/);
});
