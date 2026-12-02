import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {IDL} from '@icp-sdk/core/candid';
import {Principal} from '@icp-sdk/core/principal';

export const sha = bytes => createHash('sha256').update(bytes).digest('hex');
export const digest = bytes => Buffer.from(sha(bytes), 'hex');
export const blob = IDL.Vec(IDL.Nat8);
export const text = IDL.Text;
export const u64 = IDL.Nat64;
export const headers = IDL.Vec(IDL.Tuple(text, text));
export const controller = Principal.anonymous();
export const stranger = Principal.fromText('rrkah-fqaaa-aaaaa-aaaaq-cai');
const b64 = bytes => Buffer.from(bytes).toString('base64');
const httpArg = IDL.Record({
  method: text, url: text, headers, body: blob, certificate_version: IDL.Opt(IDL.Nat16),
});
const httpResult = IDL.Record({status_code: IDL.Nat16, headers, body: blob});
const unpackHttp = reply => ({
  status: reply.status_code,
  headers: Object.fromEntries(reply.headers.map(([key, value]) => [key.toLowerCase(), value])),
  body: Buffer.from(reply.body),
});
const mimeTypes = {
  mjs: 'text/javascript; charset=utf-8', html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8', json: 'application/json', flac: 'audio/flac',
  ico: 'image/x-icon', svg: 'image/svg+xml', bin: 'application/octet-stream',
  did: 'text/plain; charset=utf-8', md: 'text/plain; charset=utf-8',
};
export function contentType(path) {
  const mime = mimeTypes[path.split('.').at(-1)];
  assert(mime, path);
  return mime;
}
export async function loadRelease(directory) {
  const entries = JSON.parse(await readFile(join(directory, 'inventory.json')));
  const release = {};
  for (const {path, variants} of entries) {
    const verified = await Promise.all(variants.map(async variant => {
      const bytes = await readFile(join(directory, variant.embedded_path));
      assert.equal(bytes.length, variant.bytes, path);
      assert.equal(sha(bytes), variant.sha256, path);
      return {...variant, body: bytes};
    }));
    release[path] = verified;
  }
  return release;
}
export function differs(before, after) {
  return JSON.stringify(before?.map(v => v.sha256)) !== JSON.stringify(after?.map(v => v.sha256));
}
export function fixtureClient(replica, id) {
  const idBytes = b64(id.toUint8Array());
  async function call(method, types = [], values = [], result = null, {
    query = false, sender = controller, rejected = false,
  } = {}) {
    const request = {sender: b64(sender.toUint8Array()), canister_id: idBytes,
      effective_principal: {CanisterId: idBytes}, method, payload: b64(IDL.encode(types, values))};
    const response = query ? await replica.api('read/query', request)
      : await replica.wait((await replica.api('update/submit_ingress_message', request)).Ok);
    if (rejected) {
      assert(response.Err, `${method} accepted a rejected fixture call`);
      return response.Err.reject_message;
    }
    assert(!response.Err, `${method}: ${JSON.stringify(response.Err)}`);
    return result ? IDL.decode([result], Uint8Array.from(Buffer.from(response.Ok, 'base64')))[0] : null;
  }
  async function http(path, method = 'GET', encoding = 'identity', extra = [], body = []) {
    const reply = await call('http_request', [httpArg], [{
      method, url: path, headers: [['accept-encoding', encoding], ...extra],
      body, certificate_version: [2],
    }], httpResult, {query: true});
    return unpackHttp(reply);
  }
  return {call, http};
}
export async function measuredStage(replica, id, bytes, mode, observe = true) {
  const start = await replica.balance(id);
  const stage = await replica.stage(id, bytes);
  const staged = await replica.status(id);
  let install = await replica.install(id, bytes, stage, mode, observe);
  if (install.error?.error_code === 'CanisterInstallCodeRateLimited') {
    for (let round = 0; round < 160; round++) await replica.api('update/tick', {});
    install = await replica.install(id, bytes, stage, mode, observe);
  }
  assert(!install.error, JSON.stringify(install.error));
  const cleanup = await replica.clear(id);
  const installed = await replica.status(id);
  const samples = install.round_balances ?? [install.after_first_round];
  const lowest = samples.reduce((a,b)=>a<b?a:b);
  const reservation = install.before - lowest;
  assert.equal(installed.module_sha256, sha(bytes));
  return {start, staging_debit:stage.debit, staged, install, cleanup, installed, net_cycles: start - installed.balance,
    observed_execution_reservation: reservation,
    peak_projection: start - staged.balance + reservation + staged.estimated_freezing};
}
export function serialize(value) {
  return JSON.stringify(value, (_, v) => typeof v === 'bigint' ? String(v) : v, 2) + '\n';
}

