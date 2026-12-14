import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decodeWorld,encodeWorld,migrateCompetitiveReservoirs,migrateAuthorizationRows,migrateCompactReservoirs,
  RULES21_CONFIG,RULES21_IDENTITY} from '../../packages/kernels/b2z/world.mjs';
import {quoteAction,interactionIssue,typedAction,actionOptions} from '../../packages/agents/b2z/actions.mjs';
import {evaluateActions,evaluateCompetitiveTurn} from '../../packages/agents/b2z/forecast.mjs';
import {gameTransfer,matchesGameMemo} from '../../packages/agents/b2z/ledger-dfx.mjs';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';

const prior=decodeWorld(Buffer.from(JSON.parse(readFileSync(new URL('../fixtures/b2z-delegation-v18.json',import.meta.url))).execution.state,'hex'));
const world=migrateCompetitiveReservoirs(migrateAuthorizationRows(migrateCompactReservoirs(prior)));
const account=world.cannons[0].account;
const snapshot={world,configuration:RULES21_CONFIG,reference:{...RULES21_IDENTITY,source_cursor:100n},
  operational:{run:{running:true,pace:{nominal_milli:10,admission_open:true}}}};
const policy={ledger:'mock',canister_id:'2vxsx-fae',recipient:accountIdentifier('2vxsx-fae')};
const planFor=q=>({...q,destination:policy.recipient,ledger:policy.ledger,fee_e8s:10000n,created_at_time_ns:1n});
const build={BuildDiverter:{cell:4008,direction:'E'}};
const reservoir={BuildReservoir:{cell:4003}};

test('structure plans use canonical text bound to typed action, recipient and Index memo',()=>{
  const occupied={...snapshot,world:{...world,deflectors:[{owner:1,id:1,cell:4008,orientation:'NE'}]}};
  for(const [s,action,memo] of [
    [snapshot,reservoir,'RESERVOIR 4003'],[snapshot,build,'DEFLECT 4008 E'],
    [occupied,{ReorientDiverter:{id:1,direction:'S'}},'DROT 1 S'],
    [occupied,{MoveDiverter:{id:1,cell:5008}},'DMOVE 1 5008']]){
    const q=quoteAction(s,account,action),plan=planFor(q);
    assert.equal(q.text_memo,memo);
    assert.equal(q.memo_hex,Buffer.from(memo).toString('hex'));
    const call=gameTransfer(plan,policy);
    assert.equal(call.method,'icrc1_transfer');
    assert.match(call.arg,/owner = principal "2vxsx-fae"/);
    assert.ok(matchesGameMemo({memo:0n,icrc1_memo:[Buffer.from(memo)]},plan));
    assert.ok(!matchesGameMemo({memo:0n,icrc1_memo:[]},plan));
    assert.throws(()=>gameTransfer({...plan,action:{BuildReservoir:{cell:1}}},policy),/MEMO_BINDING/);
    assert.throws(()=>gameTransfer({...plan,memo_format:undefined},policy),/TRANSFER_BINDING/);
    assert.equal(interactionIssue(s.world,[],action),'UNKNOWN_PLAYER_INTERACTION_STOP');
  }
  const numeric=planFor(quoteAction(snapshot,account,{Fire:{cannon:1,angle:0,quantity:1}}));
  assert.equal(gameTransfer(numeric,policy).method,'transfer');
  assert.throws(()=>gameTransfer({...numeric,memo_hex:'0000000000000000'},policy),/NUMERIC_MEMO_BINDING/);
  assert.throws(()=>typedAction({BuildDiverter:{cell:4008,direction:'NE'}}),/DIRECTION/);
  assert.throws(()=>typedAction({MoveDiverter:{id:1}}),/CELL_BOUNDS/);
  assert.throws(()=>quoteAction(occupied,account,{ReorientDiverter:{id:1,direction:'E'}}),/SAME_ORIENTATION/);
  assert.throws(()=>quoteAction(occupied,policy.recipient,{ReorientDiverter:{id:1,direction:'S'}}),/NOT_OWNER/);
});
test('Rules21 exact forecast processes text and numeric transfers with independent receipts',async()=>{
  const choices=[{Wait:{}},reservoir,build,{Fire:{cannon:1,quantity:1,angle:0}}].map(action=>({
    action,id:Object.keys(action)[0],quote:quoteAction(snapshot,account,action)}));
  const result=await evaluateActions({snapshot,provenance:()=>snapshot.reference},account,
    {choices,horizon:1,maxMs:5000,delaySeconds:[0,0,0],includeStates:true});
  assert.equal(result.status,'complete',JSON.stringify(result.forecasts.map(r=>[r.candidate,r.status,r.error])));
  assert.equal(result.forecasts.length,12);
  for(const row of result.forecasts){
    const q=choices.find(c=>c.id===row.candidate).quote;
    const receipt=row.receipt_outcomes[0];
    if(row.candidate==='Wait'){assert.equal(receipt,undefined);continue;}
    assert.equal(receipt.reason,'ACCEPTED');
    assert.equal(receipt.amount,q.amount_e8s);
    assert.equal(receipt.transfer.memo,q.memo_format?q.memo_hex:null);
    assert.equal(receipt.transfer.legacy_memo,q.memo_format?0n:BigInt('0x'+q.memo_hex));
    if(row.candidate==='BuildReservoir')assert.equal(row.reservoirs_after.holdings,1);
    if(row.candidate==='BuildDiverter')assert.equal(decodeWorld(Buffer.from(row.next_state_hex,'hex')).deflectors[0].orientation,'NE');
  }
});

