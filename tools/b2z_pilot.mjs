#!/usr/bin/env node
/** One bounded approved pilot. Policies get public state and their own history; no controller route. */
import {readFileSync,writeFileSync,appendFileSync,existsSync,mkdirSync,renameSync,openSync,closeSync,fsyncSync} from 'node:fs';
import {readSync,statSync,readdirSync,unlinkSync} from 'node:fs';
import {gzipSync,gunzipSync} from 'node:zlib';
import {join} from 'node:path';
import {acquireRunner} from '../packages/agents/b2z/runner-lock.mjs';
import {randomBytes} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {presentationTarget,presentationBoundary,presentationWindow,matchedReceiptFrame,matchedObservation,unsignedWitnessInterruption} from '../packages/agents/b2z/presentation.mjs';
import {encodeWorld} from '../packages/kernels/b2z/world.mjs';
import {sha256} from '@dtr/timeline-runtime/runtime/seal';
import {BoardAnalysis} from '../packages/agents/b2z/analysis.mjs';
import {VerifiedObserver,MAINNET} from '../packages/agents/b2z/observer.mjs';
import {GameExecutor,policyHash,nextSubmissionNs} from '../packages/agents/b2z/executor.mjs';
import {DfxGameLedger} from '../packages/agents/b2z/ledger-dfx.mjs';
import {actionOptions,consentEvaluation} from '../packages/agents/b2z/actions.mjs';
import {evaluateActions,evaluateCompetitiveTurn,comparisonWindow,measuredCapacity} from '../packages/agents/b2z/forecast.mjs';
import {decide,POLICY_VERSION,decideReservoir,RESERVOIR_PROFILES,RESERVOIR_POLICY_VERSION} from '../packages/agents/b2z/policies.mjs';
import {parse,stringify,check,fractionSub,operationalSample} from '../packages/agents/b2z/common.mjs';
import {pathToFileURL} from 'node:url';
const terminal=new Set(['applied','partially_applied','game_rejected','duplicate','ledger_rejected','cancelled']);
// The journal can commit before the runner saves its observation. Resume
// the original result, never the submission or an optional screenshot.
export function needsOutcome(row,state,continuous){
 if(row.status==='prepared'||row.status==='cancelled')return false;
 return !terminal.has(row.status)||!state.seen[row.id]||
   (continuous&&!state.witnessed[row.id]&&['applied','partially_applied'].includes(row.status));
}

// The verified head can advance during forecasting or during preparation refresh.
export function decisionExpired(player,selectedRoot,reference,episode){
 if(selectedRoot===reference.root)return false;
 episode({kind:'decision_expired_before_preparation',player,selectedRoot,reference});
 return true;
}

export function routineSampleDue(state,player,reason,now){
 const last=state.sampled[player+'/'+reason];
 // A shared long cooldown can repeatedly skip the same seats in a regular rotation.
 const interval=(reason==='wait'?45:15)*60000;
 return (last===undefined || now-last>=interval) &&
  (state.last_sample_ms===undefined || now-state.last_sample_ms>=60000);
}

// Scheduling uses only public game facts and each player's own eligibility.
// A single runner persists the last attempted slot before any paid preparation.
function nextTurnMs(campaign,state,rows,alias,now) {
  const last=state.last_decision[alias];
  const interval=Math.max(campaign.min_action_interval_seconds,campaign.decision_interval_seconds??60)*1000;
  // Forecasting and signing can finish well after last_decision. Round up to
  // the first scheduler millisecond allowed by the durable submission time.
  const submitMs=Number((nextSubmissionNs(campaign,rows,alias)+999999n)/1000000n);
  return Math.max(last===undefined?now:last+interval,submitMs);
}

export function competitiveTurns(campaign, state, {bootstrap, now, root, rows}) {
  const players = campaign.players;
  const cursor = players.findIndex(p=>p.alias===state.last_slot);
  const order = [...players.slice(cursor+1), ...players.slice(0,cursor+1)];
  // Serialize entry through settlement, even after a restart. An established
  // player's pending order still uses the ordinary per-player and pooled gates.
  const entered=new Set();
  for(const row of rows)
    if(row.status==='applied'||row.status==='partially_applied')entered.add(row.player);
  const joining=rows.some(row=>!terminal.has(row.status)&&!entered.has(row.player));
  return order.filter(({alias})=>
    (bootstrap || alias===campaign.bootstrap_player) &&
    (!joining || entered.has(alias)) &&
    !state.paused_players[alias] &&
    state.baselines[alias]?.root!==root &&
    now>=nextTurnMs(campaign,state,rows,alias,now));
}

// Eligibility uses the restricted executor’s durable payment outcomes.
export function playerEligibility(alias, rows, allocation) {
  if (!allocation?.settled) return {blocked:"ALLOCATION_UNSETTLED"};
  let firstEntry=true;
  for (const row of rows) {
    if (row.player!==alias || row.status==="cancelled") continue;
    if (row.status==="prepared") return {blocked:"PENDING_PROPOSAL"};
    firstEntry=false;
    // A certified rejection spends the price and fee. It never restores
    // the initial entry exception. The executor separately gates bootstrap.
    if (!["applied","partially_applied","game_rejected"].includes(row.status)) return {blocked:row.status};
  }
  return {firstEntry};
}

