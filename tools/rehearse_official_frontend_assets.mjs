/** Full frozen asset inventory through pinned official certified-assets v1.0.0. */
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {IDL} from '@icp-sdk/core/candid';
import {stockRelease, stockPublication, nextStockPublication, stockRetentionPath, stockAssetHeaders, stockStateHash, STOCK_UPLOAD_CHUNK_BYTES} from './frontend_stock_release.mjs';
import {disposableProofs} from './lib/disposable_http_proofs.mjs';
import {disposableReplica} from './frontend_disposable_replica.mjs';
import {blob, contentType, controller, differs, digest, fixtureClient, headers, loadRelease,
  measuredStage, serialize, sha, stranger, text, u64} from './frontend_incremental_fixture.mjs';

const [endpoint, bundle, work, output, officialFile, profile, option, migrationFile, migrationHash] = process.argv.slice(2);
const official = await readFile(officialFile);
const qualification = profile === 'qualify-layout';
const routine = profile === 'routine-publication';
const signed = routine || qualification || profile === 'release-layout';
const releaseLayout = routine || qualification || ['seed-layout', 'release-layout'].includes(profile);
assert.equal(sha(official), signed ? option :
  '1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1');
const base = await loadRelease(join(work, 'base'));
const compact = await loadRelease(join(work, 'candidate'));
const policy = JSON.parse(await readFile(join(work, 'policy.json')));
const encoding = IDL.Variant({Identity: IDL.Null, Gzip: IDL.Null});
const rule = IDL.Record({from:IDL.Variant({Exact:text,Subtree:text}),
  to:text,status:IDL.Nat16,headers});