import {BoardAnalysis} from '../../packages/agents/b2z/analysis.mjs';
test('Rules21 analysis samples legal non-adjacent sites, current prices and all eight actions',()=>{
  const occupied={...snapshot,world:{...world,deflectors:[{owner:1,id:1,cell:4008,orientation:'NE'}]}};
  const board=new BoardAnalysis(occupied);
  const summary=board.playerSummary(account);
  assert.equal(summary.diverters[0].id,1);
  assert.equal(summary.reservoirs.holdings,0);
  const {candidates}=actionOptions(board,account,{budgetE8s:10000000n,max:8});
  assert.deepEqual(candidates.map(c=>Object.keys(c.action)[0]).sort(),
    ['BuildDiverter','BuildReservoir','Fire','Move','MoveDiverter','New','ReorientDiverter','Wait']);
  assert.equal(candidates.find(c=>c.action.New).quote.amount_e8s,summary.next_cannon_e8s);
  assert.equal(candidates.find(c=>c.action.Fire).quote.amount_e8s,summary.islands[0].next_ball_e8s);
  assert.equal(candidates.find(c=>c.action.BuildReservoir).full_cost_e8s,20000n);
});

import {presentationTarget} from '../../packages/agents/b2z/presentation.mjs';
import {MAX_COMPACT_RANGES,placeReservoir} from '../../packages/protocol/reservoir.mjs';

test('browser targets require a current owned structure and select the actual Reservoir component',()=>{
  const receipt={status:'applied',reason:'ACCEPTED',account};
  const board=structuredClone(world);
  const current={...snapshot,world:board};
  const target=fields=>presentationTarget(current,account,{...receipt,...fields});
  const cannon={kind:'purchase_completed',cannon:1};
  assert.deepEqual(target(cannon),{kind:'cannons',entry:1,cell:board.cannons[0].cell});
  assert.equal(target({...cannon,account:'other'}),null);
  assert.equal(target({...cannon,kind:'cannon_moved',after:99}),null);
  const structure={id:1,owner:1,cell:4008,orientation:'SE'};
  board.deflectors=[structure];
  const turn={kind:'deflector_reoriented',structure};
  assert.deepEqual(target(turn),{kind:'diverters',entry:1,cell:4008,orientation:'SE'});
  assert.equal(target({...turn,structure:{...structure,orientation:'NE'}}),null);
  const built={kind:'reservoir_built',cell:4003};
  assert.equal(target(built),null);
  const updated=structuredClone(board);
  placeReservoir(updated,4002);
  placeReservoir(updated,4003);
  assert.deepEqual(presentationTarget({...snapshot,world:updated},account,{...receipt,...built}),
    {kind:'reservoirs',entry:4002,cell:4003,owned:2,total:2});
});

