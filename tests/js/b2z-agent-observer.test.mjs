/** Authentic archived IC certificates at their recorded time; static transport, not live IC execution. */
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,mkdtempSync,rmSync} from 'node:fs';import {join} from 'node:path';import {tmpdir} from 'node:os';
import {certificateVerifier} from '@dtr/timeline-runtime/client/ic-certificate';import {verifyRetainedPredecessor,sha256Web} from '@dtr/timeline-runtime/client/verification';
import {encodeCanonical} from '@dtr/timeline-runtime/runtime/canonical';
import {VerifiedObserver,MAINNET,requireCertified} from '../../packages/agents/b2z/observer.mjs';
import {GameExecutor} from '../../packages/agents/b2z/executor.mjs';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';
const f=JSON.parse(readFileSync(new URL('../fixtures/b2z-agent-certified.json',import.meta.url))),[a,b]=f.observations;
function make(t,{store=null,policy={...MAINNET,...f.policy}}={}){if(!t._b2zClock){t.mock.timers.enable({apis:['Date'],now:Number(BigInt(b.certificate_ns)/1000000n)});t._b2zClock=true;}let current=a,badArtifact=false,missing=false,certificateBad=false,retired=0;const calls={observations:0,bundles:0,publications:0};
 const connection={verifyCertificate:certificateVerifier({network:'ic'}),client:{async observation(){calls.observations++;const cert=Buffer.from(current.certificate,'hex');if(certificateBad)cert[cert.length-1]^=1;return{publication:Buffer.from(current.publication,'hex'),certificate:cert};},async publication(n){calls.publications++;if(missing)throw Error('publication unavailable: snapshot resync required');assert.ok(f.publications[n]);return Buffer.from(f.publications[n],'hex');},async bundle(n){calls.bundles++;if(retired-->0)throw Error('publication unavailable: snapshot resync required');const parts=f.bundles[n].map(x=>Buffer.from(x,'hex'));if(badArtifact)parts[0][0]^=1;return parts;}}};
 const o=new VerifiedObserver({policy,connection,store,minRefreshMs:0,clock:()=>BigInt(b.certificate_ns)});o.sourceActor={async source_descriptor(){return{Ok:Buffer.from(f.source_descriptor_hex,'hex')};}};
 if(store)t.after(()=>rmSync(store,{recursive:true,force:true}));return{o,calls,advance(){current=b;},stale(){current=a;},set retired(v){retired=v;},set bad(v){badArtifact=v;},set missing(v){missing=v;},set invalidCertificate(v){certificateBad=v;}};
}
test('genuine IC root, canister, artifact hashes and v6 identities create a certified mirror',async t=>{const s=make(t);await s.o.refresh();assert.equal(s.o.current.trust,'certificate-verifier');assert.equal(s.o.current.reference.head,BigInt(a.head));requireCertified(s.o.current,{nowNs:BigInt(b.certificate_ns)});assert.equal(s.o.analysis().observe_game().entry.first_join_impossible,true);});
test('European production policy rejects the former backend archived certificate',async t=>{const s=make(t,{policy:MAINNET});await assert.rejects(s.o.refresh(),/does not include the canister/);assert.equal(s.o.current,null);});
test('four callers share one in-flight authenticated observation/decode',async t=>{const s=make(t);await Promise.all([s.o.refresh(),s.o.refresh(),s.o.refresh(),s.o.refresh()]);assert.equal(s.calls.observations,1);assert.equal(s.calls.bundles,1);});
test('new publications follow authenticated retained predecessor links',async t=>{const s=make(t);await s.o.refresh();s.advance();await s.o.refresh();assert.equal(s.o.current.reference.head,BigInt(b.head));assert.equal(s.o.metrics.resyncs,0);assert.equal(s.o.analysis().changes_since({head:a.head}).complete,true);});
test('authentic stale response is discarded without lowering floor and warning can recover',async t=>{const s=make(t);await s.o.refresh();s.advance();await s.o.refresh();const floor=s.o.current.reference.root;s.stale();assert.equal((await s.o.refresh()).status,'stale_discarded');assert.equal(s.o.current.reference.root,floor);s.advance();await s.o.refresh();assert.equal(s.o.delivery.deliveryDiagnostics.active,null);assert.equal(s.o.delivery.deliveryDiagnostics.history.length,1);});
test('retention loss records an explicit gap and resync, never invented event coverage',async t=>{const s=make(t);await s.o.refresh();s.advance();s.missing=true;assert.equal((await s.o.refresh()).status,'resynchronised');assert.equal(s.o.analysis().changes_since({head:a.head}).complete,false);assert.ok(s.o.current.gaps.length);});
test('corrupted state artifact cannot advance accepted head',async t=>{const s=make(t);await s.o.refresh();const floor=s.o.sequence.last.root_hash;s.advance();s.bad=true;await assert.rejects(s.o.refresh(),/integrity/);assert.equal(s.o.sequence.last.root_hash,floor);assert.equal(s.o.current.reference.root,floor);s.bad=false;await s.o.refresh();assert.equal(s.o.current.reference.head,BigInt(b.head));});
test('bad certificates remain failures and cannot be cleared as stale transport',async t=>{const s=make(t);await s.o.refresh();const floor=s.o.current.reference.root;s.advance();s.invalidCertificate=true;await assert.rejects(s.o.refresh());assert.equal(s.o.current.reference.root,floor);assert.equal(s.o.metrics.stale_responses,0);});
test('freshness is not replaced with offline trust',async t=>{const s=make(t);s.o.clock=()=>BigInt(b.certificate_ns)+301000000000n;await assert.rejects(s.o.refresh(),/freshness/);assert.equal(s.o.current,null);});
test('durable certificate floor survives restart but cached data alone is not a fresh decision',async t=>{const dir=mkdtempSync(join(tmpdir(),'b2z-mirror-')),s=make(t,{store:dir});await s.o.refresh();const restart=make(t,{store:null});restart.o.store=dir;await restart.o.restoreFloor();assert.equal(restart.o.current,null);restart.advance();await restart.o.refresh();assert.ok(restart.o.current.reference.head>=BigInt(a.head));});
test('an aged archived certificate restores only the floor, never freshness for spending',async t=>{const dir=mkdtempSync(join(tmpdir(),'b2z-mirror-aged-')),s=make(t,{store:dir});await s.o.refresh();t.mock.timers.tick(24*60*60*1000);const restart=make(t);restart.o.store=dir;await restart.o.restoreFloor();assert.equal(restart.o.current,null);assert.equal(restart.o.sequence.last.root_hash,s.o.sequence.last.root_hash);await assert.rejects(restart.o.refresh(),/Certificate is signed more than/);});


