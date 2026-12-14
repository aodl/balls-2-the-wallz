/** Explicit native-wrapper equality, limits and reference forecast comparison. No network/signing. */
import{readFileSync}from'node:fs';import{resolve}from'node:path';import{execFileSync}from'node:child_process';import assert from'node:assert/strict';
import{decodeWorld,PLAYABILITY_IDENTITY,PLAYABILITY_CONFIG}from'../packages/kernels/b2z/world.mjs';import{BoardAnalysis}from'../packages/agents/b2z/analysis.mjs';import{evaluateActions}from'../packages/agents/b2z/forecast.mjs';import{quoteAction}from'../packages/agents/b2z/actions.mjs';import{encodeCanonical}from'@dtr/timeline-runtime/runtime/canonical';
const target=process.env.CARGO_TARGET_DIR??'native/target';
const binary=resolve(process.argv[2]??resolve(target,'debug/native-conformance-v4')),f=JSON.parse(readFileSync('tests/fixtures/rules-v6.json')),accounts=JSON.parse(readFileSync('config/agents/players.public.json')).players.map(p=>p.account_identifier);let comparisons=0;
// The wrapper must preserve the exact native authoritative fixture results.
for(const[name,c]of Object.entries(f.cases)){const request={initial_hex:c.state_hex,inputs_hex:c.inputs_hex,context_hex:c.seal_hex,observed_ns:c.observed_ns,max_work:100000};const r=JSON.parse(execFileSync(binary,['segment-json'],{input:JSON.stringify(request),encoding:'utf8',timeout:10000,maxBuffer:16*1024*1024}));assert.equal(r.status,'complete',name);for(const k of['state','events','scores']){const hash=(await import('node:crypto')).createHash('sha256').update(Buffer.from(r[k+'_hex'],'hex')).digest('hex');assert.equal(hash,c[k+'_sha256'],name+' '+k);}comparisons++;}
const newborn=JSON.parse(readFileSync('tests/fixtures/forecast-newborn-loss.json')),reproduction=JSON.parse(execFileSync(binary,['segment-json'],{input:JSON.stringify({initial_hex:newborn.initial_hex,inputs_hex:newborn.inputs_hex,context_hex:newborn.context_hex,observed_ns:newborn.observed_ns,max_work:100000}),encoding:'utf8',timeout:10000,maxBuffer:16*1024*1024}));assert.equal(reproduction.status,'complete');for(const k of['state','events','scores'])assert.equal((await import('node:crypto')).createHash('sha256').update(Buffer.from(reproduction[k+'_hex'],'hex')).digest('hex'),newborn.expected[k+'_sha256']);comparisons++;
f.cases['newborn-loss']={state_hex:newborn.initial_hex};
for(const name of['idle','mutual','revival','newborn-loss']){const w=decodeWorld(Buffer.from(f.cases[name].state_hex,'hex')),old=[...new Set(w.playability.players.map(p=>p.account))],map=new Map(old.map((a,i)=>[a,accounts[i]]));for(const x of[...w.cannons,...w.credits,...w.playability.players])x.account=map.get(x.account);const s={world:w,configuration:PLAYABILITY_CONFIG,reference:{...PLAYABILITY_IDENTITY,source_cursor:100n,head:1n,root:name},trust:'local-synthetic',events:{events:[],receipts:[]},gaps:[]},board=new BoardAnalysis(s),target=name==='newborn-loss'?w.cannons.find(c=>c.id===newborn.cannon):w.cannons[0],account=target.account,action={Fire:{cannon:target.id,angle:name==='newborn-loss'?newborn.angle:0,quantity:1}},choices=[{id:'wait',action:{Wait:{}},quote:{amount_e8s:0n}},{id:'fire',action,quote:quoteAction(s,account,action)}],options={choices,horizon:1,maxCandidates:2,maxMs:5000,maxWork:100000,delaySeconds:[0,0,0],includeStates:true};delete process.env.B2Z_AGENT_NATIVE;const js=await evaluateActions(board,account,options);process.env.B2Z_AGENT_NATIVE=binary;const native=await evaluateActions(board,account,options);assert.equal(js.status,'complete',name+' JS');assert.equal(native.status,'complete',name+' native');assert.deepEqual(encodeCanonical(native.forecasts),encodeCanonical(js.forecasts),name+' exact future outcomes');comparisons++;}
const c=f.cases.idle,short=JSON.parse(execFileSync(binary,['segment-json'],{input:JSON.stringify({initial_hex:c.state_hex,inputs_hex:c.inputs_hex,context_hex:c.seal_hex,observed_ns:c.observed_ns,max_work:1}),encoding:'utf8',timeout:5000}));assert.equal(short.status,'bounded_incomplete');assert.ok(short.used<=1);assert.equal(short.state_hex,undefined);
console.log('PASS:',comparisons,'exact fixture/forecast comparisons; native work bound returns no invented state');

