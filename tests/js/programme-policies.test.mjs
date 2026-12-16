import test from 'node:test';
import assert from 'node:assert/strict';
import {decideReservoir,RESERVOIR_PROFILES} from '../../packages/agents/b2z/policies.mjs';
import {competitiveTurns,playerEligibility,routineSampleDue} from '../../tools/b2z_pilot.mjs';
import {consentEvaluation} from '../../packages/agents/b2z/actions.mjs';

const evaluate=()=>{
  const candidates=[
    {id:'wait',action:{Wait:{}}},
    {id:'build',action:{BuildReservoir:{cell:1}},quote:{amount_e8s:10000n},full_cost_e8s:20000n},
    {id:'fire',action:{Fire:{cannon:1,angle:0,quantity:1}},quote:{amount_e8s:40000n},full_cost_e8s:50000n},
  ];
  const forecasts=candidates.flatMap(c=>['immediate','delayed','late'].map(scenario=>({
    scenario,candidate:c.id,status:'complete',logical_ticks_completed:4,elapsed_window_ns:400000000000n,
    casualty_attribution_complete:true,lifecycle_complete:true,action_admitted_within_horizon:c.id!=='wait',
    opposing_ball_losses:[],territory_after:c.id==='fire'?50:30,dormant_cannons:0,own_balls_lost:0,
    reservoirs_after:{holdings:c.id==='build'?4:3},rival_holdings_after:5,
    rival_reservoirs_after:[{account:'other',holdings:5}],
    receipt_outcomes:c.id==='wait'?[]:[{status:'applied',amount:c.quote.amount_e8s,remainder:0n}],
  })));
  return {candidates,forecasts,status:'complete'};
};
const decide=(p,e,ownHistory=[])=>decideReservoir(p,consentEvaluation(e,['ours']),{ownHistory}).candidate;
test('ten profiles compare three matched scenarios against Wait with independent preferences',()=>{
  assert.equal(Object.keys(RESERVOIR_PROFILES).length,10);
  const e=evaluate();
  for(const p of Object.keys(RESERVOIR_PROFILES))assert.ok(['fire','build'].includes(decide(p,e)));
  assert.equal(decide('reservoir-builder',e),'build');
  assert.equal(decide('frontier-explorer',e),'fire');
  assert.equal(decide('adaptive-allocator',e),'build');
  assert.equal(decide('adaptive-allocator',e,Array(6).fill({holdings_delta:0})),'fire');
  assert.equal(decideReservoir('frontier-explorer',e).candidate,'wait');
});
test('no paid proposal on incomplete, rejected or unassessed outcomes',()=>{
  const e=evaluate();
  for(const r of e.forecasts) if(r.scenario==='late' && r.candidate!=='wait')r.receipt_outcomes[0].status='rejected';
  assert.equal(decide('anchor-defender',e),'wait');
  assert.equal(decide('anchor-defender',{...evaluate(),status:'bounded_partial'}),'wait');
  const incomplete=evaluate();
  incomplete.forecasts.pop();
  assert.equal(decide('frontier-explorer',incomplete),'build');
});
test('only a consenting rival can be considered for Reservoir denial',()=>{
  const e=evaluate();
  for(const r of e.forecasts) if(r.candidate==='fire'){
    r.rival_holdings_after=3;
    r.rival_reservoirs_after[0].holdings=3;
  }
  assert.equal(decide('attrition-raider',e),'build');
  const screened=consentEvaluation(e,['ours']);
  assert.equal(screened.consent_screen.blocked[0].reason,'PREDICTED_OUTSIDE_RESERVOIR_LOSS');
  assert.equal(decideReservoir('attrition-raider',consentEvaluation(e,['ours','other'])).candidate,'fire');
});