test('combat event evidence reuses the same genuine certificate/chain/artifact proof as receipts',async t=>{
 const s=make(t);await s.o.refresh();s.advance();await s.o.refresh();const snap=s.o.current,proof=await s.o.eventProof(snap.reference.root);let ticket=await s.o.verify({publication:Buffer.from(proof.tip.publication_hex,'hex'),certificate:Buffer.from(proof.tip.certificate_hex,'hex')});for(const raw of proof.chain.slice(0,-1).reverse())ticket=await verifyRetainedPredecessor(Buffer.from(raw,'hex'),ticket);
 assert.equal(ticket.root_hash,snap.reference.root);assert.equal(await sha256Web(Buffer.from(proof.events_hex,'hex')),ticket.publication.artifacts.find(a=>a.kind==='events').sha256);assert.deepEqual(Buffer.from(proof.events_hex,'hex'),Buffer.from(encodeCanonical(snap.events)));
 await assert.rejects(s.o.eventProof(snap.reference.root,new Uint8Array([1])),/EVENT_PROOF_ARTIFACT/);await assert.rejects(s.o.eventProof('00'.repeat(32)),/EVENT_PROOF_UNAVAILABLE/);
});


test('retired artifact transport retries a fresh certified snapshot without lowering the accepted floor',async t=>{
 const s=make(t);await s.o.refresh();const floor=s.o.current.reference.root;s.advance();s.retired=1;const r=await s.o.refresh();assert.equal(r.status,'resynchronised');assert.equal(s.o.current.reference.head,BigInt(b.head));assert.notEqual(s.o.current.reference.root,floor);assert.equal(s.o.metrics.moving_snapshot_retries,1);assert.equal(s.o.metrics.resyncs,1);assert.equal(s.o.delivery.deliveryDiagnostics.active,null);assert.ok(s.o.delivery.deliveryDiagnostics.history.some(e=>e.kind==='retained-publication-unavailable'&&e.recovered_at_ms!==null));
});
test('persistent retired artifacts exhaust bounded retries without advancing the accepted floor',async t=>{
 const s=make(t);await s.o.refresh();const floor=s.o.current.reference.root;s.advance();s.retired=10;await assert.rejects(s.o.refresh(),/publication unavailable/);assert.equal(s.o.current.reference.root,floor);assert.equal(s.o.sequence.last.root_hash,floor);assert.equal(s.o.metrics.moving_snapshot_retries,3);s.retired=0;await s.o.refresh();assert.equal(s.o.current.reference.head,BigInt(b.head));
});
test('a bad certificate encountered after retired transport is still a verification failure',async t=>{
 const s=make(t);await s.o.refresh();const floor=s.o.current.reference.root;s.advance();let once=true;const bundle=s.o.connection.client.bundle;s.o.connection.client.bundle=async n=>{if(once){once=false;s.invalidCertificate=true;throw Error('publication unavailable: snapshot resync required');}return bundle(n);};await assert.rejects(s.o.refresh());assert.equal(s.o.current.reference.root,floor);assert.equal(s.o.metrics.moving_snapshot_retries,1);
});