const w=decodeWorld(Buffer.from(f.cases.idle.state_hex,'hex'));const b=new BoardAnalysis({world:w,configuration:PLAYABILITY_CONFIG,reference:{...PLAYABILITY_IDENTITY,source_cursor:0n,head:1n,root:'native-identity-negative'},trust:'local-synthetic',events:{events:[],receipts:[]},gaps:[]});const negativeOptions={choices:[{id:'wait',action:{Wait:{}},quote:{amount_e8s:0n}}],maxCandidates:1,horizon:1,maxMs:1000};await evaluateActions(b,accounts[0],negativeOptions);process.env.B2Z_AGENT_NATIVE_SHA256='00'.repeat(32);await assert.rejects(evaluateActions(b,accounts[0],negativeOptions),/NATIVE_FORECAST_IDENTITY/);delete process.env.B2Z_AGENT_NATIVE_SHA256;console.log('PASS: native artifact mismatch fails closed');

// The three Rules21 schedules share a first turn without orders. Two later
// branches may also share the same opponent input before our own admission.
{
  const {migrateCompetitiveReservoirs,migrateAuthorizationRows,migrateCompactReservoirs,
    RULES21_CONFIG,RULES21_IDENTITY} = await import('../packages/kernels/b2z/world.mjs');
  const prior = JSON.parse(readFileSync('tests/fixtures/b2z-delegation-v18.json')).execution;
  const world = migrateCompetitiveReservoirs(migrateAuthorizationRows(
    migrateCompactReservoirs(decodeWorld(Buffer.from(prior.state,'hex')))));
  const snapshot = {world,configuration:RULES21_CONFIG,reference:{...RULES21_IDENTITY,
    root:'native-prefix',head:1n,source_cursor:100n},
    operational:{run:{running:true,pace:{nominal_milli:10,admission_open:true}}}};
  const board = new BoardAnalysis(snapshot), account = world.cannons[0].account;
  const choices = [{Wait:{}},{BuildReservoir:{cell:4003}},{BuildDiverter:{cell:4008,direction:'E'}}]
    .map(action=>({id:Object.keys(action)[0],action,quote:quoteAction(snapshot,account,action)}));
  const options = {choices,horizon:3,maxMs:5000,includeStates:true,cacheResults:false};
  delete process.env.B2Z_AGENT_NATIVE;
  const reference = await evaluateActions(board,account,options);
  process.env.B2Z_AGENT_NATIVE = binary;
  const native = await evaluateActions(board,account,options);
  assert.equal(reference.status,'complete');
  assert.equal(native.status,'complete');
  assert.deepEqual(encodeCanonical(native.forecasts),encodeCanonical(reference.forecasts));
  assert.equal(native.measurements.total_work,reference.measurements.total_work);
  const costs = native.measurements.scenario_costs;
  assert.ok(costs.some(s=>s.reused_segments>0));
  assert.ok(costs.every(s=>s.reused_segments<=2 && (!s.reused_segments || s.reported_work>0)));
  assert.ok(reference.measurements.scenario_costs.every(s=>s.reused_segments===0));
  const limited = await evaluateActions(board,account,{...options,maxWork:native.measurements.total_work-1});
  assert.notEqual(limited.status,'complete');
  assert.ok(limited.measurements.total_work<native.measurements.total_work);
  console.log('PASS: shared native openings match JS and retain logical work limits');
}