test('sequential bootstrap and round robin survive interrupted rounds, held players and unchanged heads',()=>{
  const players=Object.keys(RESERVOIR_PROFILES).map((strategy,i)=>({alias:String(i),strategy}));
  const campaign={players,bootstrap_player:'3',min_action_interval_seconds:90};
  const state={last_slot:'1',paused_players:{'2':'missing outcome'},baselines:{},last_decision:{}};
  const rows=[];
  const turns=(bootstrap=true,now=100000,root='head-one')=>
    competitiveTurns(campaign,structuredClone(state),{bootstrap,now,root,rows}).map(p=>p.alias);
  assert.deepEqual(turns(false),['3']);
  assert.deepEqual(turns(),['3','4','5','6','7','8','9','0','1']);
  state.last_slot='4';
  state.last_decision['4']=100000;
  state.baselines['4']={root:'head-one'};
  assert.deepEqual(turns(true,200000),['5','6','7','8','9','0','1','3']);
  assert.ok(!turns(true,189999,'head-two').includes('4'));
  assert.equal(turns(true,190000,'head-two').at(-1),'4');
  assert.ok(!turns(true,99999,'head-two').includes('4'));
  rows.push({player:'4',status:'applied',submitted_ns:'100000000001'},{player:'4',status:'cancelled',submitted_ns:null});
  assert.ok(!turns(true,190000,'head-two').includes('4'));
  assert.equal(turns(true,190001,'head-two').at(-1),'4');
  campaign.decision_interval_seconds=120;
  assert.ok(!turns(true,219999,'head-two').includes('4'));
  assert.equal(turns(true,220000,'head-two').at(-1),'4');
});

test('first participation requires affordable, complete one-ball entries with a surviving active position',()=>{
  const e=evaluate();
  const join=e.candidates[1];
  join.action={New:{quantity:1,cell:null,angle:0}};
  join.full_cost_e8s=1010000n;
  join.quote.amount_e8s=1000000n;
  for(const row of e.forecasts){
    row.cannons_after=row.candidate==='wait'?0:1;
    row.balls_after=row.cannons_after;
    if(row.candidate==='build')row.receipt_outcomes[0].amount=1000000n;
  }
  const choose=(firstEntry=true)=>decideReservoir('patient-investor',consentEvaluation(e,['ours']),{firstEntry});
  assert.equal(choose().candidate,'build');
  assert.ok(choose().ranking[0].value<0);
  assert.equal(choose(false).candidate,'wait');
  const arrival=e.forecasts.find(r=>r.candidate==='build'&&r.scenario==='late');
  for(const [key,value] of Object.entries({balls_after:0,cannons_after:0,dormant_cannons:1,
      territory_after:0,status:'bounded_incomplete',reservoirs_after:null})){
    const original=arrival[key];arrival[key]=value;
    assert.equal(choose().candidate,'wait',key);
    arrival[key]=original;
  }
  join.action.New.quantity=2;
  assert.equal(choose().candidate,'wait');
  join.action.New.quantity=1;
  join.action.New.cell=10;
  assert.equal(choose().candidate,'wait');
  join.action.New.cell=null;
  e.forecasts.find(r=>r.candidate==='wait').cannons_after=1;
  assert.equal(choose().candidate,'wait');
});

test('financial eligibility survives missing visual samples and reconciled gameplay rejection',()=>{
  const eligible=(...statuses)=>playerEligibility('A',
    [...statuses.map(status=>({player:'A',status})),{player:'B',status:'ambiguous'}],{settled:true});
  assert.equal(playerEligibility('A',[],null).blocked,'ALLOCATION_UNSETTLED');
  assert.equal(eligible('prepared').blocked,'PENDING_PROPOSAL');
  assert.equal(eligible('cancelled').firstEntry,true);
  for(const status of ['submitting','ambiguous','ledger_accepted','duplicate','awaiting_game',
      'ledger_rejected','outcome_unavailable','unknown'])assert.equal(eligible(status).blocked,status);
  for(const status of ['applied','partially_applied','game_rejected']){
    assert.deepEqual(eligible(status),{firstEntry:false});
    assert.equal(eligible(status,'ambiguous').blocked,'ambiguous');
  }
});

import {comparisonWindow,measuredCapacity} from '../../packages/agents/b2z/forecast.mjs';