test('slow-tier passive polling coalesces queries while urgent refresh remains immediate',async t=>{
 const s=make(t);await s.o.refresh();s.o.connection.readStatus=async()=>({run:{pace:{nominal_milli:50}}});await s.o.operational();assert.equal(s.o.passiveCadence(),15000);const initial=s.calls.observations;
 for(let i=0;i<12;i++){t.mock.timers.tick(5000);await s.o.refresh({idle:true});}
 assert.equal(s.calls.observations-initial,4);t.mock.timers.tick(1000);const before=s.calls.observations;assert.equal((await s.o.refresh({idle:true})).status,'cached');await s.o.refresh();assert.equal(s.calls.observations,before+1);assert.equal(s.o.current.reference.root,s.o.sequence.last.root_hash);
});
test('passive cadence follows funding pace without fabricating a fresh certificate or changing the floor',async t=>{
 const s=make(t);await s.o.refresh();let pace=200;s.o.connection.readStatus=async()=>({run:{pace:{nominal_milli:pace}}});await s.o.operational();assert.equal(s.o.passiveCadence(),5000);const original=s.o.current.observed_ns;pace=100;t.mock.timers.tick(15000);await s.o.operational();assert.equal(s.o.passiveCadence(),10000);pace=0;t.mock.timers.tick(15000);await s.o.operational();assert.equal(s.o.passiveCadence(),15000);await s.o.refresh({idle:true});assert.equal(s.o.current.observed_ns,original);assert.equal(s.o.current.reference.root,s.o.sequence.last.root_hash);
});


test('paused monitoring can read a sixty-second certificate while payment freshness stays thirty seconds',async t=>{
 const s=make(t);await s.o.refresh();const snap=s.o.current,context={clock:()=>snap.observed_ns+60000000000n,campaign:{network:snap.reference.network,backend:snap.reference.canister,ledger:snap.source.ledger,recipient:snap.source.recipient,identity:snap.reference}};
 GameExecutor.prototype.checkSnapshot.call(context,snap,{freshMs:300000});assert.throws(()=>GameExecutor.prototype.checkSnapshot.call(context,snap),/STALE_SNAPSHOT/);
});

