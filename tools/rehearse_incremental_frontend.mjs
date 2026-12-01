/** Measure the disposable B2Z certified release prototype on real exact assets. */
import assert from 'node:assert/strict';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {IDL} from '@icp-sdk/core/candid';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {blob, differs, digest, fixtureClient, loadRelease, localHttpProofs, measuredStage, serialize, verifyEmbeddedContract,
  sha, stranger, text, u64} from './frontend_incremental_fixture.mjs';

const [endpoint, bundle, work, output, wasmFile, profile] = process.argv.slice(2);
const prototype = await readFile(wasmFile);
const original = await readFile(join(bundle, 'recovery-frontend.wasm'));
assert.equal(sha(original), 'b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee');
const base = await loadRelease(join(work, 'base'));
const compact = await loadRelease(join(work, 'candidate'));
const largest = Object.entries(compact).filter(([path]) => path.endsWith('.flac'))
  .sort((a,b) => b[1][0].bytes-a[1][0].bytes)[0];
const other = Object.keys(compact).find(path => path.endsWith('.flac') && path !== largest[0]);
if (profile === 'subset') {
  const retained = new Set(['/app.mjs','/style.css','/index.html','/404.html','/developer-speed.mjs',largest[0],other]);
  for (const release of [base,compact]) {
    for (const path of Object.keys(release)) if (!retained.has(path)) delete release[path];
  }
}
const entry = IDL.Record({name:text, chunks:IDL.Vec(blob)});
const opt = IDL.Opt(blob);
const chunkSize = 1024 * 1024;
function variant(body, encoding) {
  return {body, encoding, sha256:sha(body), bytes:body.length};
}
function assemble(release, version) {
  const result = {...release};
  let index = release['/index.html'][0].body.toString('utf8');
  for (const path of ['/app.mjs', '/style.css', '/developer-speed.mjs']) {
    const url = '/_b2z/' + version + path;
    const reference = [path,'.'+path].find(value=>index.includes('"'+value+'"'));
    assert(reference,path);
    index = index.replace('"'+reference+'"','"'+url+'"');
    result[url] = release[path];
  }
  const html = Buffer.from(index);
  result['/index.html'] = [variant(html, 'identity'), variant(gzipSync(html,{level:9}), 'gzip')];
  return result;
}
function splitAssets(release) {
  const blocks = new Map();
  const entries = [];
  for (const [path, variants] of Object.entries(release)) {
    for (const variant of variants) {
      const name = path + (variant.encoding === 'gzip' ? '.gz' : '');
      const chunks = [];
      for (let offset = 0; offset < variant.body.length; offset += chunkSize) {
        const part = variant.body.subarray(offset, offset + chunkSize);
        const key = sha(part);
        blocks.set(key, part);
        chunks.push(Buffer.from(key, 'hex'));
      }
      entries.push({name, chunks});
    }
  }
  entries.sort((a,b) => Buffer.compare(Buffer.from(a.name),Buffer.from(b.name)));
  const size = length => {
    const word = Buffer.alloc(4);
    word.writeUInt32LE(length);
    return word;
  };
  const hash = digest(Buffer.concat([Buffer.from('b2z-disposable-release-v1'),
    ...entries.flatMap(({name,chunks}) => [size(Buffer.byteLength(name)),Buffer.from(name),size(chunks.length),...chunks])]));
  return {entries, blocks, hash};
}