test('a timeout buys nothing and sizes only the next independent comparison',()=>{
  const e=evaluate();
  const interrupted={...e,status:'hard_timeout',bounds:{horizon:8},
    measurements:{elapsed_ms:15339,total_work:79465},
    forecasts:[...e.forecasts,...e.forecasts.slice(0,2)]};
  const cap=measuredCapacity(interrupted);
  assert.deepEqual(cap,{capacity:19});
  assert.equal(decide('reservoir-builder',{...e,status:'hard_timeout'}),'wait');
  assert.equal(decide('reservoir-builder',{...e,status:'bounded_partial'}),'wait');
  assert.equal(decide('reservoir-builder',e),'build');
  assert.deepEqual(comparisonWindow(e.candidates,cap,0),
    {choices:e.candidates.slice(0,2),omitted:['fire'],horizon:8});
  assert.deepEqual(comparisonWindow(e.candidates,cap,1),
    {choices:[e.candidates[0],e.candidates[2]],omitted:['build'],horizon:8});
  assert.deepEqual(comparisonWindow(e.candidates,undefined,1),
    {choices:e.candidates,omitted:[],horizon:8});
  assert.throws(()=>comparisonWindow(e.candidates.slice(1),cap,0),/WAIT_REQUIRED/);
  assert.equal(measuredCapacity({...interrupted,cache_hit:true},cap),cap);
  const minimum=measuredCapacity({...interrupted,forecasts:[]});
  assert.deepEqual(comparisonWindow(e.candidates,minimum,2),
    {choices:e.candidates.slice(0,2),omitted:['fire'],horizon:4});
  const restored=measuredCapacity({...e,bounds:{horizon:4},
    measurements:{elapsed_ms:1000,total_work:10000}});
  assert.deepEqual(comparisonWindow(e.candidates,restored,3),
    {choices:e.candidates,omitted:[],horizon:8});
});

import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';

test('equivalent openings use a repeatable player preference only after value and fees',()=>{
  const e=evaluate();
  const join=e.candidates[1];
  join.action={New:{quantity:1,cell:null,angle:0}};
  for(const r of e.forecasts){
    r.cannons_after=r.candidate==='wait'?0:1;
    r.balls_after=r.cannons_after;
  }
  const second={...join,id:'north',action:{New:{...join.action.New,angle:16384}}};
  e.candidates.push(second);
  const arrivals=e.forecasts.filter(r=>r.candidate===join.id).map(r=>({...r,candidate:second.id}));
  e.forecasts.push(...arrivals);
  const choose=account=>decideReservoir('anchor-defender',consentEvaluation(e,['ours']),{firstEntry:true,account});
  const accounts=Array.from({length:8},(_,i)=>accountIdentifier('aaaaa-aa',String(i).padStart(64,'0')));
  const picks=()=>accounts.map(a=>choose(a).candidate);
  const first=picks();
  assert.deepEqual(new Set(first),new Set([join.id,second.id]));
  e.candidates.reverse();
  assert.deepEqual(picks(),first);
  assert.throws(()=>choose('bad'),/AccountIdentifier/);
  second.full_cost_e8s++;
  assert.deepEqual(new Set(picks()),new Set([join.id]));
  second.full_cost_e8s--;
  for(const r of arrivals)r.territory_after++;
  assert.deepEqual(new Set(picks()),new Set([second.id]));
  arrivals[0].balls_after=0;
  assert.deepEqual(new Set(picks()),new Set([join.id]));
});

test('two paid slots retain a strategic reference and rotate every alternative without forcing a purchase',()=>{
  const [wait,build,fire]=evaluate().candidates;
  const move={id:'move',action:{Move:{cannon:1,cell:2}}};
  const choices=[wait,fire,build,move],budget={capacity:24};
  for(let offset=0;offset<6;offset++){
    const [next,other]=offset%2?[move,fire]:[fire,move];
    assert.deepEqual(comparisonWindow(choices,budget,offset,build.id),
      {choices:[wait,build,next],horizon:8,omitted:[other.id]});
    assert.deepEqual(comparisonWindow(choices,{capacity:16},offset,build.id).choices,
      [wait,choices[1+offset%3]]);
    assert.deepEqual(comparisonWindow(choices,budget,offset,'unavailable'),
      comparisonWindow(choices,budget,offset));
  }
});