test('a browser-ready plan cannot cross the thirty-second certificate boundary before dispatch',async t=>{
 const {o,advance}=make(t);
 await o.refresh();
 const original=o.current;
 let now=original.observed_ns+29999000000n, submissions=0;
 const campaign={id:'boundary',bootstrap_player:'first',network:original.reference.network,
   backend:original.reference.canister,ledger:original.source.ledger,recipient:original.source.recipient,
   index:original.source.index,identity:original.reference};
 const plan={player:'first',action:{New:{}},policy_hash:'bound',expires_ns:now+30000000000n,
   identity:original.reference};
 const broker=Object.assign(Object.create(GameExecutor.prototype),{
   observer:o,campaign,sustained:true,hash:'bound',clock:()=>now,
   isApproved:()=>true,stopped:()=>false,bootstrapConfirmed:()=>false,rows:()=>[],
   row:()=>({status:'prepared',immutable:plan}),ledger:{submit:()=>{submissions++;}},
 });
 broker.checkSnapshot(original);
 now+=2000000n;
 await assert.rejects(broker.submit_action('plan',campaign.id),/STALE_SNAPSHOT/);
 assert.equal(submissions,0);
 assert.equal(o.current.reference.root,original.reference.root);
 assert.equal(o.current.observed_ns,original.observed_ns);
 advance();
 await o.refresh();
 assert.notEqual(o.current.reference.root,original.reference.root);
 broker.checkSnapshot(o.current);
 assert.equal(submissions,0);
});

test('polls request only the certificate and publication until advancement, then recover atomically on retirement',async t=>{
 const s=make(t),client=s.o.connection.client,requests=[];
 const observation=client.observation.bind(client);
 client.observation=async options=>{
  requests.push(options.lean);
  return observation(options);
 };
 await s.o.refresh();
 await s.o.refresh();
 assert.deepEqual(requests,[false,true]);
 assert.equal(s.calls.bundles,1);
 s.advance();
 s.retired=1;
 assert.equal((await s.o.refresh()).status,'resynchronised');
 assert.deepEqual(requests,[false,true,true,false]);
 assert.equal(s.o.current.reference.head,BigInt(b.head));
});

test('an older certificate for the same root cannot lower or renew the agent freshness floor',async t=>{
 const s=make(t),o=s.o;
 // Verify the archived response normally, then control only its issuance time.
 const verify=o.connection.verifyCertificate;
 let lag=0n;
 o.connection.verifyCertificate=async(...args)=>{
  const claim=await verify(...args);
  return {...claim,certificate_time_ns:claim.certificate_time_ns-lag};
 };
 await o.refresh();
 const first=o.current, ticket=o.sequence.last;
 lag=16_000_000_000n;
 const reply=await o.refresh();
 assert.equal(reply.status,'stale_discarded');
 assert.equal(reply.snapshot,first);
 assert.equal(o.sequence.last,ticket);
 assert.equal(o.history.at(-1),first);
 assert.equal(o.metrics.stale_responses,1);
 requireCertified(o.current,{freshMs:30000,nowNs:first.observed_ns+18_000_000_000n});
 assert.throws(()=>requireCertified(o.current,{freshMs:30000,nowNs:first.observed_ns+31_000_000_000n}),/STALE_SNAPSHOT/);
 s.invalidCertificate=true;
 await assert.rejects(o.refresh());
 assert.equal(o.current,first);
 assert.equal(o.metrics.stale_responses,1);
 s.invalidCertificate=false;
 lag=0n;
 assert.equal((await o.refresh()).status,'unchanged');
 assert.equal(o.current.observed_ns,first.observed_ns);
 s.advance();
 await o.refresh();
 assert.equal(o.current.reference.head,BigInt(b.head));
});