test('supervised comparison preserves public bounds and requires competitive rules',async()=>{
  const board=new BoardAnalysis(snapshot);
  await assert.rejects(evaluateActions(board,account,{maxMs:5001}),/BOUNDS/);
  await assert.rejects(evaluateCompetitiveTurn({world:prior},account,[],10000n),/COMPETITIVE_RULES_REQUIRED/);
  const wait={id:'wait',action:{Wait:{}},quote:{amount_e8s:0n}};
  await assert.rejects(evaluateCompetitiveTurn(board,account,Array(10).fill(wait),10000n),/WAIT_REQUIRED/);
  const closed=new BoardAnalysis({...snapshot,operational:{run:{running:false}}});
  const result=await evaluateCompetitiveTurn(closed,account,[wait],10000n);
  assert.equal(result.status,'paused');
  assert.equal(result.bounds.hard_wall_ms,15300);
  assert.equal(result.bounds.horizon,8);
});

import {presentationBoundary,presentationWindow,matchedReceiptFrame,unsignedWitnessInterruption} from '../../packages/agents/b2z/presentation.mjs';

test('delayed playback can reach a receipt after another verified publication without losing its identity',()=>{
  const ref={network:'pocketic-local',canister:'host',source_id:'ledger',epoch:'epoch',
    rules_hash:'rules',config_hash:'config',schema_hash:'schema',head:12n,root:'receipt',logical_time:17523n,source_cursor:17n};
  const receipt={account,kind:'purchase_completed',status:'applied',reason:'ACCEPTED',cannon:1,position:16n};
  const original={...snapshot,reference:ref,events:{receipts:[receipt]}};
  const report={reference:ref,receipt};
  const newer={...original,reference:{...ref,head:13n,root:'later',logical_time:17524n}};
  const match=(...history)=>presentationBoundary(history,report,account);
  assert.equal(match(original).reference.root,'receipt');
  assert.equal(match(original,newer).reference.root,'later');
  assert.equal(match(original,newer).target.entry,1);
  assert.equal(match(newer),null);
  assert.equal(match({...original,events:{receipts:[{...receipt,position:15n}]}},newer),null);
  for(const patch of [{head:14n},{epoch:'other'},{source_id:'other'},{config_hash:'other'},
    {logical_time:17522n},{source_cursor:16n},{network:'ic'}])
    assert.equal(match(original,{...newer,reference:{...newer.reference,...patch}}),null);
  assert.equal(match(original,{...newer,gaps:[{from:12n}]}),null);
  assert.equal(match(original,{...newer,world:{...world,cannons:[]}}),null);
  assert.equal(presentationBoundary([original,newer],report,'alien'),null);
});

test('per-head results include new and absent accounts without revealing policy or wallet state',()=>{
  const players=[{alias:'joined',account_identifier:account,strategy:'private',unspent:1n},
                 {alias:'absent',account_identifier:'ff'.repeat(32)}];
  const view=new BoardAnalysis({...snapshot,events:{receipts:[
    {kind:'reservoir_built',status:'applied',account},
    {kind:'reservoir_built',status:'rejected',account},
    {kind:'reservoir_built',status:'applied',account:'unrelated'},
  ]}});
  const report=view.competitionObservation(players);
  assert.equal(report.built,2);
  assert.equal(report.reservoir_tiles,world.reservoir_ranges.reduce((n,[a,b])=>n+b-a,0));
  const [joined,absent]=report.players;
  const mine=view.playerSummary(account);
  assert.equal(joined.built,1);
  assert.equal(joined.territory,mine.cells);
  assert.equal(joined.holdings,mine.reservoirs.holdings);
  assert.equal(joined.rank,mine.reservoirs.rank);
  assert.deepEqual(joined.cannons,mine.cannon_ids);
  assert.equal(joined.balls,mine.balls);
  assert.deepEqual(absent,{alias:'absent',holdings:0,rank:null,built:0,
    territory:0,cannons:[],balls:0,dormant_cannons:0,diverters:0});
  assert.ok(!('strategy' in joined || 'unspent' in joined || 'account' in joined));
});