test('bounded comparisons cover all eight coarse headings in every stable paid slot',()=>{
  const [wait,build]=evaluate().candidates;
  for(const keepBuild of [false,true]){
    for(let size=2;size<=(keepBuild?7:8);size++){
      const slots=Array.from({length:size},(_,i)=>({id:'slot-'+i,action:{Fire:{cannon:i+1}}}));
      const seen=slots.map(()=>new Set()),last=slots.map(()=>-1);
      for(let turn=0;turn<16*size;turn++){
        const heading=(turn%8)*8192;
        const paid=slots.map(c=>({...c,action:{Fire:{...c.action.Fire,angle:heading,quantity:1}}}));
        const fixed=keepBuild?[wait,build]:[wait];
        const result=comparisonWindow([...fixed,...paid],{capacity:keepBuild?24:16},turn,build.id);
        assert.deepEqual(result.choices.slice(0,-1),fixed);
        assert.equal(result.omitted.length,size-1);
        const fire=result.choices.at(-1).action.Fire;
        const slot=fire.cannon-1;
        assert(turn-last[slot]<=size+1);
        last[slot]=turn;
        if(turn<8*size)seen[slot].add(fire.angle);
      }
      for(const headings of seen)assert.equal(headings.size,8,'rotating pool size '+size);
    }
  }
});

test('routine waits leave room for outcomes and independent players across restart',()=>{
  const minute=60000, now=100*minute;
  const state={last_sample_ms:now,sampled:{'one/wait':now,'one/reservoir_built':now-10*minute}};
  const saved=JSON.stringify(state);
  assert.equal(routineSampleDue(state,'two','wait',now+minute-1),false);
  assert.equal(routineSampleDue(state,'two','wait',now+minute),true);
  assert.equal(routineSampleDue(state,'one','cannon_moved',now+minute),true);
  assert.equal(routineSampleDue(state,'one','reservoir_built',now+5*minute-1),false);
  assert.equal(routineSampleDue(state,'one','reservoir_built',now+5*minute),true);
  assert.equal(routineSampleDue(state,'one','wait',now+45*minute-1),false);
  assert.equal(routineSampleDue(JSON.parse(saved),'one','wait',now+45*minute),true);
  assert.equal(JSON.stringify(state),saved);
});

test('a regular ten-player rotation keeps every player in the routine browser sample',()=>{
  const minute=60000;
  for(const [reason,expected] of [['wait',168],['reservoir_built',336]]){
    const state={sampled:{}},counts=Array(10).fill(0);
    for(let i=0;i<3360;i++){
      const seat=i%10,player='player-'+seat,now=(1+3*i)*minute;
      if(!routineSampleDue(state,player,reason,now))continue;
      state.last_sample_ms=state.sampled[player+'/'+reason]=now;
      counts[seat]++;
    }
    assert.deepEqual(counts,Array(10).fill(expected));
  }
});

test('only first entries queue behind an unresolved join across runner restarts',()=>{
  const campaign={players:['A','B','C','D'].map(alias=>({alias})),
    bootstrap_player:'A',min_action_interval_seconds:30};
  const state={last_slot:'B',paused_players:{},baselines:{},last_decision:{}};
  const turns=(history,bootstrap=true)=>competitiveTurns(campaign,structuredClone(state),
    {bootstrap,now:100000,root:'fresh',rows:structuredClone(history)}).map(p=>p.alias);
  const first={player:'A',status:'applied'};
  const rejected={player:'C',status:'game_rejected'};
  const join=status=>({player:'B',status});
  assert.deepEqual(turns([first],false),['A']);
  for(const status of ['prepared','submitting','ambiguous','ledger_accepted','awaiting_game','outcome_unavailable']){
    assert.deepEqual(turns([first,join(status),rejected]),['A']);
    // An established player's pending action only blocks its own eligibility.
    const routine=[first,join('applied'),join(status)];
    assert.ok(turns(routine).includes('D'));
    assert.ok(playerEligibility('B',routine,{settled:true}).blocked);
  }
  for(const status of ['applied','partially_applied','game_rejected','ledger_rejected','cancelled']){
    assert.ok(turns([first,join(status),rejected]).includes('D'));
  }
});
