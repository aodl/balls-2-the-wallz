/** Full frozen asset inventory through pinned official certified-assets v1.0.0. */
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {IDL} from '@icp-sdk/core/candid';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {blob, contentType, controller, differs, digest, fixtureClient, headers, loadRelease,
  measuredStage, serialize, sha, stranger, text, u64} from './frontend_incremental_fixture.mjs';

const [endpoint, bundle, work, output, officialFile, profile] = process.argv.slice(2);
const official = await readFile(officialFile);
assert.equal(sha(official), '1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1');
const base = await loadRelease(join(work, 'base'));
const compact = await loadRelease(join(work, 'candidate'));
const policy = JSON.parse(await readFile(join(work, 'policy.json')));
const encoding = IDL.Variant({Identity: IDL.Null, Gzip: IDL.Null});
const rule = IDL.Record({from:IDL.Variant({Exact:text,Subtree:text}),
  to:text,status:IDL.Nat16,headers});
const operation = IDL.Variant({
  CreateAsset: IDL.Record({key:text, content_type:text, headers}),
  SetAssetContent: IDL.Record({key:text, encoding, chunk_ids:IDL.Vec(u64), sha256:blob, chunk_sha256:IDL.Vec(blob)}),
  SetRedirectRules: IDL.Record({rules:IDL.Vec(rule)}),
});
const syncType = IDL.Variant({Started:IDL.Record({session_id:u64})});
const proposed = IDL.Variant({Staged:IDL.Record({prospective_state_hash:text, base_state_hash:text, changed_assets:u64})});
const upload = IDL.Record({session_id:u64, chunks:IDL.Vec(blob)});
const execute = IDL.Record({session_id:u64, operations:IDL.Vec(operation), is_final:IDL.Bool});
const chunkSize = 1024 * 1024;
const replica = disposableReplica(endpoint);
const topology = await replica.open();
const result = {topology, pin:sha(official)};
const save = () => writeFile(output, serialize(result));
try {
  const id = await replica.create(2_000_000_000_000n);
  const {call, http} = fixtureClient(replica, id);
  if (profile === 'same-id') {
    const original = await readFile(join(bundle, 'recovery-frontend.wasm'));
    assert.equal(sha(original), 'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee');
    result.original = await measuredStage(replica,id,original,'install');
    await replica.emulateStableFootprint(id);
    const staleStage = await replica.stage(id,official);
    result.inplace = await replica.install(id,official,staleStage,'upgrade',true);
    await replica.clear(id);
    result.inplace_status = await replica.status(id);
    // Clean same-ID disposable migration, independently seeded below.
    for (let round = 0; round < 160; round++) await replica.api('update/tick', {});
    result.empty = await measuredStage(replica, id, official, 'reinstall');
    const absent = await http('/index.html');
    result.unseeded_response = absent.status;
  } else {
    result.empty = await measuredStage(replica, id, official, 'install');
  }
  await call('set_governance', [IDL.Opt(IDL.Principal)], [[controller]]);
  result.unauthorized = await call('start_sync', [], [], syncType, {sender:stranger, rejected:true});
  async function publish(previous, next, check, rules) {
    const start = await replica.status(id);
    const {Started:{session_id}} = await call('start_sync', [], [], syncType);
    const ops = [];
    let rawBytes = 0, chunks = 0;
    const changed = [];
    for (const [key, variants] of Object.entries(next)) {
      if (!differs(previous[key], variants)) continue;
      changed.push(key);
      if (!previous[key]) ops.push({CreateAsset:{key, content_type:contentType(key), headers:[
        ...policy,['cache-control',key.endsWith('.flac')?'public, max-age=31536000, immutable':'no-cache'],
      ]}});
      for (const variant of variants) {
        const bytes = variant.body;
        const ids = [], hashes = [];
        for (let i = 0; i < bytes.length; i += chunkSize) {
          const part = bytes.subarray(i, i + chunkSize);
          ids.push(...await call('upload_chunks', [upload], [{session_id, chunks:[part]}], IDL.Vec(u64)));
          hashes.push(digest(part));
          rawBytes += part.length;
          chunks++;
        }
        ops.push({SetAssetContent:{key, encoding:variant.encoding === 'gzip' ? {Gzip:null} : {Identity:null},
          chunk_ids:ids, sha256:digest(bytes), chunk_sha256:hashes}});
      }
    }
    if (rules) ops.push({SetRedirectRules:{rules}});
    const uploaded = await replica.status(id);
    await call('execute_operations', [execute], [{session_id, operations:ops, is_final:true}], IDL.Opt(blob));
    const {Staged:pending} = await call('proposed_state', [], [], proposed, {query:true});
    const staged = await replica.status(id);
    if (check) await check(pending);
    await call('commit_proposed_state', [text], [pending.prospective_state_hash]);
    const committed = await replica.status(id);
    return {rawBytes, chunks, changed, start, uploaded, staged, committed, pending,
      net_cycles:start.balance - committed.balance,
      peak_storage_projection:start.balance - staged.balance + staged.estimated_freezing};
  }
  if (profile === 'architecture') {
    const rules = [
      {from:{Exact:'/'},to:'/index.html',status:200,headers:[]},
      {from:{Subtree:'/'},to:'/404.html',status:404,headers:[]},
    ];
    const html = variants => variants[0].body.toString();
    const variant = (body, encoding='identity') => ({body,encoding,bytes:body.length,sha256:sha(body)});
    const exact = async (path,expected) => {
      const response = await http(path);
      const parts = [response.body];
      if (response.status===206) {
        const total = Number(response.headers['content-range'].split('/')[1]);
        for (let offset=response.body.length; offset<total;) {
          const next = await http(path,'GET','identity',[['range','bytes='+offset+'-']]);
          assert.equal(next.status,206,path);
          assert(next.headers['content-range'].startsWith('bytes '+offset+'-'),path);
          assert(next.body.length>0,path);
          parts.push(next.body);
          offset += next.body.length;
        }
      } else assert.equal(response.status,200,path);
      assert.equal(sha(Buffer.concat(parts)),expected,path);
    };
    const v = '/_b2z/'+compact['/app.mjs'][0].sha256;
    // Existing unversioned app URLs stay bound to the old HTML across cutover.
    const next = {...base};
    let index = html(compact['/index.html']);
    for (const path of ['/app.mjs','/style.css','/developer-speed.mjs']) {
      const ref = [path,'.'+path].find(value=>index.includes('"'+value+'"'));
      assert(ref,path);
      const target = differs(base[path],compact[path]) ? v+path : path;
      index = index.replace('"'+ref+'"','"'+target+'"');
      if (target!==path) next[target] = compact[path];
    }
    next['/index.html'] = [variant(Buffer.from(index)),variant(gzipSync(index,{level:9}),'gzip')];
    result.full_seed = await publish({},base,null,rules);
    const preCutover = await http('/');
    assert.equal(sha(preCutover.body),base['/index.html'][0].sha256);
    const beforeMedia = Object.keys(base).filter(path=>path.endsWith('.flac'));
    assert.equal(beforeMedia.length,60);
    result.versioned = await publish(base,next,async ()=>{
      await exact('/',base['/index.html'][0].sha256);
      result.wrong_manifest = Boolean(await call('commit_proposed_state',[text],['0'.repeat(64)],null,{rejected:true}));
    });
    assert(!result.versioned.changed.some(path=>path.endsWith('.flac')));
    await exact('/',next['/index.html'][0].sha256);
    await exact('/app.mjs',base['/app.mjs'][0].sha256);
    await exact('/style.css',base['/style.css'][0].sha256);
    await exact(v+'/app.mjs',compact['/app.mjs'][0].sha256);
    const missing = await http('/missing-not-found');
    assert.equal(missing.status,404);
    assert.equal(sha(missing.body),base['/404.html'][0].sha256);
    assert.equal(missing.headers['content-security-policy'],Object.fromEntries(policy)['content-security-policy']);
    const head = await http('/style.css','HEAD');
    result.contract = {branded_body:sha(missing.body),missing_status:missing.status,
      head_status:head.status,head_bytes:head.body.length,head_content_length:head.headers['content-length']??null};
    const old = {...next,'/index.html':base['/index.html']};
    result.rollback = await publish(next,old);
    await exact('/',base['/index.html'][0].sha256);
    await exact(v+'/app.mjs',compact['/app.mjs'][0].sha256);
    result.repeated = await publish(old,next);
    await exact('/',next['/index.html'][0].sha256);
    const cssPath = differs(base['/style.css'],compact['/style.css']) ? v+'/style.css' : '/style.css';
    const css = Buffer.concat([compact['/style.css'][0].body,Buffer.from('\n/* Disposable CSS release */\n')]);
    const newCss = '/_b2z/'+sha(css)+'/style.css';
    const newerHtml = index.replace('"'+cssPath+'"','"'+newCss+'"');
    assert.notEqual(newerHtml,index);
    const newer = {...next,
      [newCss]:[variant(css),variant(gzipSync(css,{level:9}),'gzip')],
      '/index.html':[variant(Buffer.from(newerHtml)),variant(gzipSync(newerHtml,{level:9}),'gzip')],
    };
    result.second_update = await publish(next,newer);
    assert(result.second_update.changed.every(path=>path==='/index.html'||path===newCss));
    await exact(newCss,sha(css));
    await exact(cssPath,compact['/style.css'][0].sha256);
    const retained = {...newer,'/index.html':next['/index.html']};
    result.second_recovery = await publish(newer,retained);
    await exact('/',next['/index.html'][0].sha256);
    const media = beforeMedia.sort((a,b)=>base[b][0].bytes-base[a][0].bytes)[0];
    const alias = {from:{Exact:'/media-reused.flac'},to:media,status:200,headers:[]};
    result.reuse = await publish(retained,retained,null,[alias,...rules]);
    assert.equal(result.reuse.rawBytes,0);
    // Official multi-chunk assets may respond with a certified first slice.
    const originalMedia = await http(media);
    const aliasedMedia = await http('/media-reused.flac');
    assert.equal(originalMedia.status,aliasedMedia.status);
    assert.deepEqual(originalMedia.body,aliasedMedia.body);
    const track = base[media][0].body;
    const added = {...retained,'/media-probe.flac':[variant(track)]};
    result.addition = await publish(retained,added);
    const replacement = beforeMedia.find(path=>path!==media);
    const replaced = {...added,'/media-probe.flac':base[replacement]};
    result.replacement = await publish(added,replaced);
    const stale = (await call('start_sync',[],[],syncType)).Started.session_id;
    await call('upload_chunks',[upload],[{session_id:stale,chunks:[Buffer.from('interrupted')]}],IDL.Vec(u64));
    await call('discard_proposed_state');
    result.stale = Boolean(await call('upload_chunks',[upload],[{session_id:stale,chunks:[Buffer.from('late')]}],
      IDL.Vec(u64),{rejected:true}));
    await save();
    result.serving_upgrade = await measuredStage(replica,id,official,'upgrade');
    await exact('/',next['/index.html'][0].sha256);
    await exact('/app.mjs',base['/app.mjs'][0].sha256);
    await exact(v+'/app.mjs',compact['/app.mjs'][0].sha256);
    assert.equal(sha((await http('/still-missing')).body),base['/404.html'][0].sha256);
    result.durable = true;
    await save();
    console.log('PASS stock full-inventory versioned cutover, durable upgrade, and branded GET 404; HEAD remains unsupported.');
  } else {
    result.full_seed = await publish({}, base);
    await save();
    const before = await http('/index.html');
    const rejected = {};
    result.compact = await publish(base, compact, async pending => {
      assert.equal(sha((await http('/index.html')).body), sha(before.body));
      rejected.wrong_hash = await call('commit_proposed_state', [text], ['0'.repeat(64)], null, {rejected:true});
      assert.equal(sha((await http('/index.html')).body), sha(before.body));
      assert.equal(pending.changed_assets, 3n);
    });
    result.rejected = rejected;
    const after = await http('/index.html');
    assert.equal(sha(after.body), compact['/index.html'][0].sha256);
    const large = Object.entries(compact).filter(([path]) => path.endsWith('.flac'))
      .sort((a, b) => b[1][0].body.length - a[1][0].body.length)[0];
    // Publish an actual large FLAC at a separate fixture URL, using its exact bytes.
    const addition = {...compact, '/media-probe.flac': large[1]};
    result.large = await publish(compact, addition);
    await save();
    result.recovery = await publish(addition, {...base, '/media-probe.flac':large[1]});
    assert.equal(sha((await http('/index.html')).body), sha(before.body));
    const start = await call('start_sync', [], [], syncType);
    const staleId = start.Started.session_id;
    await call('upload_chunks', [upload], [{session_id:staleId, chunks:[Buffer.from('incomplete')]}], IDL.Vec(u64));
    await call('discard_proposed_state');
    result.stale = await call('upload_chunks', [upload], [{session_id:staleId, chunks:[Buffer.from('stale')]}],
      IDL.Vec(u64), {rejected:true});
    const head = await http('/style.css', 'HEAD');
    const missing = await http('/missing-not-found');
    result.contract = {head_status:head.status, head_body_bytes:head.body.length,
      missing_status:missing.status, missing_body_bytes:missing.body.length,
      cached_original_index_still_names_mutable_assets:before.body.includes(Buffer.from('/app.mjs'))};
    result.final = await replica.status(id);
    if (profile === 'same-id') {
      const original = await readFile(join(bundle, 'recovery-frontend.wasm'));
      result.raw_immediate_recovery = await measuredStage(replica,id,original,'upgrade');
      assert.equal(sha((await http('/index.html')).body),base['/index.html'][0].sha256);
    }
    await save();
    console.log('Official full inventory, UI update, media addition and UI recovery measured.');
  }
} finally {
  await replica.close();
}