test('preparation can obtain an independent bundle while normal polls stay lean',async t=>{
 const s=make(t),o=s.o,requests=[];
 const read=o.connection.client.observation;
 o.connection.client.observation=async options=>{
  requests.push(options.lean);
  return read(options);
 };
 await o.refresh();
 const issued=o.current.observed_ns;
 o.clock=()=>issued+10_000_000_000n;
 await o.refresh({preparing:true});
 o.clock=()=>issued+11_000_000_000n;
 await o.refresh({preparing:true});
 await o.refresh();
 assert.deepEqual(requests,[false,true,true,false,true]);
 assert.equal(s.calls.bundles,1);
 const floor=o.current;
 assert.throws(()=>requireCertified(floor,{freshMs:30000,nowNs:floor.observed_ns+31_000_000_000n}),/STALE_SNAPSHOT/);
 s.invalidCertificate=true;
 await assert.rejects(o.refresh({preparing:true}));
 assert.equal(o.current,floor);
 assert.deepEqual(requests,[false,true,true,false,true,true]);
});

test('the preflight bundle can improve a signed time but cannot regress it or rescue invalid signatures',async t=>{
 const s=make(t),o=s.o,requests=[];
 const read=o.connection.client.observation,verify=o.connection.verifyCertificate;
 let lean=false,lag=32n,broken=false;
 o.connection.client.observation=async options=>{
  lean=options.lean;
  requests.push(lean);
  s.invalidCertificate=broken&&!lean;
  return read(options);
 };
 o.connection.verifyCertificate=async(...args)=>{
  const claim=await verify(...args);
  return {...claim,certificate_time_ns:claim.certificate_time_ns-(lean?32n:lag)*1_000_000_000n};
 };
 await o.refresh();
 const nowNs=o.current.observed_ns+32_000_000_000n;
 o.clock=()=>nowNs;
 const check=()=>requireCertified(o.current,{freshMs:30000,nowNs});
 assert.throws(check,/STALE_SNAPSHOT/);
 lag=50n;
 assert.equal((await o.refresh({preparing:true})).status,'stale_discarded');
 assert.throws(check,/STALE_SNAPSHOT/);
 broken=true;
 await assert.rejects(o.refresh({preparing:true}));
 assert.throws(check,/STALE_SNAPSHOT/);
 broken=false;
 lag=11n;
 await o.refresh({preparing:true});
 assert.equal(check().observed_ns,nowNs-11_000_000_000n);
 assert.deepEqual(requests,[false,true,false,true,false,true,false]);
});

test('advancement in the preflight bundle changes the decision root',async t=>{
 const s=make(t),o=s.o;
 await o.refresh();
 const selected=o.current;
 o.clock=()=>selected.observed_ns+12_000_000_000n;
 const read=o.connection.client.observation;
 o.connection.client.observation=async options=>{
  if(!options.lean)s.advance();
  return read(options);
 };
 const result=await o.refresh({preparing:true});
 assert.equal(result.status,'advanced');
 assert.equal(o.current.reference.head,BigInt(b.head));
 assert.notEqual(o.current.reference.root,selected.reference.root);
 assert.equal(s.calls.observations,3);
});

test('restart refuses the entire receipt list if a referenced proof is missing',async t=>{
 const {writeFileSync}=await import('node:fs');
 const dir=mkdtempSync(join(tmpdir(),'b2z-proof-')),s=make(t,{store:dir});
 await s.o.refresh();
 const missing={reference:{root:'0'.repeat(64)},receipt:{position:1}};
 writeFileSync(join(dir,'receipts.jsonl'),JSON.stringify(missing)+'\n');
 const restart=make(t).o;
 restart.store=dir;
 await assert.rejects(restart.restoreFloor(),{code:'ENOENT'});
 assert.deepEqual(restart.receipts,[]);
 assert.equal(restart.current,null);
});