// One writer under the existing runner lock. Preserve every episode, including
// failed observations. The financial journal and receipt proofs never rotate.
const interruptedEpisode=fragment_base64=>JSON.stringify({kind:'interrupted_episode',fragment_base64})+'\n';
const markerBytes=Buffer.byteLength(interruptedEpisode(''));

export function appendEpisode(dir,line,limit=16*1024*1024){
 const file=join(dir,'episodes.jsonl');
 let size=existsSync(file)?statSync(file).size:0;
 const bytes=Buffer.byteLength(line);
 check(bytes<=limit,'EPISODE_TOO_LARGE');
 const pending=join(dir,'episodes.pending.jsonl.gz');
 const recovering=existsSync(pending);
 const syncDir=()=>{
  const fd=openSync(dir,'r');
  try{fsyncSync(fd);}finally{closeSync(fd);}
 };
 // A process can exit between writes of one JSON line. Preserve an
 // unterminated tail as bytes, even if it happens to parse as JSON.
 if(size&&!recovering){
  const fd=openSync(file,'r'),last=Buffer.alloc(1);
  try{check(readSync(fd,last,0,1,size-1)===1,'EPISODE_READ');}finally{closeSync(fd);}
  if(last[0]!==10){
   check(size<=limit,'EPISODE_FRAGMENT_LIMIT');
   const raw=readFileSync(file),start=raw.lastIndexOf(10)+1;
   const marker=interruptedEpisode(raw.subarray(start).toString('base64'));
   size=start+Buffer.byteLength(marker);
   check(size<=limit,'EPISODE_FRAGMENT_LIMIT');
   const tmp=file+'.'+randomBytes(8).toString('hex')+'.tmp';
   writeFileSync(tmp,Buffer.concat([raw.subarray(0,start),Buffer.from(marker)]),{mode:0o600,flag:'wx',flush:true});
   renameSync(tmp,file);
   syncDir();
  }
 }
 // A torn line can need more space than the original after base64 encoding.
 // Rotate before writing so earlier records cannot crowd out its marker.
 const recoveryBytes=markerBytes+4*Math.ceil((bytes-1)/3);
 if(recovering || (size && size+recoveryBytes>limit)){
  const parts=readdirSync(dir).filter(n=>/^episodes[.]\d{4}[.]jsonl[.]gz$/.test(n)).sort();
  const part=i=>'episodes.'+String(i).padStart(4,'0')+'.jsonl.gz';
  check(parts.length<256,'EPISODE_STORAGE_LIMIT');
  check(parts.every((name,i)=>name===part(i+1)),'EPISODE_SEQUENCE');
  // Only a pending file identifies unfinished work. Two complete segments
  // may contain identical observations and must keep distinct sequence IDs.
  if(!recovering){
   const raw=readFileSync(file);
   const tmp=pending+'.'+randomBytes(8).toString('hex')+'.tmp';
   writeFileSync(tmp,gzipSync(raw,{level:1}),{mode:0o600,flag:'wx',flush:true});
   check(gunzipSync(readFileSync(tmp)).equals(raw),'EPISODE_COMPRESSION');
   renameSync(tmp,pending);
  }else{
   const raw=gunzipSync(readFileSync(pending));
   check(raw.at(-1)===10 && (!existsSync(file)||readFileSync(file).equals(raw)),'EPISODE_CONFLICT');
  }
  syncDir();
  if(existsSync(file))unlinkSync(file);
  syncDir();
  renameSync(pending,join(dir,part(parts.length+1)));
  syncDir();
 }
 appendFileSync(file,line,{mode:0o600,flush:true});
}

// A supervisor may recycle the worker. Require a deliberate release of HOLD
// before another turn, even if the interrupted observer or witness throws.
export function bindRunnerSignals(dir,executor,requestExit){
 const signal=name=>{
  const hold=join(dir,'HOLD');
  let resume=false;
  if(name==='SIGTERM' && executor.sustained && executor.isApproved() &&
     !executor.stopped() && !existsSync(join(dir,'STOP'))){
   try{
    writeFileSync(hold,'Supervisor termination. Reconcile before resuming.\n',
      {flag:'wx',mode:0o600,flush:true});
    resume=true;
   }catch(error){
    // Never overwrite an operator hold or assume a failed write blocked dispatch.
    resume=error.code==='EEXIST' && existsSync(hold);
   }
  }
  requestExit(resume);
  if(!resume && !executor.stopped())executor.emergency_stop();
 };
 process.on('SIGINT',signal);
 process.on('SIGTERM',signal);
 return ()=>{process.off('SIGINT',signal);process.off('SIGTERM',signal);};
}