/** Verify the direct certificate for the owned one-subnet replica. */
export async function localHttpProofs(replica, id, topology, endpoint) {
  const {Cbor, Certificate, lookup_path, lookupResultToBuffer, reconstruct, requestIdOf}
    = await import('@icp-sdk/core/agent');
  const [subnet] = Object.keys(topology.subnet_configs);
  const keyReply = await replica.api('read/pub_key', {subnet_id:b64(Principal.fromText(subnet).toUint8Array())});
  const rootKey = Uint8Array.from(keyReply);
  assert.equal(rootKey.length,133);
  // PocketIC's direct query endpoint can otherwise serve a certificate from
  // before the state transition that produced the response witness.
  const now = await replica.api('read/get_time');
  const certifiedTime = BigInt(now.nanos_since_epoch) + 1_000_000n;
  await replica.api('update/set_certified_time', {nanos_since_epoch:Number(certifiedTime)});
  async function http(url, method = 'GET', encoding = 'identity') {
    const arg = IDL.encode([httpArg],[{
      method,url,headers:[['accept-encoding',encoding]],body:[],certificate_version:[2],
    }]);
    const body = Cbor.encode({content:{
      request_type:'query', sender:controller.toUint8Array(), canister_id:id.toUint8Array(),
      method_name:'http_request', arg, ingress_expiry:certifiedTime+120_000_000_000n,
    }});
    const address = new URL('/api/v2/canister/'+id.toText()+'/query',endpoint);
    const reply = await replica.signedQueryFetch(address,{method:'POST',headers:{'content-type':'application/cbor'},body});
    assert.equal(reply.status,200,'disposable query HTTP status');
    const response = Cbor.decode(new Uint8Array(await reply.arrayBuffer()));
    assert.equal(response.status,'replied',url);
    return unpackHttp(IDL.decode([httpResult],Uint8Array.from(response.reply.arg))[0]);
  }
  async function proof(reply,method) {
    const certificate = reply.headers['ic-certificate'];
    const expression = reply.headers['ic-certificateexpression'];
    assert.match(certificate,/version=2/);
    assert.match(expression,/certified_request_headers:\[\],certified_query_parameters:\[\]/);
    assert.match(expression,/response_header_exclusions:ResponseHeaderList\{headers:\[\]\}/);
    const field = name => {
      const match = certificate.match(new RegExp('(?:^|,\\s*)'+name+'=:([^:]+):'));
      assert(match,name);
      return Buffer.from(match[1],'base64');
    };
    const cert = await Certificate.create({
      certificate:field('certificate'), rootKey, principal:{canisterId:id},
      // This fixture never accepts the production root and advances only its own test time.
      disableTimeVerification:true,
    });
    const root = lookupResultToBuffer(cert.lookup_path(['canister',id.toUint8Array(),'certified_data']));
    assert.equal(root?.length,32,'disposable certificate does not contain the 32-byte site root');
    const tree = Cbor.decode(field('tree'));
    assert.deepEqual(Buffer.from(await reconstruct(tree)),Buffer.from(root));
    const path = Cbor.decode(field('expr_path')).map(v=>typeof v==='string'?v:new TextDecoder().decode(v));
    const stableHeaders = [
      'content-type','content-length','content-encoding','cache-control','content-security-policy','permissions-policy',
      'referrer-policy','strict-transport-security','x-content-type-options','x-frame-options',
      'x-xss-protection','cross-origin-resource-policy','ic-certificateexpression',
    ];
    const headers = Object.fromEntries(Object.entries(reply.headers).filter(([name])=>stableHeaders.includes(name)));
    headers[':ic-cert-status'] = reply.status;
    const response = digest(Buffer.concat([Buffer.from(requestIdOf(headers)),digest(reply.body)]));
    const request = digest(Buffer.concat([Buffer.from(requestIdOf({':ic-cert-method':method})),digest(Buffer.alloc(0))]));
    const proof = lookupResultToBuffer(lookup_path([...path,digest(expression),request,response],tree));
    assert.equal(proof?.byteLength,0,'response absent from certified witness');
    return path;
  }
  return {http,proof};
}

export async function verifyEmbeddedContract(http, proof, inventory, policy) {
  const expectedHeaders = {...Object.fromEntries(policy)};
  let gets = 0;
  let heads = 0;
  for (const [path,variants] of Object.entries(inventory)) {
    for (const variant of variants) {
      const reply = await http(path,'GET',variant.encoding);
      assert.equal(reply.status,200,path);
      assert.equal(sha(reply.body),variant.sha256,path);
      assert.equal(reply.headers['content-encoding']??'identity',variant.encoding,path);
      for (const [name,value] of Object.entries(expectedHeaders)) assert.equal(reply.headers[name],value,path);
      if (proof) assert.deepEqual(await proof(reply,'GET'),['http_expr',...path.slice(1).split('/'),'<$>']);
      gets++;
    }
    const head = await http(path,'HEAD');
    assert.equal(head.status,200,path);
    assert.equal(head.body.length,0,path);
    assert.equal(head.headers['content-type'],contentType(path),path);
    assert.equal(Number(head.headers['content-length']),variants[0].bytes,path);
    if (proof) assert.deepEqual(await proof(head,'HEAD'),['http_expr',...path.slice(1).split('/'),'<$>']);
    heads++;
  }
  let routes = 0;
  for (const path of ['/','/blah','/nonexistent/page','/nonexistent/page/','/nonexistent/page?example=1',
    '/missing.js','/missing.css','/missing.svg','/missing.bin','/missing.flac','/app.mjs.gz',
    '/.ic-assets.json5','/build-manifest.json','/deployment.json']) {
    for (const method of ['GET','HEAD']) {
      const reply = await http(path,method);
      const asset = inventory[path==='/'?'/index.html':'/404.html'][0];
      assert.equal(reply.status,path==='/'?200:404,path);
      assert.equal(reply.headers['content-type'],'text/html; charset=utf-8',path);
      if (method==='GET') assert.equal(sha(reply.body),asset.sha256);
      else {
        assert.equal(reply.body.length,0);
        assert.equal(Number(reply.headers['content-length']),asset.bytes);
      }
      if (proof) {
        const witness = await proof(reply,method);
        assert.equal(witness.at(-1),path==='/'?'<$>':'<*>',path);
      }
      routes++;
    }
  }
  return {assets:Object.keys(inventory).length,gets,heads,routes};
}