import {TransportError,HttpFetchErrorCode} from '@icp-sdk/core/agent';
const deadline=()=>TransportError.fromCode(new HttpFetchErrorCode(new DOMException('deadline','TimeoutError')));
test('one typed query timeout can recover before validation, without carrying authority across a failed read',async t=>{
 const {o,advance,calls}=make(t),timeouts=[];
 o.onQueryTimeout=e=>timeouts.push(e);
 await o.refresh();
 const prior=o.current;
 advance();
 const client=o.connection.client, bundle=client.bundle;
 let attempts=0;
 client.bundle=async(...args)=>{
  if(++attempts===1)throw deadline();
  if(attempts===2)assert.equal(o.current,prior);
  return bundle(...args);
 };
 await o.refresh();
 assert.ok(o.current.reference.head>prior.reference.head);
 assert.equal(attempts,calls.bundles);
 assert.deepEqual(timeouts.map(e=>[e.operation,e.attempt]),[['bundle',1]]);
 const verified=o.current;
 let queries=0;
 client.observation=async()=>{queries++;throw deadline();};
 await assert.rejects(o.refresh(),TransportError);
 assert.equal(queries,2);
 assert.equal(o.current,verified);
 client.observation=async()=>{queries++;throw Error('TimeoutError');};
 await assert.rejects(o.refresh(),/TimeoutError/);
 assert.equal(queries,3);
});

import {gunzipSync} from 'node:zlib';
import {existsSync} from 'node:fs';
import {recordedCertificateVerifier} from '../../packages/protocol/recorded-certificate.mjs';

test('retain authenticated UTC checkpoint events before an epoch fence stops the player',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'b2z-epoch-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const fixture=JSON.parse(readFileSync(new URL('../fixtures/b2z-agent-utc.json',import.meta.url)));
 const bytes=key=>Buffer.from(fixture[key],'base64'),recordedNs=BigInt(fixture.certificate_ns);
 const o=new VerifiedObserver({policy:MAINNET,store:dir,clock:()=>recordedNs,connection:{
  verifyCertificate:recordedCertificateVerifier({...MAINNET,recordedNs}),
  client:{
   observation:async()=>({publication:bytes('publication'),certificate:bytes('certificate'),operationalBurn:bytes('operationalBurn')}),
   bundle:async n=>{
    assert.equal(n,29366);
    return [gunzipSync(bytes('state_gzip')),bytes('events'),bytes('scores')];
   }
  }
 }});
 o.sourceActor={source_descriptor:async()=>({Ok:bytes('source')})};
 await o.refresh();
 assert.deepEqual(o.current.events.events.map(e=>e.kind),['lifecycle_context','economy_snapshot']);
 assert.equal(o.receipts.length,0);
 assert(!existsSync(join(dir,'receipts.jsonl')));
 const root=o.current.reference.root;
 const {authenticated_at_ns,...proof}=JSON.parse(readFileSync(join(dir,'proofs',root+'.json')));
 assert.equal(authenticated_at_ns.$integer,fixture.certificate_ns);
 assert.deepEqual(proof,await o.eventProof(root));
 assert.equal(proof.events_hex,bytes('events').toString('hex'));
});

test('submission status reads cannot fall back to cached admission or renew a certificate',async t=>{
 const {o}=make(t);
 await o.refresh();
 const certificate=o.current.observed_ns;
 let calls=0;
 o.connection.readStatus=async()=>{
  calls++;
  if(calls===2)throw Error('unavailable');
  return {run:{pace:{admission_open:calls===1}}};
 };
 await o.operational();
 const initial=o.current.operational_observed_at_ms;
 t.mock.timers.tick(14687);
 await assert.rejects(o.operational({fresh:true}),/unavailable/);
 assert.equal(o.current.operational_observed_at_ms,initial);
 await o.operational({fresh:true});
 assert.equal(calls,3);
 assert.equal(o.current.operational.run.pace.admission_open,false);
 assert.equal(o.current.operational_observed_at_ms,initial+14687);
 assert.equal(o.current.observed_ns,certificate);
});