test('receipt playback after a head advance reads pace before applying its bounded deadline',async()=>{
  const observer={current:{operational:null},operational:async()=>snapshot.operational};
  assert.deepEqual(await presentationWindow(observer),{nominal_milli:10,waitMs:400000});
  for(const [pace,wait] of [[1,480000],[200,180000],[0,180000],[null,180000]]){
    observer.operational=async()=>pace===null?null:{run:{pace:{nominal_milli:pace}}};
    assert.equal((await presentationWindow(observer)).waitMs,wait);
  }
  observer.operational=async()=>{throw Error('status unavailable');};
  await assert.rejects(presentationWindow(observer),/status unavailable/);
});

test('an unsigned frame overtaken by the next verified head can only expire',()=>{
  const identity={head:33n,root:'old',network:'pocketic-local',canister:'ic',epoch:'rules21',source_id:'index',config_hash:'configuration'};
  const plan={id:'unsigned',account,identity};
  const current={...identity,head:34n,root:'new'};
  const sample={...current,head:'34',account};
  const frame={plan_id:plan.id,at_ms:2749,sample};
  const changed=(status,head=current)=>unsignedWitnessInterruption(plan,status,head,1000,16000)==='proposal_overtaken';
  assert.equal(changed(frame),true);
  for(const patch of [{plan_id:'other'},{at_ms:999},{at_ms:16001},{sample:null},
    ...['account','root','network','canister','source_id','config_hash','head','epoch']
      .map(k=>({sample:{...sample,[k]:'other'}}))]){
    assert.equal(changed({...frame,...patch}),false);
  }
  assert.equal(changed(frame,identity),false);
  for(const patch of [{head:33n},{head:32n},{root:'old'},{epoch:'next'}]){
    const head={...current,...patch};
    assert.equal(changed({...frame,sample:{...head,head:String(head.head),account}},head),false);
  }
});

import {contextSites} from '../../apps/b2z-observer/context-sites.mjs';
import {wrapSite} from '../../packages/protocol/structure-sites.mjs';

test('a full Cannon neighbourhood does not hide affordable Reservoir sites on the active island',()=>{
  const expanded=structuredClone(world);
  const sites=contextSites(world,RULES21_CONFIG);
  const c=world.cannons[0];
  const filled=new Set();
  for(let dx=-8;dx<=8;dx++)for(let dy=-8;dy<=8;dy++)
    filled.add(wrapSite(c.cell%world.width+dx,Math.floor(c.cell/world.width)+dy,world.width,world.height));
  // Fill the entire first search window as well. The next turn must rotate.
  for(let cell=0;cell<288;cell++)filled.add(cell);
  for(const cell of filled)if(!sites.reason(account,cell,{reservoir:true}))placeReservoir(expanded,cell);
  const board=new BoardAnalysis({...snapshot,world:expanded});
  const approved=world.cannons.map(c=>c.account);
  const options=(headingOffset,budgetE8s=20000n,approved_accounts=approved)=>
    actionOptions(board,account,{budgetE8s,feeE8s:10000n,headingOffset,
      limits:{allowed_actions:['BuildReservoir'],approved_accounts}});
  const types=o=>o.candidates.map(c=>Object.keys(c.action)[0]);
  assert.deepEqual(types(options(0)),['Wait']);
  const next=options(1);
  assert.deepEqual(types(next),['Wait','BuildReservoir']);
  const site=next.candidates[1];
  assert.equal(site.action.BuildReservoir.cell,288);
  assert.equal(site.full_cost_e8s,20000n);
  assert.equal(site.quote.text_memo,'RESERVOIR 288');
  assert.deepEqual(types(options(1,19999n)),['Wait']);
  const withheld=options(7,20000n,[account]);
  assert.deepEqual(types(withheld),['Wait']);
  assert(withheld.unavailable.some(x=>x.action.BuildReservoir&&x.reason==='UNKNOWN_PLAYER_INTERACTION_STOP'));
});