export async function runPilot({campaign,approval,dir,browserDir,observer,ledger,store,qualifyEveryAction=false}){
// The sustained executor owns this lock itself, including through its stdio route.
const releaseRunner=campaign.schema==='b2z-campaign/2' && campaign.network==='ic'?null:acquireRunner(dir);
// State loading can fail before the play loop installs its cleanup.
let executor;
try {
const save=(name,v)=>{const path=join(dir,name);writeFileSync(path+'.tmp',stringify(v)+'\n',{mode:0o600});renameSync(path+'.tmp',path);},episode=v=>appendEpisode(dir,stringify({at_ns:BigInt(Date.now())*1000000n,phase:campaign.schema==='b2z-campaign/2'?RESERVOIR_POLICY_VERSION:(process.env.B2Z_PILOT_PHASE??'js-reference-1'),...v},0)+'\n');
executor=new GameExecutor({campaign,approval,journal:join(dir,'journal.db'),observer,ledger});
const state=existsSync(join(dir,'state.json'))?parse(readFileSync(join(dir,'state.json'),'utf8')):{policy_hash:policyHash(campaign),last_decision:{},histories:{},paused_players:{},seen:{},witnessed:{},baselines:{},cycles:0};
if(state.policy_hash!==executor.hash){
 // The executor already verified the same campaign, fixed budget and exact window
 // against the durable root. Carry per-player observations across revisions.
 check(executor.sustained && state.campaign===campaign.id &&
  state.revision<campaign.revision && executor.isApproved(),'PILOT_POLICY_CHANGED');
 episode({kind:'policy_revision',prior:state.policy_hash,current:executor.hash});
 state.policy_hash=executor.hash;
}
state.campaign=campaign.id;
state.revision=campaign.revision;
const phase=executor.sustained?RESERVOIR_POLICY_VERSION:(process.env.B2Z_PILOT_PHASE??'js-reference-1');if(state.policy_phase!==phase){episode({kind:'experiment_phase',before:state.policy_phase??'initial-js-reference',after:phase,prior_policy_state:{histories:state.histories,baselines:state.baselines,heading_cursor:state.heading_cursor??{}},note:'Planning/measurement phase changed; frozen budget, expiry, journal and private past episodes retained.'});state.policy_phase=phase;if(!executor.sustained){state.histories={};state.baselines={};state.heading_cursor={};}}
let stop=false,restart=false;
const previousTimeout=observer.onQueryTimeout;
const unbind=bindRunnerSignals(dir,executor,resume=>{stop=true;restart=resume;});
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),until=async(fn,ms)=>{const end=Date.now()+ms;while(Date.now()<end&&!stop){const r=await fn();if(r)return r;await sleep(1000);}throw Error('BOUNDED_WITNESS_WAIT');};
function totals(rows){const t=executor.totals(rows);return{...t,remaining_e8s:BigInt(campaign.total_max_e8s)-t.total_e8s};}
function remaining(alias,t=totals(),allocations=executor.sustained?executor.allocations():null){
 const limit=allocations?(allocations.get(alias)?.full??0n):executor.playerLimit(alias);
 const left=limit-(t.players[alias]??0n);
 return left<t.remaining_e8s?left:t.remaining_e8s;
}
function status(stage){
 const now=Date.now(), rows=executor.rows(), pending=rows.filter(r=>!terminal.has(r.status));
 const budgets=totals(rows), allocations=executor.sustained?executor.allocations():null;
 const players=campaign.players.map(p=>{
  const allocation=allocations?.get(p.alias);
  return {alias:p.alias,remaining_e8s:remaining(p.alias,budgets,allocations),paused:state.paused_players[p.alias]??null,
   next_eligible_ms:nextTurnMs(campaign,state,rows,p.alias,now),
   last_decision_root:state.baselines[p.alias]?.root??null,
   pending_allocation_id:allocation && !allocation.settled ? allocation.id : null,
   pending_ids:pending.filter(r=>r.player===p.alias).map(r=>r.id)};
 });
 save('status.json',{stage,at:new Date(now).toISOString(),pid:process.pid,
  campaign:campaign.id,revision:campaign.revision,policy_hash:executor.hash,
  started_ns:approval.started_ns,expires_ns:approval.expires_ns,
  stopped:executor.stopped(),bootstrap_confirmed:executor.bootstrapConfirmed(),
  budgets,players,last_slot:state.last_slot??null,
  reference:observer.current?.reference,operational:observer.current?.operational,
  certificate_ns:observer.current?.observed_ns,operational_ms:observer.current?.operational_observed_at_ms,
  observer:observer.metrics,cycles:state.cycles});
 save('state.json',state);
}
function recordOperational(){const sample=operationalSample(observer.current);if(!sample)return;const previous=state.operational_sample;if(!previous||stringify(previous.values,0)!==stringify(sample.values,0))episode({kind:'operational_change',classification:'Operational query sample; not certified gameplay or a complete historical trace',reference:observer.current.reference,observed_at_ms:sample.observed_at_ms,before:previous?.values??null,after:sample.values,liquid_cycles:observer.current.operational.health?.liquid_cycles??null});state.operational_sample=sample;}
function requestPresentation(message){
 writeFileSync(join(browserDir,'request.json.tmp'),stringify(message)+'\n',{mode:0o600});
 renameSync(join(browserDir,'request.json.tmp'),join(browserDir,'request.json'));
 return message;
}
async function warmBrowser(player){
 const nonce=randomBytes(32).toString('hex');
 const path=join(browserDir,'connected.json');
 requestPresentation({phase:'warm',plan_id:nonce,account:player.account_identifier,player:player.alias});
 await until(()=>{
  canPay();
  if(!existsSync(path))return false;
  const sample=parse(readFileSync(path,'utf8'));
  return sample.plan_id===nonce && sample.account===player.account_identifier &&
   sample.network===campaign.network && sample.canister===campaign.backend;
 },120000);
}
function signalWitness(plan,r=null){
 const snapshot=observer.current;
 const message={
  plan_id:plan.plan_id??plan.id, player:plan.player, account:plan.account, action:plan.action,
  phase:r?'after':'before', reference:r?snapshot.reference:plan.identity,
  block_index:r?.block_index??null, receipt:r?.receipt??null,
  target:presentationTarget(snapshot,plan.account,r?.receipt?.receipt)
 };
 return requestPresentation(message);
}
async function witness(row,outcome){
 const plan={...row.immutable,id:row.id}, path=join(browserDir,row.id+'.json');
 // The browser pins a request across capture. Another publication can
 // arrive before proof delivery. Retain only the verified boundaries
 // actually requested during this receipt's bounded wait.
 const requested=new Map();
 let heartbeat=0;
 const window=await presentationWindow(observer);
 episode({kind:'presentation_wait',plan_id:row.id,...window});
 const proof=await until(async()=>{
  if(observer.fatalError)throw observer.fatalError;
  if(existsSync(join(browserDir,'failure.json')))throw Error('BROWSER_WITNESS_FAILED');
  if(requested.size && existsSync(path))return parse(readFileSync(path,'utf8'));
  if(!requested.has(observer.current.reference.root)){
   const boundary=presentationBoundary(observer.history,outcome.receipt,plan.account);
   check(boundary && boundary.reference.root===observer.current.reference.root,
     'PRESENTATION_HISTORY_OR_OWNERSHIP_LOST');
   const request=signalWitness(plan,outcome);
   check(isDeepStrictEqual(request.target,boundary.target),'PRESENTATION_TARGET_CHANGED');
   requested.set(boundary.reference.root,boundary);
   episode({kind:'presentation_boundary',plan_id:row.id,receipt:outcome.receipt.reference,
    observed:request.reference,target:request.target});
   await archiveCombat();
  }
  if(Date.now()-heartbeat>=15000){status('awaiting-presentation');heartbeat=Date.now();}
  return false;
 },window.waitMs);
 check(proof.version==='b2z-pilot-browser-4' && proof.status==='PASS' &&
  proof.navigations_after_initial===0 && proof.page_errors.length===0 &&
  matchedReceiptFrame(proof,plan,requested) &&
  presentationBoundary(observer.history,outcome.receipt,plan.account)?.reference.root===observer.current.reference.root &&
  proof.rendered_logical_time>=Number(outcome.receipt.reference.logical_time) &&
  proof.activity.account===plan.account && proof.activity.stamp.endsWith(' · Block '+outcome.block_index),
  'PUBLIC_PRESENTATION_FAILED');
 if(plan.player===campaign.bootstrap_player && plan.action.New){
  await observer.refresh();
  executor.confirm_bootstrap_presentation(row.id,proof);
 }
 state.witnessed[row.id]=true;
 episode({kind:'presentation',player:plan.player,plan_id:row.id,witness:proof});
}
// The first paid entry always requires the complete continuous witness.
// The installed qualification can explicitly demand it for every action.
function continuousWitness(){
 return !executor.sustained || !executor.bootstrapConfirmed() || qualifyEveryAction;
}
// Use the same read-only browser and mailbox. These samples document the
// visible board independently of receipts. They cannot complete bootstrap.
function observePlay(player,reason,final=false){
 if(continuousWitness())return;
 const now=Date.now(), pending=state.visual;
 if(pending){
  const file=join(browserDir,pending.id+'.json');
  const failed=existsSync(join(browserDir,'failure.json'));
  if(existsSync(file)){
   let frame;
   try{frame=parse(readFileSync(file,'utf8'));}catch{frame=null;}
   const verified=frame?.kind==='board_sample' && frame.at_ms<=pending.until && frame.at_ms>=pending.since && existsSync(join(browserDir,pending.id+'.png')) &&
    observer.history.some(s=>matchedObservation(frame,pending,s.reference));
   if(verified)state.verified_samples=(state.verified_samples??0)+1;
   episode({kind:'visual_result',pending,frame,verified});
  }else if(failed||now>=pending.until||final){
   episode({kind:'visual_missing',pending,reason:failed?'browser failure':final?'runner exit':'sample expired'});
  }else return;
  delete state.visual;
 }
 if(!player || existsSync(join(browserDir,'failure.json')))return;
 const key=player.alias+'/'+reason;
 state.sampled??={};
 if(!routineSampleDue(state,player.alias,reason,now))return;
 const id=randomBytes(32).toString('hex');
 const sample={id,account:player.account_identifier,player:player.alias,reason,since:now,until:now+120000};
 state.visual=sample;
 state.sampled[key]=now;
 state.last_sample_ms=now;
 requestPresentation({...sample,plan_id:id,phase:'sample'});
 episode({kind:'visual_request',sample});
}
async function finish(row){
 const r=terminal.has(row.status)?executor.action_status(row.id):await executor.reconcile(row.id);
 if(!terminal.has(r.status))return r;
 if(!state.seen[row.id]){
  episode({kind:'outcome',player:r.player,plan_id:row.id,outcome:r});
  state.seen[row.id]=true;
  observePlay(campaign.players.find(p=>p.alias===r.player),r.receipt?.receipt.kind??r.status);
  if(['ledger_rejected','duplicate'].includes(r.status) ||
     (r.status==='game_rejected' && continuousWitness()))state.paused_players[r.player]=r.status;
 }
 if(['applied','partially_applied'].includes(r.status) && !state.witnessed[row.id] && continuousWitness()){
  await archiveCombat();
  await witness(executor.row(row.id),r);
 }
 return r;
}
const dispatchAllowed=()=>!stop && !['HOLD','STOP','RESTART'].some(name=>existsSync(join(dir,name)));
function canPay(){check(dispatchAllowed(),'PILOT_HELD_OR_STOPPING');}
async function archiveCombat(){
 const history=observer.history,first=history[0];if(!first)return;const rec=state.combat_recording??={last_head:first.reference.head-1n,bytes:0,publications:0};
 if(!rec.started){episode({kind:'combat_recording_started',from_head:first.reference.head,missing_before:true,scope:'Certified combat/lifecycle/payment entity events only; ordinary cell captures and motion are not archived here.'});rec.started=true;}
 for(const s of history){const head=s.reference.head;if(head<=rec.last_head)continue;if(head>rec.last_head+1n)episode({kind:'canonical_history_gap',from:rec.last_head+1n,to:head-1n,reason:'Outside retained shared observer history; events not invented.'});
  if(executor.sustained && s.world.version===13){
   // Include quiet ticks. A later player decision is not an exact horizon.
   const measured=new BoardAnalysis(s).competitionObservation(campaign.players);
   episode({kind:'competition_observation',reference:s.reference,authenticated_at_ns:s.observed_ns,
     ...measured});
  }
  const events=(s.events.events??[]).filter(e=>['ball_spawned','cannon_spawned','cannon_moved','cannon_expired'].includes(e.kind)||e.pairs?.length||e.dormant?.length||e.reactivated_cannons?.length);
  if(events.length){const proof=await observer.eventProof(s.reference.root),stateBytes=encodeWorld(s.world);check(sha256(stateBytes)===s.reference.state,'COMBAT_STATE_COMMITMENT');const row={kind:'verified_combat_events',key:s.reference.root,reference:s.reference,authenticated_at_ns:s.observed_ns,state_hex:Buffer.from(stateBytes).toString('hex'),events,proof},bytes=Buffer.byteLength(stringify(row,0));if(!executor.sustained)check(rec.publications<1024&&rec.bytes+bytes<=64*1024*1024,'COMBAT_ARCHIVE_LIMIT');episode(row);rec.bytes+=bytes;rec.publications++;}
  rec.last_head=head;
 }
}
async function pay(player,action,selection,selectedRoot=observer.current.reference.root){
 canPay();
 if(decisionExpired(player.alias,selectedRoot,observer.current.reference,episode))return;
 const continuous=continuousWitness();
 if(continuous)await warmBrowser(player);
 canPay();
 await observer.refresh({preparing:true,browserWitness:continuous});
 if(decisionExpired(player.alias,selectedRoot,observer.current.reference,episode))return;
 const p=await executor.prepare_action(player.alias,action,{expectedRoot:selectedRoot});
 check(p.plan.identity.root===selectedRoot,'DECISION_HEAD_CHANGED');
 episode({kind:'prepared',player:player.alias,plan:p,selection});status('prepared');
 if(continuous){
  const plan={...p.plan,id:p.plan_id}, published=Date.now();
  signalWitness(plan);
  try{
   await until(()=>{
    const f=join(browserDir,'ready.json');
    if(!existsSync(f))return false;
    const ready=parse(readFileSync(f,'utf8'));
    return ready.at_ms>=published && ready.at_ms<=Date.now() && Date.now()-ready.at_ms<5000 &&
     matchedObservation(ready,plan,plan.identity);
   },15000);
  }catch(error){
   const path=join(browserDir,'status.json');
   if(!executor.sustained || error.message!=='BOUNDED_WITNESS_WAIT' || !existsSync(path))throw error;
   canPay();
   const frame=parse(readFileSync(path,'utf8'));
   await observer.refresh();
   const kind=unsignedWitnessInterruption(plan,frame,observer.current.reference,published,Date.now());
   if(!kind || existsSync(join(browserDir,'failure.json')))throw error;
   // Leave the unsigned reservation intact until normal journal expiry.
   episode({kind,plan_id:plan.id,player:player.alias,diagnostic:frame.diagnostic,
    selected:plan.identity,observed:observer.current.reference,error:error.message});
   return;
  }
  check(Date.now()-published<20000,'WITNESS_PREPARATION_TOO_SLOW');
 }
 canPay();
 const r=await executor.submit_action(p.plan_id,campaign.id,{dispatchAllowed});
 if(r.status==='cancelled'){
  episode({kind:'dispatch_denied',player:player.alias,plan_id:p.plan_id,outcome:r});
  return;
 }
 episode({kind:'submitted',player:player.alias,plan_id:p.plan_id,outcome:r});
 status('submitted');
 if(!continuous){
  // Subsequent turns reconcile the original journal row. No UI or presentation
  // delay can authorize another submission for this player.
  if(terminal.has(r.status))await finish(executor.row(p.plan_id));
  return;
 }
 signalWitness({id:p.plan_id,...p.plan},r);
 const end=Date.now()+240000;let outcome=r;while(!terminal.has(outcome.status)&&Date.now()<end&&!stop){await sleep(5000);outcome=await finish(executor.row(p.plan_id));signalWitness({id:p.plan_id,...p.plan},outcome);status('reconciling');}if(terminal.has(outcome.status))await finish(executor.row(p.plan_id));else state.paused_players[player.alias]='unresolved; original transaction retained';status('observing');}
async function competitiveStep(){
 const now=Date.now(), snapshot=observer.current;
 const rows=executor.rows();
 if(rows.filter(r=>!terminal.has(r.status)).length>=campaign.max_outstanding)return false;
 const allocations=executor.allocations(), budgets=totals(rows);
 const turns=competitiveTurns(campaign,state,{bootstrap:executor.bootstrapConfirmed(),now,root:snapshot.reference.root,rows});
 for(const player of turns){
  const alias=player.alias, account=player.account_identifier;
  const allocation=allocations.get(alias);
  const gate=playerEligibility(alias,rows,allocation);
  if(gate.blocked)continue;
  const budget=remaining(alias,budgets,allocations);
  if(budget<=BigInt(campaign.max_fee_e8s))continue;
  const board=observer.analysis({budget_e8s:budget});
  const summary=board.playerSummary(account);
  const firstEntry=gate.firstEntry && !summary.cannon_ids.length;
  if(!executor.bootstrapConfirmed())check(firstEntry,'FIRST_JOIN_REQUIRED');
  const fee=await ledger.fee();
  check(fee<=BigInt(campaign.max_fee_e8s),'FEE_LIMIT');
  const offset=state.heading_cursor?.[alias]??0;
  const accounts=campaign.players.map(p=>p.account_identifier);
  if(campaign.network==='pocketic-local')accounts.push(...(campaign.controlled_fixture_accounts??[]));
  const options=actionOptions(board,account,{
   budgetE8s:budget,feeE8s:fee,max:9,headingOffset:offset,
   cannonId:summary.cannon_ids[offset%Math.max(1,summary.cannon_ids.length)]??null,
   limits:{max_cannons_per_player:campaign.max_cannons_per_player,
    max_balls_per_player:campaign.max_balls_per_player,max_quantity:firstEntry?1:campaign.max_quantity,
    per_action_max_e8s:campaign.per_action_max_e8s,allowed_actions:campaign.allowed_actions,approved_accounts:accounts}
  });
  const prior=state.baselines[alias],history=state.histories[alias]??[];
  const current={root:board.snapshot.reference.root,logical_time:board.snapshot.reference.logical_time,
   holdings:summary.reservoirs.holdings,rank:summary.reservoirs.rank,policy:player.strategy};
  if(prior && prior.logical_time<current.logical_time){
   history.push({...current,holdings_delta:current.holdings-prior.holdings,
    comparison:'unmatched-observation',logical_from:prior.logical_time});
   if(history.length>64)history.shift();
  }
  state.histories[alias]=history;
  state.last_slot=alias;
  state.last_decision[alias]=now;
  state.baselines[alias]=current;
  state.heading_cursor??={};
  state.heading_cursor[alias]=(offset+1)%65536;
  save('state.json',state);
  state.forecast_capacity??={};
  const priorCapacity=state.forecast_capacity[alias];
  const objective=options.candidates.find(c=>c.action.BuildReservoir);
  const window=comparisonWindow(options.candidates,priorCapacity,offset,objective?.id);
  const raw=await evaluateCompetitiveTurn(board,account,window.choices,fee,window.horizon);
  state.forecast_capacity[alias]=measuredCapacity(raw,priorCapacity);
  save('state.json',state);
  const evaluation=consentEvaluation(raw,accounts);
  const decision=decideReservoir(player.strategy,evaluation,{ownHistory:history,firstEntry,account});
  episode({kind:'decision',player:alias,policy:player.strategy,firstEntry,reference:board.snapshot.reference,
   budget_e8s:budget,decision,options,omitted:window.omitted,forecasts:evaluation});
  const choice=evaluation.candidates.find(c=>c.id===decision.candidate);
  if(choice?.action.Wait)observePlay(player,'wait');
  if(choice&&!choice.action.Wait){
   try{
    await pay(player,choice.action,decision,board.snapshot.reference.root);
   }catch(error){
    episode({kind:'action_blocked',player:alias,error:error.message,
     reference:observer.current.reference,certificate_ns:observer.current.observed_ns,
     operational_ms:observer.current.operational_observed_at_ms});
    // The journal blocks unresolved spending until reconciliation.
    if(!['PILOT_HELD_OR_STOPPING','DECISION_HEAD_CHANGED','HEAD_CHANGED_REPREPARE','PROPOSAL_EXPIRED',
        'GAME_ADMISSION_CLOSED','STALE_SNAPSHOT','STALE_OPERATIONAL_SAMPLE','AUTHORITY_NOT_SETTLED'].includes(error.message))throw error;
   }
  }
  return true;
 }
 return false;
}
async function play(){
 check(executor.isApproved(),'PILOT_NOT_APPROVED');check(!executor.stopped(),'EMERGENCY_STOP');await observer.refresh();await observer.operational();executor.checkSnapshot(observer.current,{freshMs:300000});check(await ledger.fee()<=BigInt(campaign.max_fee_e8s),'FEE_LIMIT');observer.start();episode({kind:'start',campaign,approval,source_version:executor.sustained?RESERVOIR_POLICY_VERSION:POLICY_VERSION,reference:observer.current.reference});status('starting');
 if(executor.sustained){
  check(observer.current.world.version===13,'COMPETITIVE_RULES_REQUIRED');
  check(new Set(campaign.players.map(p=>p.strategy)).size===campaign.players.length &&
   campaign.players.every(p=>Object.hasOwn(RESERVOIR_PROFILES,p.strategy)), 'INDEPENDENT_PROFILES_REQUIRED');
 }else{
 // Historical four-player campaign only.
 const order=[campaign.bootstrap_player,...campaign.players.map(p=>p.alias).filter(a=>a!==campaign.bootstrap_player)];
 for(const alias of order){const p=campaign.players.find(p=>p.alias===alias);await observer.refresh();await observer.operational();if(observer.current.world.cannons.some(c=>c.account===p.account_identifier))continue;if(executor.rows().some(r=>r.player===alias))continue;executor.checkAdmission(observer.current);const angle={'b2z-agent-expander':0,'b2z-agent-defender':16384,'b2z-agent-raider':32768,'b2z-agent-adaptive':49152}[alias];await pay(p,{New:{angle,quantity:2,cell:null}},{policy:p.strategy,reason:'Bounded first join, two balls; canonical cardinal heading chosen before admission, no targeting of an outside player.'});}
 }
 while(!stop&&BigInt(Date.now())*1000000n<approval.expires_ns){
  if(existsSync(join(dir,'STOP'))){stop=true;break;}if(existsSync(join(dir,'RESTART'))){restart=true;break;}
  await observer.refresh({idle:!executor.rows().some(r=>!terminal.has(r.status)&&r.status!=='prepared')});await observer.operational();executor.checkSnapshot(observer.current,{freshMs:300000});recordOperational();state.cycles++;
  const continuous=continuousWitness();
  for(const row of executor.rows())if(needsOutcome(row,state,continuous))await finish(row);
  observePlay();
  // Reconciliation may add a receipt during HOLD. Keep its public
  // checkpoint and event proof even when no further turn will be taken.
  await archiveCombat();
  // Unsigned proposals expire even when protection prevents the next turn.
  if(executor.sustained)executor.expireUnsubmitted();
  if(existsSync(join(dir,'HOLD'))){
   status('operator-compute-hold');await sleep(observer.passiveCadence());continue;
  }
  const s=observer.current;save('latest-observation.json',observer.analysis({budgets:totals()}).observe_game({limit:16}));
  if(!s.operational?.run.running||!s.operational.run.pace?.admission_open||s.operational.source.last_error.length){status('game-admission-closed');await sleep(15000);continue;}
  if(executor.sustained){
   try{executor.checkSnapshot(s);executor.checkAdmission(s);}
   catch(error){
    if(!['AUTHORITY_NOT_SETTLED','STALE_SNAPSHOT','STALE_OPERATIONAL_SAMPLE','GAME_ADMISSION_CLOSED'].includes(error.message))throw error;
    status('awaiting-authority');await sleep(15000);continue;
   }
   const attempted=await competitiveStep();
   status('running');
   await sleep(attempted?1000:observer.passiveCadence());
   continue;
  }
  for(const player of campaign.players){if(stop||!executor.isApproved()||['HOLD','STOP','RESTART'].some(name=>existsSync(join(dir,name))))break;const now=Date.now();if(state.paused_players[player.alias]||now-(state.last_decision[player.alias]??0)<(campaign.decision_interval_seconds??60)*1000)continue;state.last_decision[player.alias]=now;
   const unresolved=executor.rows().some(r=>r.player===player.alias&&!terminal.has(r.status)&&!(r.status==='prepared'&&executor.row(r.id).immutable.expires_ns<BigInt(now)*1000000n));if(unresolved)continue;const budget=remaining(player.alias);if(budget<=BigInt(campaign.max_fee_e8s))continue;
   const board=observer.analysis({budget_e8s:budget}),options=actionOptions(board,player.account_identifier,{budgetE8s:budget,feeE8s:await ledger.fee(),max:5,headingOffset:state.heading_cursor?.[player.alias]??0,limits:{max_cannons_per_player:campaign.max_cannons_per_player,max_balls_per_player:campaign.max_balls_per_player,max_quantity:campaign.max_quantity,per_action_max_e8s:campaign.per_action_max_e8s,allowed_actions:campaign.allowed_actions,approved_accounts:campaign.players.map(p=>p.account_identifier)}});
   state.heading_cursor??={};state.heading_cursor[player.alias]=((state.heading_cursor[player.alias]??0)+1)%65536;
   const before=state.baselines[player.alias];
   const score=board.playerSummary(player.account_identifier).accrued_score;
   const history=state.histories[player.alias]??[];
   if(before){
    const delta=fractionSub(score,before.score);
    const elapsedLogicalTicks=board.snapshot.reference.logical_time-before.logical_time;
    history.push({
     policy:before.policy,
     reward:elapsedLogicalTicks>0n?Number(delta[0]*1000000n/(delta[1]*elapsedLogicalTicks))/1e6:0,
     comparison:'unmatched-observation',
     reward_units:'canonical area-time per logical tick; descriptive only, not causal policy reward',
     canonical_score_delta:delta,logical_from:before.logical_time,logical_to:board.snapshot.reference.logical_time
    });
   }
   if(history.length>64)history.shift();
   state.histories[player.alias]=history;
   const evaluation=consentEvaluation(await evaluateActions(board,player.account_identifier,{choices:options.candidates,horizon:8,maxCandidates:5,maxMs:process.env.B2Z_AGENT_NATIVE?5000:1500,maxWork:60000,budgetE8s:budget}),campaign.players.map(p=>p.account_identifier)),decision=decide(player.strategy,evaluation,{seed:state.cycles,ownHistory:history}),choice=options.candidates.find(c=>c.id===decision.candidate);state.baselines[player.alias]={score,logical_time:board.snapshot.reference.logical_time,policy:decision.delegate??decision.policy};episode({kind:'decision',player:player.alias,policy:player.strategy,version:POLICY_VERSION,reference:board.snapshot.reference,budget_e8s:budget,decision,options,forecasts:evaluation});
   if(choice&&!choice.action.Wait){try{await pay(player,choice.action,decision);}catch(e){episode({kind:'action_blocked',player:player.alias,error:e.message});if(executor.rows().some(r=>r.player===player.alias&&!terminal.has(r.status)&&r.status!=='prepared'))state.paused_players[player.alias]=e.message;}}
  }
  status('running');await sleep(5000);
 }
}
let resultStatus='stopped-safe';
try{
 observer.onQueryTimeout=event=>episode({kind:'query_timeout',...event});
 if(store){
  status('restoring');
  await observer.restoreFloor(store);
 }
 // An interrupted final stop can leave an unsigned reservation alongside
 // a submitted transfer. Reopen the same journal for closeout only.
 if(executor.sustained && (executor.stopped() || existsSync(join(dir,'STOP'))))stop=true;
 const expired=()=>executor.sustained && BigInt(Date.now())*1000000n>=approval.expires_ns;
 if(!stop && !expired()){
  try{await play();}
  catch(error){
   // A refresh, forecast or pre-dispatch check can cross the deadline.
   // Keep the executor's refusal and finish reconciliation under this lock.
   if(!expired() || !['PILOT_NOT_APPROVED','PROGRAMME_EXPIRED_OR_STOPPED',
     'CAMPAIGN_NOT_APPROVED','CAMPAIGN_STOPPED_OR_EXPIRED'].includes(error.message))throw error;
   episode({kind:'expiry_during_turn',error:error.message});
  }
 }
 if(restart && (!executor.isApproved() || executor.stopped() || existsSync(join(dir,'STOP'))))restart=false;
 let reconciliationPending=false;
 if(!restart){
  if(!executor.stopped() || (executor.sustained && executor.rows().some(r=>r.status==='prepared')))
   executor.emergency_stop();
  // Only the operator can confirm a distribution. Keep it visible even
  // when no player has submitted a gameplay action yet.
  if(executor.sustained)reconciliationPending=[...executor.allocations().values()].some(a=>!a.settled);
  // Reconcile only the original transfers. Leave any unresolved rows charged.
  for(const row of executor.rows()){
   // A sustained runner may have committed the receipt just before it stopped.
   // Recover unseen results locally without restarting play or requesting a witness.
   if(!needsOutcome(row,state,false))continue;
   const settled=terminal.has(row.status);
   if(settled && !executor.sustained)continue;
   const result=settled?executor.action_status(row.id):await executor.reconcile(row.id);
   if(executor.sustained && !terminal.has(result.status))reconciliationPending=true;
   episode({kind:'final_reconciliation',plan_id:row.id,outcome:result});
   if(executor.sustained && terminal.has(result.status))state.seen[row.id]=true;
  }
  await archiveCombat();
  observePlay(null,null,true);
 }
 const stage=restart?'restarting':reconciliationPending?'reconciliation-pending':stop?'stopped':'expired';
 status(stage);
 episode({kind:'end',stage,reason:restart?(stop?'supervisor hold':'controlled restart; same approval/budgets required'):stop?'stop requested':'campaign expiry',expenditure:totals(),aftermath:approval.aftermath});
 resultStatus=restart?'restart-ready':reconciliationPending?'reconciliation-pending':'complete';
}catch(e){status('failed-safe');episode({kind:'fatal',error:e.message,expenditure:totals()});console.error(e.message);process.exitCode=1;}finally{unbind();
 try{
  observer.stop();
  if(!restart)writeFileSync(join(browserDir,'..','browser-stop'),'stopped\n');
 }finally{observer.onQueryTimeout=previousTimeout;}
 console.log(stringify({status:resultStatus,directory:dir,aftermath:approval.aftermath}));}
} finally {
 try { executor?.close(); } finally { releaseRunner?.(); }
}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
const args=process.argv.slice(2),get=k=>{const i=args.indexOf(k);return i<0?null:args[i+1];};
if(args.includes('--help')||!args.length){console.log('B2Z pilot: --campaign public-policy.json --approval operator-approval.json --directory private-output --store private-mirror --browser-directory witness-output --enable-approved-mainnet --ack-player-plaintext-mainnet\nB2Z_PLAYER_DFX_ROOT supplies the protected player-only signer store. No campaign approval, fund transfer destination or controller command can be supplied by a policy.');process.exit(0);}
const campaign=parse(readFileSync(get('--campaign'),'utf8')),approval=parse(readFileSync(get('--approval'),'utf8')),dir=get('--directory'),browserDir=get('--browser-directory');check(dir&&browserDir&&get('--store'),'PRIVATE_OUTPUT_REQUIRED');mkdirSync(dir,{recursive:true,mode:0o700});mkdirSync(browserDir,{recursive:true,mode:0o700});
const observer=await VerifiedObserver.connect({policy:MAINNET,trackAccounts:campaign.players.map(p=>p.account_identifier)}),ledger=new DfxGameLedger({policy:{...MAINNET,recipient:campaign.recipient},players:campaign.players,identityRoot:process.env.B2Z_PLAYER_DFX_ROOT,allowMainnet:args.includes('--enable-approved-mainnet'),acknowledgePlaintextMainnet:args.includes('--ack-player-plaintext-mainnet')});
await runPilot({campaign,approval,dir,browserDir,observer,ledger,store:get('--store')});
}