const replica = disposableReplica(endpoint);
const topology = await replica.open();
const result = {topology, scope:profile ?? 'full', module:sha(prototype), prototype_bytes:prototype.length};
const save = () => writeFile(output, serialize(result));
try {
  const id = await replica.create(2_000_000_000_000n);
  result.id = id.toText();
  const {call,http} = fixtureClient(replica,id);
  result.existing = await measuredStage(replica,id,original,'install');
  await replica.emulateStableFootprint(id);
  result.installed_legacy_footprint = await replica.status(id);
  result.migration_code = await measuredStage(replica,id,prototype,'upgrade');
  assert.equal(result.migration_code.installed.memory_metrics.stable_memory_size, 75_890_688n);
  result.unseeded_response = (await http('/index.html')).status;
  await save();
  result.unauthorized = await call('begin_release',[opt],[[]],u64,{sender:stranger,rejected:true});
  let current = null;
  let existingBlocks = new Set();
  async function publish(release, check) {
    const after = splitAssets(release);
    const start = await replica.status(id);
    const base = current ? [current.hash] : [];
    const batch = await call('begin_release',[opt],[base],u64);
    let mediaBytes = 0, uploadedBytes = 0, uploadCalls = 0;
    const media = new Set(splitAssets(Object.fromEntries(Object.entries(release)
      .filter(([path]) => path.endsWith('.flac')))).blocks.keys());
    for (const [hash,part] of after.blocks) {
      if (existingBlocks.has(hash)) continue;
      const reply = await call('put_release_chunk',[u64,blob],[batch,part],blob);
      assert.equal(Buffer.from(reply).toString('hex'),hash);
      uploadedBytes += part.length;
      mediaBytes += media.has(hash) ? part.length : 0;
      uploadCalls++;
    }
    const staged = await replica.status(id);
    if (check) await check(batch,after);
    const reply = await call('publish_release',[u64,IDL.Vec(entry),blob],
      [batch,after.entries,after.hash],blob);
    assert.deepEqual(Buffer.from(reply),after.hash);
    const committed = await replica.status(id);
    const retainedPayloadBytes = await call('retained_payload_bytes',[],[],u64,{query:true});
    existingBlocks = new Set([...(current?.blocks.keys() ?? []), ...after.blocks.keys()]);
    current = after;
    return {start,staged,committed,uploadedBytes,mediaBytes,uploadCalls,retainedPayloadBytes,
      net_cycles:start.balance - committed.balance,
      observed_staged_liquidity:start.balance - staged.balance + staged.estimated_freezing,
      release_hash:after.hash.toString('hex')};
  }
  result.full_seed = await publish(base);
  await save();
  const firstHtml = await http('/index.html');
  assert.equal(sha(firstHtml.body),base['/index.html'][0].sha256);
  result.compact_exact = await publish(compact, async (batch,after) => {
    assert.equal(sha((await http('/index.html')).body),sha(firstHtml.body));
    result.rejected_hash = await call('publish_release',[u64,IDL.Vec(entry),blob],
      [batch,after.entries,Buffer.alloc(32)],blob,{rejected:true});
    assert.equal(sha((await http('/index.html')).body),sha(firstHtml.body));
  });
  assert.equal(result.compact_exact.mediaBytes,0);
  await save();
  const policy = JSON.parse(await readFile(join(work,'policy.json')));
  try {
    const certified = await localHttpProofs(replica,id,topology,endpoint);
    result.certified_contract = {status:'PASS',
      ...await verifyEmbeddedContract(certified.http,certified.proof,compact,policy)};
  } catch (error) {
    result.certified_contract = {status:'FAIL',error:error.message};
    result.direct_http_contract = await verifyEmbeddedContract(http,null,compact,policy);
  }
  await save();
  if (profile !== 'full-only') {
    const changed = Object.keys(compact).filter(path => differs(base[path], compact[path]));
    result.verified_exact_changes = {};
    for (const path of changed) {
      result.verified_exact_changes[path] = [];
      for (const v of compact[path]) {
        const reply = await http(path,'GET',v.encoding);
        assert.equal(sha(reply.body),v.sha256,path);
        assert(reply.headers['ic-certificate']);
        result.verified_exact_changes[path].push(v.sha256);
      }
      const head = await http(path,'HEAD');
      assert.equal(head.status,200);
      assert.equal(Number(head.headers['content-length']),compact[path][0].body.length);
      assert.equal(head.body.length,0);
      assert(head.headers['ic-certificate']);
    }
    const missing = await http('/not-a-real-page');
    const missingHead = await http('/not-a-real-page','HEAD');
    assert.equal(missing.status,404);
    assert.equal(sha(missing.body),compact['/404.html'][0].sha256);
    assert.equal(missingHead.status,404);
    assert.equal(missingHead.body.length,0);
    const from = await call('active_release',[],[],opt,{query:true});
    const disrupted = await call('begin_release',[opt],[from],u64);
    await call('put_release_chunk',[u64,blob],[disrupted,Buffer.from('unfinished upload')],blob);
    await call('discard_release',[u64],[disrupted]);
    result.stale = await call('put_release_chunk',[u64,blob],[disrupted,Buffer.from('late')],blob,{rejected:true});
    const oldAddressed = assemble(base,'field-guide');
    const newAddressed = assemble(compact,'compact');
    result.cache_base = await publish(oldAddressed);
    const retainedHtml = (await http('/index.html')).body.toString();
    assert(retainedHtml.includes('/_b2z/field-guide/app.mjs'));
    const previous = current.hash;
    result.cache_compact = await publish(newAddressed);
    const newRelease = current.hash;
    assert.equal(result.cache_compact.mediaBytes,0);
    assert.equal(sha((await http('/_b2z/field-guide/app.mjs')).body),base['/app.mjs'][0].sha256);
    assert.equal(sha((await http('/_b2z/compact/app.mjs')).body),compact['/app.mjs'][0].sha256);
    result.cached_client = 'Retained exact old and new addressed bundles concurrently through publication.';
    const started = await replica.status(id);
    const rollback = await call('recover_release',[blob,blob],[newRelease,previous],blob);
    assert.deepEqual(Buffer.from(rollback),previous);
    const reverted = await replica.status(id);
    result.recovery = {start:started,committed:reverted,uploadedBytes:0,
      net_cycles:started.balance - reverted.balance};
    assert.equal(sha((await http('/index.html')).body),oldAddressed['/index.html'][0].sha256);
    assert.equal(sha((await http('/_b2z/compact/app.mjs')).body),compact['/app.mjs'][0].sha256);
    current = splitAssets(oldAddressed);
    // A replacement at one existing FLAC path with a different exact release FLAC.
    // This exercises reuse of all large content bytes already present in the store.
    result.media_reuse = await publish({...oldAddressed,[other]:largest[1]});
    assert.equal(result.media_reuse.uploadedBytes,0);
    // Add a valid FLAC application metadata block, preserving every audio frame.
    const media = Buffer.from(largest[1][0].body);
    assert.equal(media.subarray(0,4).toString(),'fLaC');
    let currentBlock = 4;
    while (!(media[currentBlock] & 0x80)) currentBlock += 4+media.readUIntBE(currentBlock+1,3);
    const frames = currentBlock+4+media.readUIntBE(currentBlock+1,3);
    media[currentBlock] ^= 0x80;
    const novelty = Buffer.concat([media.subarray(0,frames),Buffer.from([0x82,0,0,4]),Buffer.from('B2Z0'),media.subarray(frames)]);
    result.media_new_bytes = await publish({...oldAddressed,'/media-probe.flac':[variant(novelty,'identity')]});
    assert(result.media_new_bytes.uploadedBytes > 1_000_000);
    assert(result.media_new_bytes.uploadedBytes < largest[1][0].bytes+64);
    await save();
    result.raw_fallback = await measuredStage(replica,id,original,'upgrade');
    assert.equal(result.raw_fallback.installed.memory_metrics.stable_memory_size,75_890_688n);
    assert.equal(sha((await http('/index.html')).body),base['/index.html'][0].sha256);
    await save();
    console.log('PASS exact compact UI update, retained-media deduplication and certified-router prototype rollback');
  }
} finally {
  await replica.close();
}