test('losing freshness during unsigned capture withholds the plan on the same verified head',()=>{
  const identity={head:47n,root:'original',network:'pocketic-local',canister:'ic',epoch:'rules21',source_id:'index',config_hash:'configuration'};
  const plan={id:'unsigned',account,identity};
  const diagnostic={visible:true,connected:true,ready:true,kind:'stale',can_prepare:false,
    head:'47',root:'original',sequence_root:'original',freshness_root:'original',at_ms:3546};
  const frame={plan_id:plan.id,sample:null,diagnostic,at_ms:3546};
  const classify=(status,current=identity)=>unsignedWitnessInterruption(plan,status,current,1000,16000);
  assert.equal(classify(frame),'browser_authority_unavailable');
  for(const patch of [{plan_id:'other'},{at_ms:999},{at_ms:16001},{sample:{}},{diagnostic:null},
    ...[{visible:false},{connected:false},{ready:false},{kind:'slow'},{can_prepare:true},
        {at_ms:1},{head:'46'},{root:'other'},{sequence_root:'other'},{freshness_root:'other'}]
      .map(fields=>({diagnostic:{...diagnostic,...fields}}))]){
    assert.equal(classify({...frame,...patch}),null);
  }
  for(const patch of [{root:'other'},{head:48n},{epoch:'next'}]){
    assert.equal(classify(frame,{...identity,...patch}),null);
  }
});

test('writing the receipt proof across a publication preserves the exact requested frame',()=>{
  const plan={id:'paid',account};
  const target={kind:'cannons',entry:10,cell:250002};
  const reference={head:37n,root:'captured',network:'pocketic-local',canister:'ic',
    epoch:'rules21',source_id:'ledger',config_hash:'configuration'};
  const proof={...reference,head:'37',target,plan_id:plan.id,account};
  const requested=new Map([[reference.root,{reference,target}]]);
  const matches=frame=>matchedReceiptFrame(frame,plan,requested);
  assert(matches(proof));
  requested.set('later',{reference:{...reference,root:'later',head:38n},target});
  assert(matches(proof));
  for(const patch of [{plan_id:'other'},{account:'other'},{root:'later'},{head:'38'},
      {epoch:'other'},{canister:'other'},{target:{...target,cell:99}}])
    assert(!matches({...proof,...patch}));
  requested.delete(reference.root);
  assert(!matches(proof));
});

test('the existing Diverter slot can guard a nearby exposed Reservoir without changing Cannon placement',()=>{
  const options=(state,budgetE8s=10000000n)=>actionOptions(new BoardAnalysis({...snapshot,world:state}),account,{budgetE8s,max:8}).candidates;
  const guard=rows=>rows.find(c=>c.action.BuildDiverter);
  const ordinary=options(world);
  const state=structuredClone(world);
  placeReservoir(state,4007);
  const defended=options(state);
  assert.equal(guard(defended).action.BuildDiverter.cell,4008);
  assert.equal(guard(defended).quote.text_memo,'DEFLECT 4008 N');
  const exposed=structuredClone(state);
  placeReservoir(exposed,4011);
  assert.deepEqual(guard(options(exposed)).action,guard(defended).action);
  assert.equal(defended.length,ordinary.length);
  assert.deepEqual(defended.find(c=>c.action.New).action,ordinary.find(c=>c.action.New).action);
  assert.equal(guard(options(state,guard(defended).full_cost_e8s-1n)),undefined);
  const blocked=structuredClone(state);
  blocked.deflectors=[{owner:1,id:1,cell:4009,orientation:'NE'}];
  assert.deepEqual(guard(options(blocked)).action,guard(ordinary).action);
  const illegal=structuredClone(world);
  placeReservoir(illegal,4009);
  assert.deepEqual(guard(options(illegal)).action,guard(ordinary).action);
});

test('the same guard and quote survive the canonical Rules21 range-to-bitmap transition',()=>{
  const state=structuredClone(world);
  placeReservoir(state,4007);
  // Isolated distant sites cross the encoding boundary without changing the approach.
  for(let i=1;i<MAX_COMPACT_RANGES;i++)placeReservoir(state,100000+2*i);
  const guard=()=>{
    const board=new BoardAnalysis({...snapshot,world:decodeWorld(encodeWorld(state))});
    return actionOptions(board,account,{budgetE8s:10000000n,max:8}).candidates.find(c=>c.action.BuildDiverter);
  };
  assert.equal(state.reservoir_ranges.length,MAX_COMPACT_RANGES);
  const compact=guard();
  assert.equal(compact.quote.text_memo,'DEFLECT 4008 N');
  placeReservoir(state,100000+2*MAX_COMPACT_RANGES);
  assert.equal(state.reservoir_ranges,undefined);
  assert.equal(typeof state.reservoirs,'string');
  assert.deepEqual(guard(),compact);
});