const operation = IDL.Variant({
  DeleteAsset: IDL.Record({key:text}),
  CreateAsset: IDL.Record({key:text, content_type:text, headers}),
  SetAssetContent: IDL.Record({key:text, encoding, chunk_ids:IDL.Vec(u64), sha256:blob, chunk_sha256:IDL.Vec(blob)}),
  SetRedirectRules: IDL.Record({rules:IDL.Vec(rule)}),
});
const syncType = IDL.Variant({Started:IDL.Record({session_id:u64})});
const proposed = IDL.Variant({None:IDL.Null,Staged:IDL.Record({prospective_state_hash:text, base_state_hash:text, changed_assets:u64})});
const upload = IDL.Record({session_id:u64, chunks:IDL.Vec(blob)});
const execute = IDL.Record({session_id:u64, operations:IDL.Vec(operation), is_final:IDL.Bool});
const chunkSize = STOCK_UPLOAD_CHUNK_BYTES;
const replica = disposableReplica(endpoint);
const topology = await replica.open({gateway: signed});
const result = {topology, pin:sha(official)};
const save = () => writeFile(output, serialize(result));
try {
  if (signed || profile === 'seed-layout') {
    const millis = signed ? Date.now() : 1_800_000_000_000;
    await replica.api('update/set_certified_time',{nanos_since_epoch:millis*1e6});
  }
  const id = await replica.create(qualification ? 800_000_000_000n : 3_000_000_000_000n);
  const {call, http} = fixtureClient(replica, id);
  let gateway;
  async function browserAcceptance(phase) {
    const python = process.env.B2Z_REHEARSAL_BROWSER;
    if (!python) return;
    gateway ??= await replica.openGateway();
    const url = 'http://' + id.toText() + '.localhost:' + new URL(gateway).port;
    await replica.api('auto_progress',{artificial_delay_ms:null});
    try {
      await new Promise((resolve,reject)=>{
        const process = spawn(python,['-B','tools/verify_frontend_reinstall_browser.py',url,work,phase],{stdio:'inherit'});
        process.once('error',reject);
        process.once('exit',(code,signal)=>code===0?resolve():reject(Error('browser '+phase+' exited '+(signal??code))));
      });
      result['browser_'+phase] = 'PASS';
    } catch (error) {
      result['browser_'+phase] = {status:'FAIL',error:error.message};
    } finally {
      await replica.api('stop_progress',{});
    }
  }
  let original, qualifiedStart, windowStart;
  const originalRoutes = new Map(Object.entries({...base,'/':base['/index.html']}));
  const needle = ['/','/app.mjs','/style.css','/configuration-rules20.bin',
    Object.keys(base).filter(path=>path.endsWith('.flac')).sort((a,b)=>base[b][0].bytes-base[a][0].bytes)[0]];
  async function boundary(label, artifact, routes, all = false) {
    const tested = all ? [...routes.keys()] : needle;
    gateway ??= await replica.openGateway();
    await replica.api('auto_progress',{artificial_delay_ms:null});
    try {
      const {module,nodes,request,checkProof} = await disposableProofs(gateway,id.toText());
      assert.equal(module,sha(artifact));
      assert.equal(nodes,13);
      result.certified_application_nodes = nodes;
      const headers = ['content-type','content-length','cache-control','content-security-policy','permissions-policy','referrer-policy',
        'strict-transport-security','x-content-type-options','x-frame-options','x-xss-protection','cross-origin-resource-policy','etag','set-cookie'];
      const rows = [];
      result.boundaries ??= {};
      result.boundaries[label] = {status:'IN_PROGRESS',module,rows};
      await save();
      for (const path of [...tested,'/deployment.json','/missing.gif']) {
        const present = routes.has(path);
        const variants = routes.get(path) ?? base['/404.html'];
        const status = present ? 200 : 404;
        for (const variant of variants) {
          const reply = await request(path,variant.encoding);
          assert.equal(reply.status,status,path);
          assert.equal(sha(reply.body),variant.sha256,path);
          assert.equal(reply.h['content-encoding']??'identity',variant.encoding,path);
          for (const [name,value] of policy) assert.equal(reply.h[name],value,path);
        }
        const head = await request(path,'identity','HEAD');
        assert.equal(head.status,status,path);
        assert.equal(head.body.length,0,path);
        assert.equal(Number(head.h['content-length']),variants[0].bytes,path);
        const proof = await checkProof(head,'HEAD',headers);
        if (present) assert.deepEqual(proof,['http_expr',...path.slice(1).split('/'),'<$>']);
        else assert.equal(proof.at(-1),'<*>');
        if (path==='/' || !present) {
          await assert.rejects(()=>checkProof(head,'GET',headers));
          await assert.rejects(()=>checkProof({...head,status:410},'HEAD',headers));
          await assert.rejects(()=>checkProof({...head,body:Buffer.from('invalid')},'HEAD',headers));
        }
        rows.push({path,status,gets:variants.length,head:true});
        if (rows.length % 10 === 0) await save();
      }
      result.boundaries[label].status = 'PASS';
      await save();
    } finally {
      await replica.api('stop_progress',{});
    }
  }
  async function emptyAdministration(approver = []) {
    assert.deepEqual(await call('governance',[],[],IDL.Opt(IDL.Principal),{query:true}),approver);
    assert.deepEqual(await call('list_authorized',[],[],IDL.Vec(IDL.Principal),{query:profile==='seed-layout'}),[]);
    assert.deepEqual(await call('proposed_state',[],[],proposed,{query:true}),{None:null});
  }
  if (signed && migrationFile) {
    original = await readFile(join(bundle, 'rules20-floating-shout-developer-frontend.wasm'));
    assert.equal(sha(original),'6b2c000f56e197c6f6b0d885ed639af5f495233b424f838eba915263c59a774b');
    result.original = await measuredStage(replica,id,original,'install','rounds');
    assert.equal(result.original.installed.memory_metrics.stable_memory_size,0n);
    assert.equal(sha((await http('/')).body),base['/index.html'][0].sha256);
    await save();
    if (qualification) {
      await boundary('embedded',original,originalRoutes,true);
      qualifiedStart = BigInt(process.env.B2Z_MIGRATION_TEST_BALANCE ?? '1050000000000');
      const currentBalance = await replica.balance(id);
      assert(qualifiedStart >= currentBalance);
      await replica.add(id,qualifiedStart-currentBalance);
      windowStart = Date.now();
      result.constrained_start = await replica.balance(id);
      assert.equal(result.constrained_start,qualifiedStart);
      await save();
    }
    await browserAcceptance('baseline');
    const migration = await readFile(migrationFile);
    assert.equal(sha(migration),migrationHash);
    assert.notEqual(migrationHash,sha(official),'migration is a one-use seed build');
    result.migration = await measuredStage(replica,id,migration,'upgrade','rounds');
    await save();
    assert.deepEqual(result.migration.installed.settings,result.original.installed.settings);
    assert(result.migration.installed.memory_metrics.stable_memory_size>0n);
    assert.equal(sha((await http('/')).body),base['/index.html'][0].sha256);
    if (qualification) {
      await emptyAdministration();
      await boundary('bootstrap_legacy',migration,originalRoutes,true);
      const rejected = [
        await http('/app.mjs','POST'),
        await http('/app.mjs','PUT'),
        await http('/app.mjs','head'),
        await http('/app.mjs','HEAD','identity',[],Buffer.from('unexpected')),
      ];
      assert.deepEqual(rejected.map(row=>row.status),[405,405,405,400]);
      assert(rejected.every(row=>row.body.length===0&&!row.headers['ic-certificate']));
      result.invalid_http = rejected.map(row=>row.status);
    }
    await save();
  } else if (profile === 'same-id') {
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
      if (!previous[key]) ops.push({CreateAsset:{key, content_type:contentType(key), headers:stockAssetHeaders(key,policy)}});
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
    if (releaseLayout) {
      for (const key of Object.keys(previous)) if (!next[key]) ops.push({DeleteAsset:{key}});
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
  if (releaseLayout) {
    const legacy = stockRelease(base, {legacy:true});
    const first = stockRelease(compact);
    const assets = plan => Object.fromEntries([...plan.assets].map(([key, value])=>[key,value.variants]));
    const phase = plan => ({...plan, files: assets(plan)});
    const baseline = phase(stockPublication({active:legacy,legacy}));
    const candidate = phase(stockPublication({active:first,previous:legacy,legacy}));
    const apply = (before, after, check) => publish(before?.files??{},after.files,async pending => {
      assert.equal(pending.prospective_state_hash,stockStateHash(after,policy),'independently built prospective hash');
      if (before) assert.equal(pending.base_state_hash,stockStateHash(before,policy),'independently built base hash');
      if (check) await check(pending);
    },after.rules);
    const root = plan => plan.files[plan.rules.find(r=>r.from.Exact==='/').to][0];
    const current = async plan => assert.equal(sha((await http('/')).body),root(plan).sha256,'active HTML');
    if (!migrationFile) result.full_seed = await apply(null,baseline);
    await current(baseline);
    assert.equal(Object.keys(base).filter(key=>key.endsWith('.flac')).length,60);
    await save();
    if (profile === 'seed-layout') {
      await call('set_governance',[IDL.Opt(IDL.Principal)],[[]]);
      assert.deepEqual(await call('governance',[],[],IDL.Opt(IDL.Principal),{query:true}),[]);
      assert.deepEqual(await call('list_authorized',[],[],IDL.Vec(IDL.Principal)),[]);
      const bytes = await replica.api('read/get_stable_memory',{canister_id:Buffer.from(id.toUint8Array()).toString('base64')});
      const seed = Buffer.from(bytes.blob,'base64');
      assert.equal(BigInt(seed.length),(await replica.status(id)).memory_metrics.stable_memory_size);
      await writeFile(option,seed);
      result.seed = {bytes:seed.length,sha256:sha(seed),anonymous_governance_removed:true};
      await save();
    } else if (routine) {
      const incumbent=stockRelease(await loadRelease(join(work,'incumbent')));
      const releases=new Map([legacy,incumbent,first].map(r=>[r.manifest.id,r]));
      const begin=Date.now();
      const next=(before,r,at)=>phase(nextStockPublication({current:before,active:r.manifest.id,releases,now:at}));
      const installed=next({active:legacy.manifest.id},incumbent,begin);
      await apply(baseline,installed);
      const routes=plan=>new Map(plan.rules.filter(rule=>rule.from.Exact).map(rule=>[rule.from.Exact,plan.files[rule.to]]));
      let prior=installed;
      for(const [name,release] of [['publication',first],['rollback',incumbent]]){
        const observed=JSON.parse((await http(stockRetentionPath)).body);
        assert.deepEqual(observed,prior.retention);
        const plan=next(observed,release,Date.now());
        const row=await apply(prior,plan);
        assert(!row.changed.some(path=>path.endsWith('.flac')));
        await current(plan);
        assert.deepEqual(JSON.parse((await http(stockRetentionPath)).body),plan.retention);
        await emptyAdministration([controller]);
        result[name]={...row,retention:plan.retention};
        await boundary(name,official,routes(plan),name==='publication');
        prior=plan;
      }
      await save();
    } else if (qualification) {
      const migration = await readFile(migrationFile);
      const sources = new Map([legacy,first].map(release=>[release.manifest.id,release]));
      result.application_manifest = first.manifest;
      result.legacy_manifest = legacy.manifest;
      const routes = plan=>new Map(plan.rules.filter(rule=>rule.from.Exact).map(rule=>[rule.from.Exact,plan.files[rule.to]]));
      const begin = 1_800_000_000_000;
      const day = 86_400_000;
      const make = (current, release, now) => phase(nextStockPublication({current, active:release.manifest.id,releases:sources,now}));
      const checked = async (label, before, next) => {
        const row = await apply(before,next,label==='publication' ? async pending=>{
          result.unauthorized_commit = await call('commit_proposed_state',[text],[pending.prospective_state_hash],null,
            {sender:stranger,rejected:true});
          result.wrong_manifest = await call('commit_proposed_state',[text],['0'.repeat(64)],null,{rejected:true});
        } : null);
        assert.equal(sha((await http(stockRetentionPath)).body),next.files[next.rules.find(r=>r.from.Exact===stockRetentionPath).to][0].sha256);
        assert.deepEqual(JSON.parse((await http(stockRetentionPath)).body),next.retention);
        assert(!row.changed.some(path=>path.endsWith('.flac')));
        result[label] = {...row,retention:next.retention};
        await save();
        return next;
      };
      async function cachedClient(label, release) {
        const python = process.env.B2Z_REHEARSAL_BROWSER;
        if (!python) return;
        const prefix = release.manifest.legacy ? '' : release.manifest.prefix;
        const dependencies = Object.fromEntries(needle.filter(path=>path!=='/').map(path=>
          [prefix+path,release.manifest.routes[path].variants[0].sha256]));
        const spec = join(work,'cached-'+label+'-inputs.json');
        const evidence = join(work,'cached-'+label+'-result.json');
        await writeFile(spec,serialize({entry:release.assets.get(release.manifest.routes['/index.html'].key).variants[0].body.toString(),
          dependencies,policy}));
        gateway ??= await replica.openGateway();
        const url = 'http://' + id.toText() + '.localhost:' + new URL(gateway).port;
        await replica.api('auto_progress',{artificial_delay_ms:null});
        try {
          await new Promise((resolve,reject)=>{
            const child = spawn(python,['-B','tools/verify_stock_cached_client.py',url,spec,evidence],{stdio:'inherit'});
            child.once('error',reject);
            child.once('exit',code=>code===0?resolve():reject(Error('cached client '+label+' exited '+code)));
          });
          result['cached_'+label] = JSON.parse(await readFile(evidence));
        } finally {
          await replica.api('stop_progress',{});
        }
      }
      const active = await checked('publication',baseline,make({active:legacy.manifest.id},first,begin));
      await boundary('new_application',migration,routes(active));
      result.normal_upgrade = await measuredStage(replica,id,official,'upgrade','rounds');
      await emptyAdministration([controller]);
      await boundary('normal_serving',official,routes(active),true);
      const large = needle.at(-1);
      const expectedRange = base[large][0].body.subarray(STOCK_UPLOAD_CHUNK_BYTES);
      const ranged = await http(first.manifest.prefix+large,'GET','identity',[['range','bytes=1048576-']]);
      assert.equal(ranged.status,206);
      assert.equal(sha(ranged.body),sha(expectedRange));
      assert.equal(ranged.headers['content-range'],`bytes 1048576-${base[large][0].bytes-1}/${base[large][0].bytes}`);
      result.stock_range = {path:large,status:ranged.status,range:ranged.headers['content-range'],sha256:sha(ranged.body)};
      const variant = value => ({encoding:'identity',body:value,sha256:sha(value),bytes:value.length});
      const small = n => {
        const css = Buffer.concat([compact['/style.css'][0].body,Buffer.from('\n/* Disposable trial '+n+' */\n')]);
        const release = stockRelease({...compact,'/style.css':[variant(css),{...variant(gzipSync(css,{level:9})),encoding:'gzip'}]});
        sources.set(release.manifest.id,release);
        return release;
      };
      const second = small(2), third = small(3), fourth = small(4);
      const durable = async () => JSON.parse((await http(stockRetentionPath)).body);
      const two = await checked('css_publication',active,make(await durable(),second,begin+1));
      const three = await checked('third_publication',two,make(await durable(),third,begin+2));
      await cachedClient('legacy',legacy);
      await cachedClient('versioned',first);
      async function exactStockBytes(path, expected) {
        for (let offset=0; offset<expected.bytes; offset+=STOCK_UPLOAD_CHUNK_BYTES) {
          const response = await http(path,'GET','identity',[['range',`bytes=${offset}-`]]);
          const end = Math.min(offset+STOCK_UPLOAD_CHUNK_BYTES,expected.bytes);
          const chunked = expected.bytes > STOCK_UPLOAD_CHUNK_BYTES;
          assert.equal(response.status,chunked?206:200,path);
          if (chunked) assert.equal(response.headers['content-range'],`bytes ${offset}-${end-1}/${expected.bytes}`);
          assert.equal(sha(response.body),sha(expected.body.subarray(offset,end)),path);
        }
      }
      const held = await durable();
      assert.throws(()=>make(held,fourth,begin+3),/Retention capacity exhausted/);
      for (const release of [first,second,third]) {
        const audio = needle.at(-1);
        await exactStockBytes(release.manifest.prefix+audio,base[audio][0]);
        await exactStockBytes(release.manifest.prefix+'/app.mjs',compact['/app.mjs'][0]);
      }
      const rolled = await checked('compatible_rollback',three,make(await durable(),second,begin+4));
      await boundary('compatible_rollback',official,routes(rolled));
      const expired = await checked('safe_expiry',rolled,make(await durable(),fourth,begin+day+5));
      assert.equal((await http(first.manifest.prefix+'/style.css')).status,404);
      assert(expired.assets.has(second.manifest.routes[needle.at(-1)].key));
      await browserAcceptance('candidate');
      const afterLegacy = await checked('legacy_expiry',expired,make(await durable(),fourth,begin+7*day));
      assert.equal((await http(needle.at(-1))).status,404);
      assert(afterLegacy.assets.has(second.manifest.routes[needle.at(-1)].key));
      await exactStockBytes(fourth.manifest.prefix+needle.at(-1),base[needle.at(-1)][0]);
      await save();
      result.exceptional_start = await replica.status(id);
      result.exceptional_restore = await measuredStage(replica,id,original,'upgrade','rounds');
      assert.equal(result.exceptional_restore.installed.memory_metrics.stable_memory_size,result.exceptional_start.memory_metrics.stable_memory_size);
      assert.deepEqual(result.exceptional_restore.installed.settings,result.original.installed.settings);
      await boundary('embedded_recovery',original,originalRoutes,true);
      await browserAcceptance('recovery');
      result.constrained_end = await replica.status(id);
      result.resource_window_seconds = Math.ceil((Date.now()-windowStart)/1000);
      assert.equal(result.constrained_end.memory_metrics.wasm_chunk_store_size,0n);
      assert.equal(result.constrained_end.memory_metrics.snapshots_size,0n);
      assert(result.constrained_end.balance > result.constrained_end.estimated_freezing);
      await save();

      // An isolated failure probe from an intact embedded frontend whose
      // nonempty stable allocation must make the bootstrap trap. Funding
      // for this disposable probe is outside the completed constrained chain.
      await replica.add(id,1_000_000_000_000n);
      const beforeTrap = await replica.status(id);
      const stage = await replica.stage(id,migration);
      result.trapping_bootstrap = await replica.install(id,migration,stage,'upgrade','rounds');
      await save();
      assert.match(result.trapping_bootstrap.error?.reject_message??'',/requires empty stable memory/);
      await replica.clear(id);
      const unchanged = await replica.status(id);
      assert.equal(unchanged.module_sha256,beforeTrap.module_sha256);
      assert.deepEqual(unchanged.memory_metrics,beforeTrap.memory_metrics);
      await boundary('trapping_bootstrap_preserved_root',original,originalRoutes);
      result.final = unchanged;
      await save();
      if (process.env.B2Z_REHEARSAL_BROWSER) {
        assert.equal(result.browser_baseline,'PASS');
        assert.equal(result.browser_candidate,'PASS');
      }
    } else {
      const stale = (await call('start_sync',[],[],syncType)).Started.session_id;
      await call('upload_chunks',[upload],[{session_id:stale,chunks:[Buffer.from('interrupted')]}],IDL.Vec(u64));
      await call('discard_proposed_state');
      result.stale = Boolean(await call('upload_chunks',[upload],[{session_id:stale,chunks:[Buffer.from('late')]}],
        IDL.Vec(u64),{rejected:true}));
      await current(baseline);
      result.versioned = await apply(baseline,candidate,async ()=>{
        await current(baseline);
        result.wrong_manifest = Boolean(await call('commit_proposed_state',[text],['0'.repeat(64)],null,{rejected:true}));
      });
      assert(!result.versioned.changed.some(path=>path.endsWith('.flac')));
      await current(candidate);
      const cssBody = Buffer.concat([compact['/style.css'][0].body,Buffer.from('\n/* Disposable scoped CSS update */\n')]);
      const bodyVariant = (body, encoding) => ({body, encoding, bytes:body.length, sha256:sha(body)});
      const second = stockRelease({...compact,'/style.css':[bodyVariant(cssBody,'identity'),bodyVariant(gzipSync(cssBody,{level:9}),'gzip')]});
      const cssUpdate = phase(stockPublication({active:second,previous:first,legacy}));
      result.css = await apply(candidate,cssUpdate,()=>current(candidate));
      assert(!result.css.changed.some(path=>path.endsWith('.flac')));
      await current(cssUpdate);
      const rolledBack = phase(stockPublication({active:first,previous:second,legacy}));
      result.rollback = await apply(cssUpdate,rolledBack,()=>current(cssUpdate));
      assert.equal(result.rollback.rawBytes,0);
      await current(rolledBack);
      const mediaPath = Object.keys(base).filter(key=>key.endsWith('.flac'))
        .sort((a,b)=>base[b][0].bytes-base[a][0].bytes)[0];
      const large = variant => {
        const body = Buffer.from(base[mediaPath][0].body);
        body[body.length - 1] ^= variant;
        return bodyVariant(body,'identity');
      };
      const mediaA = stockRelease({...compact,'/disposable-probe.flac':[large(1)]});
      const added = phase(stockPublication({active:mediaA,previous:first,legacy}));
      result.large_addition = await apply(rolledBack,added,()=>current(rolledBack));
      const mediaB = stockRelease({...compact,'/disposable-probe.flac':[large(2)]});
      const replaced = phase(stockPublication({active:mediaB,previous:mediaA,legacy}));
      result.large_replacement = await apply(added,replaced,()=>current(added));
      const final = phase(stockPublication({active:first,previous:second,legacy}));
      await apply(replaced,final);
      await current(final);
      await save();
      result.serving_upgrade = await measuredStage(replica,id,official,'upgrade','rounds');
      await current(rolledBack);
      assert.equal(sha((await http('/app.mjs','GET','gzip')).body),base['/app.mjs'].find(v=>v.encoding==='gzip').sha256);
      await save();
      await browserAcceptance('candidate');
      await save();
      gateway ??= await replica.openGateway();
      await replica.api('auto_progress',{artificial_delay_ms:null});
      const {module,request,checkProof} = await disposableProofs(gateway,id.toText());
      assert.equal(module,sha(official));
      const headers = ['content-type','content-length','cache-control','content-security-policy','permissions-policy','referrer-policy',
        'strict-transport-security','x-content-type-options','x-frame-options','x-xss-protection','cross-origin-resource-policy','etag','set-cookie'];
      const gatewayRows = [];
      result.gateway = {status:'IN_PROGRESS',rows:gatewayRows};
      await save();
      for (const rule of rolledBack.rules) {
        if (!rule.from.Exact) continue;
        const url = rule.from.Exact;
        const encodings = rolledBack.files[rule.to];
        for (const encoding of encodings) {
          const reply = await request(url,encoding.encoding,'GET');
          assert.equal(reply.status,200,url);
          assert.equal(sha(reply.body),encoding.sha256,url);
          assert.equal(reply.h['content-encoding']??'identity',encoding.encoding,url);
          for (const [name,value] of policy) assert.equal(reply.h[name],value,url);
        }
        const head = await request(url,'identity','HEAD');
        assert.equal(head.status,200,url);
        assert.equal(head.body.length,0,url);
        assert.equal(Number(head.h['content-length']),encodings[0].bytes,url);
        assert.equal(head.h['content-type'],contentType(rule.to),url);
        const proof = await checkProof(head,'HEAD',headers);
        assert.deepEqual(proof,['http_expr',...url.slice(1).split('/'),'<$>']);
        if (url==='/') await assert.rejects(()=>checkProof(head,'GET',headers));
        gatewayRows.push({url,gets:encodings.length,head:true});
        if (gatewayRows.length % 10 === 0) await save();
      }
      for (const url of ['/missing.gif','/deployment.json','/.ic-assets.json5','/build-manifest.json','/app.mjs.gz']) {
        const missing = await request(url,'identity','GET');
        assert.equal(missing.status,404,url);
        assert.equal(sha(missing.body),base['/404.html'][0].sha256,url);
        const head = await request(url,'identity','HEAD');
        assert.equal(head.status,404,url);
        assert.equal(head.body.length,0,url);
        assert.equal(Number(head.h['content-length']),base['/404.html'][0].bytes,url);
        assert.equal((await checkProof(head,'HEAD',headers)).at(-1),'<*>',url);
        await assert.rejects(()=>checkProof({...head,status:200},'HEAD',headers));
        await assert.rejects(()=>checkProof(head,'GET',headers));
        gatewayRows.push({url,gets:1,head:true,status:404});
        await save();
      }
      await replica.api('stop_progress',{});
      const finalStatus = await replica.status(id);
      assert.equal(finalStatus.memory_metrics.snapshots_size,0n);
      assert.equal(finalStatus.memory_metrics.wasm_chunk_store_size,0n);
      result.gateway.status = 'PASS';
      result.final = finalStatus;
      await save();
      if (process.env.B2Z_REHEARSAL_BROWSER) assert.equal(result.browser_baseline,'PASS');
      if (process.env.B2Z_REHEARSAL_BROWSER) assert.equal(result.browser_candidate,'PASS');
    }
  } else if (profile === 'architecture') {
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
