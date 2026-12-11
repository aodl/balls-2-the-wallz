import {emptyAuthorization,verifyAuthorizationReceipts,validateAuthorization} from '../../packages/kernels/b2z/delegation-v18.mjs';
import {authorizationV3FromV2,authorizePaymentV3,validateAuthorizationV3} from '../../packages/kernels/b2z/delegation-v20.mjs';
import {successorFormulaStart} from '../../packages/kernels/b2z/economy20.mjs';
import {migrateEconomy,validateEconomy,participatingPlayers,observeEconomy} from '../../packages/kernels/b2z/economy17.mjs';
import {reservoirSites,reservoirOccupancy,validateReservoirs,migrateReservoirEncoding} from '../../packages/protocol/reservoir.mjs';
import{validateDeflectorSnapshot,applyDeflectorBuilt,applyDeflectorOperation,applyDeflectorRemovals,matchesDeflectors}from'./model-deflector.mjs';
import {launchAnnotationValidator}from'./war-cry-events.mjs';
import {validateV6Snapshot,trackV6,applyV6Event,matchesV6,statsV6} from './model-v6.mjs';
/** B2Z-specific observer, not a simulator. Integer trajectories become floats ONLY for drawing. */
import {MILLION_IDENTITY,TORUS_IDENTITY,V3_IDENTITIES,PLAYABILITY_IDENTITY,ENTRY_IDENTITY,CLEARANCE_IDENTITY,WAR_CRY_IDENTITY,COMBINED_IDENTITY,DEFLECTOR_IDENTITY,CONTEXT_IDENTITY,SHOUT_IDENTITY,SPACING_IDENTITY,RESERVOIR_IDENTITY,ECONOMY_IDENTITY,DELEGATED_IDENTITY,COMPACT_RESERVOIR_IDENTITY,RECOVERY_IDENTITY,RULES20_IDENTITY,RULES21_IDENTITY} from './torus-identity.generated.mjs';
import {PlayoutClock} from '../../node_modules/@dtr/timeline-runtime/packages/client/playout.mjs';
import {decodeCanonical,encodeCanonical} from '../../node_modules/@dtr/timeline-runtime/packages/runtime/canonical.mjs';
import {sha256Web} from '../../node_modules/@dtr/timeline-runtime/packages/client/verification.mjs';
import {cmp, validRat, rat} from '../../packages/kernels/b2z/math.mjs';
import {projectAnimationEvents} from '../../packages/kernels/b2z/animation-projection.mjs';
import {accountColor} from './identity.mjs';
export const FORMAT='btz-animation-1';
const MAX_EVENTS=131072;
const identityMatches=(id,expected)=>Object.keys(expected).every(key=>id?.[key]===expected[key]);
const playabilityIdentity=(id,version=6)=>(version===13?[RULES21_IDENTITY]:version===12?[RULES20_IDENTITY]:version===11?[COMPACT_RESERVOIR_IDENTITY,RECOVERY_IDENTITY]:version===10?[DELEGATED_IDENTITY]:version===9?[ECONOMY_IDENTITY]:version===8?[RESERVOIR_IDENTITY]:version===7?[DEFLECTOR_IDENTITY,CONTEXT_IDENTITY,SHOUT_IDENTITY,SPACING_IDENTITY]:[PLAYABILITY_IDENTITY,ENTRY_IDENTITY,CLEARANCE_IDENTITY,WAR_CRY_IDENTITY,COMBINED_IDENTITY]).some(expected=>identityMatches(id,expected));
const contextIdentity=id=>identityMatches(id,CONTEXT_IDENTITY)||identityMatches(id,SHOUT_IDENTITY)||identityMatches(id,SPACING_IDENTITY)||identityMatches(id,RESERVOIR_IDENTITY)||identityMatches(id,ECONOMY_IDENTITY)||identityMatches(id,DELEGATED_IDENTITY)||identityMatches(id,COMPACT_RESERVOIR_IDENTITY)||identityMatches(id,RECOVERY_IDENTITY)||identityMatches(id,RULES20_IDENTITY)||identityMatches(id,RULES21_IDENTITY);
function verifyShoutTarget(model,annotation){
  const a=annotation;
  const target=a.kind==='cannon'?model.cannons.get(a.id):model.deflectors.get(a.id);
  const account=a.kind==='cannon'?target?.account:model.playability.players.find(p=>p.id===target?.owner)?.account;
  check(target?.cell===a.cell&&account===a.account,'action annotation funding and destination');
}

function check(ok,message){if(!ok)throw new Error('observer: '+message);}
function integer(n,max=4294967295){check(Number.isSafeInteger(n)&&n>=0&&n<=max,'integer bounds');return n;}
export function timeNumber(r){validRat(r);const n=Number(r[0])/Number(r[1]);check(Number.isFinite(n)&&n>=0&&n<=1e9,'time bounds');return n;}
const cellCount=w=>w.width*w.height;
const baseCell=(w,cell)=>Math.floor(Math.floor(cell/w.width)*w.ownership.source_height/w.height)*w.ownership.source_width+Math.floor((cell%w.width)*w.ownership.source_width/w.width);
function ownerAt(w,cell){
  if(w.version<5)return w.cells[cell];let low=0,high=w.ownership.overrides.length;
  while(low<high){const mid=(low+high)>>1;if(w.ownership.overrides[mid].start<=cell)low=mid+1;else high=mid;}
  return low&&cell<w.ownership.overrides[low-1].end?w.ownership.overrides[low-1].owner:w.ownership.base[baseCell(w,cell)];
}
function track(b,maxVelocity=4096){
  check(b&&typeof b==='object','ball');integer(b.id);integer(b.owner,65535);
  for(const k of ['vx','vy'])check(Number.isSafeInteger(b[k])&&Math.abs(b[k])<=maxVelocity,'velocity');
  for(const k of ['x0','y0'])check(typeof b[k]==='bigint'&&b[k]>=-100000000000000n&&b[k]<=100000000000000n,'intercept');
  return {id:b.id,owner:b.owner,x0:b.x0,y0:b.y0,vx:b.vx,vy:b.vy};
}
export function snapshot(bytes,identity){
  check(bytes instanceof Uint8Array&&bytes.length<=1048576,'snapshot bounds');
  const w=decodeCanonical(bytes);check([3,4,5,6,7,8,9,10,11,12,13].includes(w.version),'snapshot version');
  validateReservoirs(w);
  validateEconomy(w);
  if(w.version===11&&w.authorization?.version===3){validateAuthorizationV3(w.authorization);if(identity)check(identityMatches(identity,RECOVERY_IDENTITY),'recovery identity');}
  else if(w.version>=10&&w.version<=11)validateAuthorization(w.authorization);
  else if(w.version>=12)validateAuthorizationV3(w.authorization);
  else check(w.authorization===undefined,'authorization schema');
  if(w.version<7)check(w.deflectors===undefined&&w.next_deflector_id===undefined,'historical structure extension');
  check(Number.isInteger(w.width)&&w.width>=1&&w.width<=1000&&Number.isInteger(w.height)&&w.height>=1&&w.height<=1000,'dimensions');
  if(w.version<5)check(Array.isArray(w.cells)&&w.cells.length===cellCount(w)&&w.ownership===undefined,'cells');
  else {const o=w.ownership;check(w.width===1000&&w.height===1000&&w.cells===undefined&&o?.format==='scaled32-v1'&&o.source_width===32&&o.source_height===32&&Array.isArray(o.base)&&o.base.length===1024&&Array.isArray(o.overrides)&&Array.isArray(o.counts),'v5 ownership');const counts=new Map();for(let sy=0;sy<32;sy++)for(let sx=0;sx<32;sx++){const owner=o.base[sy*32+sx];integer(owner,w.version>=6?4294967294:65535);const width=Math.ceil((sx+1)*1000/32)-Math.ceil(sx*1000/32),height=Math.ceil((sy+1)*1000/32)-Math.ceil(sy*1000/32);if(owner)counts.set(owner,(counts.get(owner)??0)+width*height);}let end=0;for(const r of o.overrides){integer(r.start,cellCount(w)-1);integer(r.end,cellCount(w));integer(r.owner,w.version>=6?4294967294:65535);check(r.start<r.end&&r.start>=end,'v5 ownership ranges');end=r.end;for(let cell=r.start;cell<r.end;){const x=cell%w.width,y=Math.floor(cell/w.width),sx=Math.floor(x*32/w.width),sy=Math.floor(y*32/w.height),next=Math.min(r.end,(y+1)*w.width,cell+Math.ceil((sx+1)*w.width/32)-x),length=next-cell,base=o.base[sy*32+sx];if(base)counts.set(base,counts.get(base)-length);cell=next;}if(r.owner)counts.set(r.owner,(counts.get(r.owner)??0)+r.end-r.start);}const expected=[...counts].filter(([,cells])=>cells).sort((a,b)=>a[0]-b[0]);check(o.counts.length===expected.length&&o.counts.every((c,i)=>Number.isSafeInteger(c.owner)&&c.owner===expected[i][0]&&Number.isSafeInteger(c.cells)&&c.cells===expected[i][1]),'v5 ownership counts');}
  if(w.version>=6){timeNumber(w.time);validateV6Snapshot(w,ownerAt);if(w.version>=7)validateDeflectorSnapshot({playability:w.playability,cannons:new Map(w.cannons.map(c=>[c.id,c])),owner:n=>ownerAt(w,n),playerForTerritory:id=>id===0?0:w.playability.territories.find(r=>r.id===id)?.player},w);if(identity)check(playabilityIdentity(identity,w.version),'playability rules/config/schema identity');return w;}
  check(Array.isArray(w.cannons)&&w.cannons.length<=32&&Array.isArray(w.balls)&&w.balls.length<=64,'entity bounds');
  check(Array.isArray(w.pending)&&w.pending.length<=64,'pending bounds');timeNumber(w.time);
  const ids=new Set(),anchors=new Set();
  for(const c of w.cannons){integer(c.id,65535);integer(c.cell,cellCount(w)-1);
    if(c.heading!==undefined){check(w.version>=4,'legacy heading');integer(c.heading,65535);}
    check(c.id!==0&&!ids.has(c.id)&&!anchors.has(c.cell)&&ownerAt(w,c.cell)===c.id,'cannon identity');ids.add(c.id);anchors.add(c.cell);}
  const represented=w.version===5?[...w.ownership.base,...w.ownership.overrides.map(r=>r.owner)]:w.cells;represented.forEach(id=>check(id===0||ids.has(id),'cell owner'));
  const balls=new Set();for(const b of w.balls){track(b,w.version===5?65536:4096);check(ids.has(b.owner)&&!balls.has(b.id)&&ownerAt(w,b.cell)===b.owner,'ball identity');balls.add(b.id);}
  if(w.version===3&&identity)check(V3_IDENTITIES.some(known=>Object.keys(known).every(k=>identity[k]===known[k])),'v3 rules/config/schema identity');
  if(w.version===4&&identity)check(Object.keys(TORUS_IDENTITY).every(k=>identity[k]===TORUS_IDENTITY[k]),'torus rules/config/schema identity');
  if(w.version===5&&identity)check(Object.keys(MILLION_IDENTITY).every(k=>identity[k]===MILLION_IDENTITY[k]),'million rules/config/schema identity');
  return w;
}
/** Mutable presentation state. No ledger account/price/scoring decisions are made here. */
export class B2zView {
  constructor(w,contextStructures=false){
    this.contextStructures=contextStructures;
    this.torus=w.version>=4;this.version=w.version;this.width=w.width;this.height=w.height;this.cells=w.version<5?[...w.cells]:null;
    this.ownership=w.version>=5?structuredClone(w.ownership):null;this.territoryRevision=0;
    this.cannons=new Map(w.cannons.map(c=>[c.id,{...c}]));
    this.balls=new Map(w.balls.map(b=>[b.id,w.version>=6?trackV6(b,w.version>=7):track(b,w.version===5?65536:4096)]));
    if(w.version>=6){this.playability=structuredClone(w.playability);this.logicalTime=timeNumber(w.time);}
    if(w.version>=7){this.motionKnots=new Map();this.deflectors=new Map(w.deflectors.map(d=>[d.id,structuredClone(d)]));this.next_deflector_id=w.next_deflector_id;validateDeflectorSnapshot(this,w);}
    if(w.version>=8){this.reservoirs=new Set(reservoirSites(reservoirOccupancy(w)));this.reservoirRevision=0;}
    if(w.version>=9){this.economy=structuredClone(w.economy);this.startingPopulation=participatingPlayers(w);}
    this.pending=new Map(w.pending.map(p=>[p.id,structuredClone(p)]));
    this.effects=[];this.lastEvent='Waiting for verified playback';
  }
  color(id){const c=this.cannons.get(id);return c?accountColor(c.account):'#30415b';}
  playerForCannon(id){return this.version>=6?this.playability.lifecycle.find(l=>l.cannon===id)?.player:id;}
  playerForTerritory(id){return this.version>=6?(id===0?0:this.playability.territories.find(r=>r.id===id)?.player):id;}
  playerColor(id){const p=this.playability?.players.find(p=>p.id===id);return p?accountColor(p.account):this.version>=6?'#30415b':this.color(id);}
  ballColor(id){return this.version>=6?this.playerColor(id):this.color(id);}
  territoryColor(id){return this.version>=6?this.playerColor(this.playerForTerritory(id)):this.color(id);}
  entityKey(){const metadata=this.version>=6?this.playability.players.map(p=>`${p.id}:${p.account}`).join('|')+';'+this.playability.territories.map(r=>`${r.id}:${r.player}`).join('|'):'';return metadata+';'+ [...this.cannons.values()].map(c=>`${c.id}:${c.account}:${c.cell}`).join('|');}
  /** Carry only ephemeral effects/status across chained segments; never game state. */
  continuePresentation(previous,time){
    if(!previous||previous===this)return;
    this.effects=previous.effects.filter(e=>time-e.t<.9&&time>=e.t).map(e=>({...e})).slice(-64);
    this.lastEvent=previous.lastEvent;
  }
  cell(n){integer(n,this.width*this.height-1);return n;}
  owner(n){this.cell(n);return ownerAt(this,n);}
  setRange(start,end,previous,owner){
    this.territoryRevision++;
    if(this.version<5){for(let cell=start;cell<end;cell++){check(this.cells[cell]===previous,'territory predecessor');this.cells[cell]=owner;}return;}
    check(start<end&&start>=0&&end<=this.width*this.height,'territory range');const next=[];
    for(const r of this.ownership.overrides){if(r.end<=start||r.start>=end){next.push({...r});continue;}if(r.start<start)next.push({start:r.start,end:start,owner:r.owner});if(r.end>end)next.push({start:end,end:r.end,owner:r.owner});}
    if(end!==start+1||this.ownership.base[baseCell(this,start)]!==owner)next.push({start,end,owner});next.sort((a,b)=>a.start-b.start);this.ownership.overrides=[];
    for(const r of next){const last=this.ownership.overrides.at(-1);if(last&&last.end===r.start&&last.owner===r.owner)last.end=r.end;else this.ownership.overrides.push(r);}
    const adjust=(id,delta)=>{if(!id)return;const at=this.ownership.counts.findIndex(c=>c.owner>=id);if(at>=0&&this.ownership.counts[at].owner===id){const cells=this.ownership.counts[at].cells+delta;check(cells>=0,'territory count');if(cells)this.ownership.counts[at].cells=cells;else this.ownership.counts.splice(at,1);}else{check(delta>0,'territory count');this.ownership.counts.splice(at<0?this.ownership.counts.length:at,0,{owner:id,cells:delta});}};
    adjust(previous,start-end);adjust(owner,end-start);
  }
  setOwner(cell,owner){const previous=this.owner(cell);this.setRange(cell,cell+1,previous,owner);}
  clearOwner(owner){this.territoryRevision++;if(this.version<5){for(let cell=0;cell<this.cells.length;cell++)if(this.cells[cell]===owner)this.cells[cell]=0;return;}for(let at=0;at<this.ownership.base.length;at++)if(this.ownership.base[at]===owner)this.ownership.base[at]=0;for(const r of this.ownership.overrides)if(r.owner===owner)r.owner=0;this.ownership.counts=this.ownership.counts.filter(c=>c.owner!==owner);}
  *ownershipRects(){
    if(this.version<5){for(let y=0;y<this.height;y++)for(let x=0;x<this.width;x++)yield{x,y,width:1,height:1,owner:this.cells[y*this.width+x]};return;}
    for(let sy=0;sy<32;sy++)for(let sx=0;sx<32;sx++){const x=Math.ceil(sx*this.width/32),y=Math.ceil(sy*this.height/32);yield{x,y,width:Math.ceil((sx+1)*this.width/32)-x,height:Math.ceil((sy+1)*this.height/32)-y,owner:this.ownership.base[sy*32+sx]};}
    for(const r of this.ownership.overrides)for(let cell=r.start;cell<r.end;){const y=Math.floor(cell/this.width),end=Math.min(r.end,(y+1)*this.width);yield{x:cell%this.width,y,width:end-cell,height:1,owner:r.owner};cell=end;}
  }
  claimedCells(){return this.version>=5?this.ownership.counts.reduce((n,c)=>n+c.cells,0):this.cells.filter(owner=>owner!==0).length;}
  removeBalls(ids){for(const id of ids){this.balls.delete(id);this.motionKnots?.delete(id);for(const [key,p] of this.pending)if(p.ball===id)this.pending.delete(key);}}
  apply(e){
    const t=timeNumber(e.time);this.lastEvent=e.kind.replaceAll('_',' ');
    if(e.kind==='economy_snapshot'){
      check(this.version>=9&&e.snapshot?.population===this.startingPopulation,'economy snapshot population');
      this.economy.snapshots.push(structuredClone(e.snapshot));
      return;
    }
    if(e.kind==='reservoir_built'){
      check(this.version>=8,'reservoir event requires Rules16 or later');
      const cell=this.cell(e.cell);
      check(!this.reservoirs.has(cell)&&this.owner(cell)!==0&&![...this.cannons.values(),...this.deflectors.values()].some(s=>s.cell===cell),'reservoir admission event');
      this.reservoirs.add(cell);this.reservoirRevision++;return;
    }
    if(applyDeflectorBuilt(this,e)||applyDeflectorOperation(this,e))return;
    if(this.version>=6){if(applyV6Event(this,e)){applyDeflectorRemovals(this,e);if(e.launch_annotation){const id=typeof e.cannon==='object'?e.cannon.id:e.cannon;check(this.cannons.get(id)?.account===e.launch_annotation.account,'launch annotation funding account');}this.effects=this.effects.filter(x=>t-x.t<2).slice(-64);return;}check(['trajectory','cannon_moved','strike_armed','strike_cancelled'].includes(e.kind),'unsupported v6 event');}
    if(e.kind==='trajectory'){
      check(this.balls.has(e.ball.id),'unknown trajectory');const b=this.version>=6?trackV6(e.ball,this.version>=7):track(e.ball,this.version===5?65536:4096);
      const previous=this.balls.get(b.id);check(previous.owner===b.owner,'trajectory owner');
      if(this.version>=7&&(previous.vx!==b.vx||previous.vy!==b.vy)){
        const[n,d]=e.time,den=previous.den,divisor=d*den*1024n;
        const x=Number(previous.x0*d+BigInt(previous.vx)*n*den)/Number(divisor),y=Number(previous.y0*d+BigInt(previous.vy)*n*den)/Number(divisor);
        const points=this.motionKnots.get(b.id)??[];points.push({time:t,x,y});if(points.length>64)points.shift();this.motionKnots.set(b.id,points);
      }
      this.balls.set(b.id,b);
    }else if(e.kind==='ball_spawned'){
      const b=track(e.ball,this.version===5?65536:4096);check(!this.balls.has(b.id)&&this.cannons.has(b.owner),'spawned ball');this.balls.set(b.id,b);if(this.torus){integer(e.heading,65535);this.cannons.get(b.owner).heading=e.heading;}
    }else if(e.kind==='cannon_spawned'){
      const c=e.cannon;integer(c.id,65535);this.cell(c.cell);check(!this.cannons.has(c.id),'duplicate cannon');
      check(Array.isArray(e.patch)&&e.patch.length===9,'spawn patch');for(const n of e.patch)this.setOwner(this.cell(n),c.id);
      const b=track(e.ball,this.version===5?65536:4096);check(b.owner===c.id&&!this.balls.has(b.id),'initial ball');
      this.cannons.set(c.id,{...c});this.balls.set(b.id,b);this.effects.push({kind:'spawn',cell:c.cell,t,owner:c.id});
    }else if(e.kind==='cannon_moved'){
      check(this.cannons.has(e.cannon),'moved cannon');this.cannons.get(e.cannon).cell=this.cell(e.after);
    }else if(e.kind==='strike_armed'){
      const p=e.strike;this.cell(p.from);this.cell(p.to);timeNumber(p.deadline);this.pending.set(p.id,structuredClone(p));
    }else if(e.kind==='strike_cancelled')this.pending.delete(e.strike);
    else if(e.kind==='annihilation'){
      check(Array.isArray(e.pairs)&&e.pairs.length<=64,'annihilation pairs');
      for(const pair of e.pairs){check(Array.isArray(pair)&&pair.length===2,'pair');
        for(const id of pair){const b=this.balls.get(id);if(b)this.effects.push({kind:'burst',x:(Number(b.x0)+b.vx*t)/1024,y:(Number(b.y0)+b.vy*t)/1024,t,owner:b.owner});}
        this.removeBalls(pair);
      }
    }else if(e.kind==='capture'||e.kind==='annihilation_cleanup'){
      const changes=this.version===5?e.cell_ranges:e.cells;check(Array.isArray(changes)&&changes.length<=(this.version===5?131072:1024)&&Array.isArray(e.destroyed_balls)&&e.destroyed_balls.length<=64
        &&Array.isArray(e.eliminated_cannons)&&e.eliminated_cannons.length<=32,'topology event');
      if(e.kind==='capture'){
        check(this.cannons.has(e.attacker),'capture attacker');if(this.version===5){let end=0;for(const range of changes){check(Array.isArray(range)&&range.length===2,'capture range');const [start,next]=range;this.cell(start);integer(next,this.width*this.height);check(start<next&&start>=end,'capture range');const previous=this.owner(start);this.setRange(start,next,previous,e.attacker);end=next;}}else for(const n of changes)this.cells[this.cell(n)]=e.attacker;
        this.effects.push({kind:'capture',cell:this.cell(e.target),t,owner:e.attacker});
      }
      this.removeBalls(e.destroyed_balls);
      const gone=new Set(e.eliminated_cannons);for(const id of gone)this.clearOwner(id);
      for(const id of gone)this.cannons.delete(id);if(e.strike!==undefined)this.pending.delete(e.strike);
    }else throw new Error('observer: unsupported event '+String(e.kind));
    // Visual effects are bounded and ephemeral, never consensus state.
    this.effects=this.effects.filter(x=>t-x.t<2).slice(-64);
  }
  matches(w){
    const same=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
    const ownershipSame=()=>{const a=encodeCanonical(this.ownership),b=encodeCanonical(w.ownership);return a.length===b.length&&a.every((v,i)=>v===b[i]);};
    check(this.width===w.width&&this.height===w.height&&(this.version>=5?ownershipSame():same(this.cells,w.cells)),'final territory mismatch');
    check(this.cannons.size===w.cannons.length&&w.cannons.every(c=>this.cannons.get(c.id)?.cell===c.cell&&this.cannons.get(c.id)?.heading===c.heading),'final cannon mismatch');
    check(this.balls.size===w.balls.length&&w.balls.every(b=>{const a=this.balls.get(b.id);return a&&['owner','x0','y0','vx','vy',...(w.version>=7?['den']:[])].every(k=>a[k]===b[k])&&(w.version<7||sameCanonical(a.deflector_rearm??null,b.deflector_rearm??null));}),'final trajectory mismatch');
    if(this.version>=6){check(w.cannons.every(c=>this.cannons.get(c.id)?.account===c.account),'final funding account mismatch');matchesV6(this,w);if(w.version>=7)matchesDeflectors(this,w);}
    if(w.version>=8){
      let count=0;
      for(const cell of reservoirSites(reservoirOccupancy(w))){check(this.reservoirs.has(cell),'final reservoir occupancy');count++;}
      check(this.reservoirs.size===count,'final reservoir count');
    }
    if(w.version>=9)check(sameCanonical(this.economy,w.economy),'final pricing schedule mismatch');
    return true;
  }
  stats(){if(this.version>=6)return statsV6(this);const counts=this.version===5?new Map(this.ownership.counts.map(c=>[c.owner,c.cells])):null;return [...this.cannons.values()].map(c=>({id:c.id,area:counts?.get(c.id)??this.cells.filter(n=>n===c.id).length,
    balls:[...this.balls.values()].filter(b=>b.owner===c.id).length})).sort((a,b)=>b.area-a.area||a.id-b.id);}
}
/** Integrity links + exact ordering + end-state visual conformance BEFORE buffer admission.
 * Endpoint equality is not a proof that intermediate game rules were executed correctly.
 */
function terminalElapsedEvent(event,events,version,end){
  if(version<6||cmp(event.time,end)!==0)return false;
  const last=events.at(-1);
  return event===last&&event.kind==='lifecycle_time'||
    event===events.at(-2)&&event.kind==='economy_snapshot'&&last?.kind==='lifecycle_time';
}
export async function prepareSegment(initialBytes,finalBytes,renderBytes,publication){
  check(renderBytes instanceof Uint8Array&&renderBytes.length<=1048576,'animation bounds');
  check(await sha256Web(renderBytes)===publication.artifacts.find(a=>a.kind==='render')?.sha256,'animation artifact hash');
  const initial=snapshot(initialBytes),final=snapshot(finalBytes),p=decodeCanonical(renderBytes),h=publication.head,s=h.seal;
  check(s&&p.version===1&&p.format===FORMAT&&publication.render_format===FORMAT,'animation version');
  check(p.initial_state_hash===await sha256Web(initialBytes)&&p.initial_state_hash===s.previous_state,'animation predecessor');
  check(await sha256Web(finalBytes)===h.state_hash,'final snapshot hash');
  check(p.source_events_hash===publication.artifacts.find(a=>a.kind==='events')?.sha256,'animation audit binding');
  check(Array.isArray(p.events)&&p.events.length<=MAX_EVENTS&&Array.isArray(p.receipts)&&p.receipts.length<=4096,'animation structure');
  check(cmp(initial.time,rat(s.logical_start))===0&&cmp(final.time,rat(s.logical_end))===0,'snapshot timeline');
  if(initial.version===4||final.version===4)check(initial.version===4&&final.version===4&&Object.keys(TORUS_IDENTITY).every(k=>publication.identity?.[k]===TORUS_IDENTITY[k]),'torus rules/config/schema identity');
  if(initial.version===5||final.version===5)check(initial.version===5&&final.version===5&&Object.keys(MILLION_IDENTITY).every(k=>publication.identity?.[k]===MILLION_IDENTITY[k]),'million rules/config/schema identity');
  if(initial.version>=6||final.version>=6)check(initial.version>=6&&final.version===initial.version&&playabilityIdentity(publication.identity,initial.version),'playability rules/config/schema identity');
  if(initial.version>=10)verifyAuthorizationReceipts(initial,final,p.receipts,s,initial.authorization?.version===3?authorizePaymentV3:undefined);
  const validateAnnotation=launchAnnotationValidator(p.receipts,publication.identity);
  const contextStructures=contextIdentity(publication.identity),model=new B2zView(initial,contextStructures);let prior=initial.time,seq=-1;
  for(const e of p.events){
    timeNumber(e.time);check(Number.isSafeInteger(e.sequence)&&e.sequence>seq&&cmp(e.time,prior)>=0&&(cmp(e.time,final.time)<0||terminalElapsedEvent(e,p.events,initial.version,final.time)),'animation event order/range');
    seq=e.sequence;prior=e.time;validateAnnotation(e);model.apply(e);if(e.action_annotation)verifyShoutTarget(model,e.action_annotation);
  }
  model.matches(final);
  return {start:Number(s.logical_start),end:Number(s.logical_end),initial,final,events:p.events,receipts:p.receipts,contextStructures,
    bytes:initialBytes.length+finalBytes.length+renderBytes.length};
}
/** The native host intentionally publishes no render artifact. Derive the
 * existing compact presentation from its authenticated predecessor and audit
 * events, then apply the same endpoint validation as recorded playback. */
export async function prepareDerivedSegment(initialBytes,finalBytes,eventBytes,publication){
  check([6,7,8,9,10].includes(publication.version)&&publication.render_format===null&&!publication.artifacts.some(a=>a.kind==='render'),'native publication shape');
  const events=publication.artifacts.find(a=>a.kind==='events');
  check(events&&await sha256Web(eventBytes)===events.sha256,'authenticated audit artifact');
  const initial=snapshot(initialBytes),final=snapshot(finalBytes),projected=projectAnimationEvents(initial,eventBytes),h=publication.head,s=h.seal;
  const p={version:1,format:FORMAT,initial_state_hash:await sha256Web(initialBytes),source_events_hash:await sha256Web(eventBytes),
    receipts:projected.receipts,events:projected.events};
  check(s&&p.version===1&&p.format===FORMAT,'derived animation version');
  check(p.initial_state_hash===await sha256Web(initialBytes)&&p.initial_state_hash===s.previous_state,'derived animation predecessor');
  check(await sha256Web(finalBytes)===h.state_hash,'derived final snapshot hash');
  check(p.source_events_hash===events.sha256,'derived audit binding');
  check(Array.isArray(p.events)&&p.events.length<=MAX_EVENTS&&Array.isArray(p.receipts)&&p.receipts.length<=4096,'derived animation structure');
  check(cmp(initial.time,rat(s.logical_start))===0&&cmp(final.time,rat(s.logical_end))===0,'derived snapshot timeline');
  if(initial.version===4||final.version===4)check(initial.version===4&&final.version===4&&Object.keys(TORUS_IDENTITY).every(k=>publication.identity?.[k]===TORUS_IDENTITY[k]),'torus rules/config/schema identity');
  if(initial.version===5||final.version===5)check(initial.version===5&&final.version===5&&Object.keys(MILLION_IDENTITY).every(k=>publication.identity?.[k]===MILLION_IDENTITY[k]),'million rules/config/schema identity');
  if(initial.version>=6||final.version>=6)check(initial.version>=6&&final.version===initial.version&&playabilityIdentity(publication.identity,initial.version),'playability rules/config/schema identity');
  if(initial.version>=10)verifyAuthorizationReceipts(initial,final,p.receipts,s,initial.authorization?.version===3?authorizePaymentV3:undefined);
  const validateAnnotation=launchAnnotationValidator(p.receipts,publication.identity);
  const contextStructures=contextIdentity(publication.identity),model=new B2zView(initial,contextStructures);let prior=initial.time,seq=-1;
  for(const e of p.events){
    timeNumber(e.time);check(Number.isSafeInteger(e.sequence)&&e.sequence>seq&&cmp(e.time,prior)>=0&&(cmp(e.time,final.time)<0||terminalElapsedEvent(e,p.events,initial.version,final.time)),'derived animation event order/range');
    seq=e.sequence;prior=e.time;validateAnnotation(e);model.apply(e);if(e.action_annotation)verifyShoutTarget(model,e.action_annotation);
  }
  model.matches(final);
  return {start:Number(s.logical_start),end:Number(s.logical_end),initial,final,events:p.events,receipts:p.receipts,contextStructures,
    bytes:initialBytes.length+finalBytes.length+eventBytes.length};
}
export class SegmentPlayer {
  constructor(segment,provenance=null){this.segment=segment;this.provenance=provenance;this.view=new B2zView(segment.initial,segment.contextStructures);this.index=0;this.time=segment.start;}
  advance(time,collector=null,displayed=null){
    check(Number.isFinite(time)&&time>=this.time&&time<=this.segment.end,'playhead bounds');this.time=time;
    if(this.view.version>=6)this.view.logicalTime=time;
    let due=this.index;if(collector?.enabled){let lo=this.index,hi=this.segment.events.length;while(lo<hi){const mid=(lo+hi)>>>1;if(timeNumber(this.segment.events[mid].time)<=time)lo=mid+1;else hi=mid;}due=lo;}
    const first=this.index;
    while(this.index<this.segment.events.length&&timeNumber(this.segment.events[this.index].time)<=time){
      const e=this.segment.events[this.index++];let cue=null;
      if(collector?.enabled)try{cue=collector.prepare(e,this.view,this.provenance,this.index-first-1,due-first);}catch{try{collector.fail?.();}catch{}collector=null;}
      this.view.apply(e); // Never swallow an actual model/validation failure.
      if(displayed&&(e.launch_annotation||e.action_annotation))displayed(e,this.view,this.provenance);
      if(cue)try{collector.accept(cue);}catch{try{collector.fail?.();}catch{}collector=null;}
    }
    if(this.view.version>=6)this.view.logicalTime=time;
    return this.view;
  }
}

/** Drain only verified data when production idles or an operator pauses it. */
export function prepareIdlePlayout(session,idle){
  const {playhead:start,available:end}=session.clock;
  if(session.operational?.run.running===false)session.productionPaused=true;
  else if(session.productionPaused&&session.operational?.run.running===true){
    // A known operator pause can exhaust all verified data. Resume with the
    // ordinary startup buffer, rather than repeatedly starting at the low mark.
    session.clock=new PlayoutClock({start,...liveSessionBufferPolicy(session),max_frame_delta:1});
    if(end>start)session.clock.append(start,end);
    session.productionPaused=false;session.idleDrain=false;
  }
  const finite=idle||session.productionPaused;
  if(finite&&!session.idleDrain&&end>start){
    const target=Math.min(.25,(end-start)/2);
    session.clock=new PlayoutClock({start,target,low:target/2,max_frame_delta:.25});
    session.clock.append(start,end);session.idleDrain=true;
  }else if(!finite&&session.idleDrain){
    session.clock=new PlayoutClock({start,...liveSessionBufferPolicy(session),max_frame_delta:1});
    if(end>start)session.clock.append(start,end);session.idleDrain=false;
  }
}

/** Shared operational speed is presentation input only; the verified clock remains the ceiling. */
export function nominalPace(status){
 const p=status?.run.pace;if(!p)return .5;
 const modes=['Normal','Cruise','Economy','Steady','Conserve','Survival','Lifeline','Trickle','ReserveProtection','Legacy'];
 const milli=p.supported_milli??p.nominal_milli;
 if(!modes.includes(p.mode)||!Number.isInteger(p.nominal_milli)||p.nominal_milli<0||p.nominal_milli>1000||!Number.isInteger(milli)||milli<0||milli>p.nominal_milli)return .25;
 return milli/1000;
}
export function approachPace(current,target,seconds){return current+Math.max(-.25*seconds,Math.min(.25*seconds,target-current));}
/** Tier changes cannot replay a retained slow interval at a stale faster rate. */
export function approachPresentationPace(current,target,nominal,seconds){if(!(nominal>0))return 0;return Math.max(.5*nominal,Math.min(1.5*nominal,approachPace(current,target,seconds)));}


/** One publication plus sixteen wall seconds of delivery jitter at faster rates,
 * eight at slow rates, expressed in ticks.
 * Slow modes publish one-tick segments, allowing one complete low-rate interval to start without an extra publication. */
export const LIVE_BUFFER_LIMITS=Object.freeze({segments:24,bytes:8*1024*1024});
export function publicationTicks(status){const raw=Number(status?.run.publication_ticks??status?.run.segment_ticks??2);return Number.isInteger(raw)&&raw>=1&&raw<=64?raw:2;}
export function liveBufferPolicy(status,largestSegmentBytes=0,bufferAtCapacity=Infinity){
 const pace=nominalPace(status),ticks=publicationTicks(status);
 const byteSlots=largestSegmentBytes>0?Math.floor(LIVE_BUFFER_LIMITS.bytes/largestSegmentBytes):LIVE_BUFFER_LIMITS.segments;
 const slots=Math.max(1,Math.min(LIVE_BUFFER_LIMITS.segments,byteSlots));
 // Reserve a quarter of the feasible queue for delivery jitter. A single
 // maximum-size segment can start by itself rather than wait for a second.
 const usable=Math.max(1,slots-Math.max(1,Math.ceil(slots/4)));
 const target=Math.min(pace<.5?ticks:ticks+16*pace,usable*ticks,bufferAtCapacity>0?bufferAtCapacity:Infinity);
 return {target,low:Math.min(target/2,Math.max(.01,pace))};
}


/** A partial head segment still occupies bytes/one slot after an operator pause.
 * If no successor can fit, resume from that verified remainder instead of
 * waiting for bytes which cannot be admitted until playout resumes. */
export function liveSessionBufferPolicy(session){
 const full=(session.queue?.length??0)>=LIVE_BUFFER_LIMITS.segments||
   (session.bytes??0)+(session.largestSegmentBytes??0)>LIVE_BUFFER_LIMITS.bytes;
 return liveBufferPolicy(session.operational??session.lastPaceStatus,session.largestSegmentBytes,full?session.clock.state().buffer:Infinity);
}

const sameCanonical=(a,b)=>{const x=encodeCanonical(a),y=encodeCanonical(b);return x.length===y.length&&x.every((v,i)=>v===y[i]);};
/** Zero-time authenticated boundary. The caller still verifies the IC certificate
 * and ordered publication chain; these checks bind application context/content. */
export async function prepareCheckpoint(initialBytes,artifacts,publication,prior){
  check([7,8,9,10].includes(publication.version)&&publication.head.seal===null&&publication.epoch,'checkpoint publication');
  const initial=snapshot(initialBytes,prior.identity),final=snapshot(artifacts.state,publication.identity),at=timeNumber(initial.time);
  check(await sha256Web(initialBytes)===prior.head.state_hash,'checkpoint predecessor state binding');
  check(cmp(initial.time,final.time)===0&&cmp(initial.time,[BigInt(prior.head.logical_end),1n])===0&&BigInt(publication.head.logical_end)===BigInt(prior.head.logical_end),'checkpoint logical boundary');
  check(publication.identity.source_id===prior.identity.source_id,'checkpoint source identity');
  for(const kind of ['state','events','scores'])check(await sha256Web(artifacts[kind])===publication.artifacts.find(a=>a.kind===kind)?.sha256,'checkpoint '+kind+' integrity');
  check(await sha256Web(artifacts.state)===publication.head.state_hash,'checkpoint state binding');
  const events=decodeCanonical(artifacts.events),scores=decodeCanonical(artifacts.scores);
  check(events.version===final.version&&Array.isArray(events.receipts)&&events.receipts.length===0&&Array.isArray(events.events),'checkpoint events');
  check(events.events.every((e,i)=>e.sequence===i&&cmp(e.time,initial.time)===0),'checkpoint event ordering');
  check(scores.version===final.version&&Array.isArray(scores.area_time)&&scores.area_time.length===0,'checkpoint scores');
  const context=events.events[0]?.context;
  const kind=events.events[0]?.kind;
  if(kind==='authorization_recovery_activated'){
    check(initial.version===11&&final.version===11&&publication.version===10&&publication.epoch.version===4&&events.events.length===1,'Rules19 recovery checkpoint format');
    check(identityMatches(prior.identity,COMPACT_RESERVOIR_IDENTITY)&&identityMatches(publication.identity,RECOVERY_IDENTITY),'Rules19 recovery exact identities');
    const obligation=publication.epoch.recovery;
    check(obligation&&context&&context.version===17&&context.migration==='B2Z_RULES_19_AUTH_RECOVERY_01'&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash,'Rules19 recovery authenticated context');
    check(context.previous_manifest===prior.head.manifest_hash&&context.previous_state===prior.head.state_hash&&context.new_state===publication.head.state_hash&&sameCanonical(context.old_identity,prior.identity)&&sameCanonical(context.new_identity,publication.identity),'Rules19 recovery predecessor and successor');
    check(context.retired_source_cursor===prior.head.source_to_exclusive&&context.retired_source_cursor===publication.epoch.source_cursor&&context.admitted_source_cursor===obligation.admitted_cursor&&context.admitted_source_anchor===obligation.admitted_anchor&&context.pending_count===obligation.pending_count&&context.pending_root===obligation.pending_root&&context.reserved_stage_hash===(obligation.reserved_stage_hash??null)&&((obligation.version===2&&context.reserved_seal===null)||(obligation.version===1&&sameCanonical(context.reserved_seal,obligation.reserved_seal))),'Rules19 recovery ordered input obligations');
    check(typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=context.admitted_source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover,'Rules19 recovery source fence');
    check(context.source?.memo_adapter_version===12&&context.source?.recipient===initial.authorization.recipient,'Rules19 recovery source configuration');
    const projected=structuredClone(initial);projected.authorization=authorizationV3FromV2(projected.authorization);
    check(sameCanonical(projected,final),'Rules19 recovery changes authorization representation only');
  } else if (kind === 'rules21_activated') {
    check(initial.version === 12 && final.version === 13 && publication.version === 8 &&
      publication.epoch.version === 2 && events.events.length === 1, 'Rules21 checkpoint format');
    check(identityMatches(prior.identity, RULES20_IDENTITY) &&
      identityMatches(publication.identity, RULES21_IDENTITY), 'Rules21 exact identities');
    const expected = {
      version:18, migration:'B2Z_RULES_21', old_identity:prior.identity, new_identity:publication.identity,
      previous_state:prior.head.state_hash, new_state:publication.head.state_hash, logical_boundary:initial.time,
      source_cursor:prior.head.source_to_exclusive, ledger_cutover:context?.ledger_cutover,
      account_history_complete_through:context?.ledger_cutover, index_synced:context?.index_synced,
      source_anchor:prior.head.seal?.source_anchor ?? prior.epoch?.source_anchor,
      memo_adapter_before:12, memo_adapter_after:12,
    };
    check(context && await sha256Web(encodeCanonical(context)) === publication.epoch.metadata_hash &&
      typeof context.ledger_cutover === 'bigint' && context.ledger_cutover >= expected.source_cursor &&
      typeof context.index_synced === 'bigint' && context.index_synced >= context.ledger_cutover &&
      expected.source_cursor === publication.epoch.source_cursor &&
      expected.source_anchor === publication.epoch.source_anchor && sameCanonical(context, expected),
      'Rules21 checkpoint source commitment');
    check(sameCanonical(final, {...initial, version:13}), 'Rules21 checkpoint preserved world');
  }else if(kind==='rules20_activated'){
    check(initial.version===11&&final.version===12&&publication.version===8&&publication.epoch.version===2&&events.events.length===1,'Rules20 checkpoint format');
    check((identityMatches(prior.identity,COMPACT_RESERVOIR_IDENTITY)||identityMatches(prior.identity,RECOVERY_IDENTITY))&&identityMatches(publication.identity,RULES20_IDENTITY),'Rules20 exact identities');
    const expected={version:16,migration:'B2Z_RULES_20',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context?.ledger_cutover,account_history_complete_through:context?.ledger_cutover,index_synced:context?.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:12,memo_adapter_after:12,activation_observed_ns:context?.activation_observed_ns};
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash&&typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'Rules20 checkpoint source commitment');
    // Keep the checkpoint projection browser-safe. The authoritative world module
    // uses Node crypto and cannot enter the embedded frontend dependency graph.
    const projected=structuredClone(initial);
    if(projected.authorization.version===2)projected.authorization=authorizationV3FromV2(projected.authorization);
    projected.economy_formula_start_ns=successorFormulaStart(projected.playability.elapsed_ns,context.activation_observed_ns);
    projected.version=12;
    check(sameCanonical(final,projected),'Rules20 checkpoint preserved world');
  }else if(kind==='reservoir_encoding_compacted'){
    check(initial.version===10&&final.version===11&&publication.version===8&&publication.epoch.version===2&&events.events.length===1,'compact Reservoir checkpoint format');
    check(identityMatches(prior.identity,DELEGATED_IDENTITY)&&identityMatches(publication.identity,COMPACT_RESERVOIR_IDENTITY),'compact Reservoir exact identities');
    const expected={version:15,migration:'B2Z_COMPACT_RESERVOIR_RULES_19',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context?.ledger_cutover,account_history_complete_through:context?.ledger_cutover,index_synced:context?.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:12,memo_adapter_after:12};
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash&&typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'compact Reservoir checkpoint source commitment');
    check(sameCanonical(final,migrateReservoirEncoding(structuredClone(initial))),'compact Reservoir checkpoint preserved world');
  }else if(kind==='delegated_payments_activated'){
    check(initial.version===9&&final.version===10&&publication.version===8&&publication.epoch.version===2&&events.events.length===1,'delegation checkpoint format');
    check(identityMatches(prior.identity,ECONOMY_IDENTITY)&&identityMatches(publication.identity,DELEGATED_IDENTITY),'delegation exact identities');
    const expected={version:14,migration:'B2Z_DELEGATED_PAYMENT_RULES_18',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context?.ledger_cutover,account_history_complete_through:context?.ledger_cutover,index_synced:context?.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:11,memo_adapter_after:12,recipient:final.authorization.recipient};
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash&&typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'delegation checkpoint source commitment');
    check(sameCanonical(final,{...initial,version:10,authorization:emptyAuthorization(final.authorization.recipient)}),'delegation checkpoint preserved world');
  }else if(kind==='economy_rules_activated'){
    check(initial.version===8&&final.version===9&&publication.version===8&&publication.epoch.version===2&&events.events.length===1,'economy checkpoint format');
    check(identityMatches(prior.identity,RESERVOIR_IDENTITY)&&identityMatches(publication.identity,ECONOMY_IDENTITY),'economy exact identities');
    const expected={version:13,migration:'B2Z_DAILY_ECONOMY_RULES_17',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context?.ledger_cutover,account_history_complete_through:context?.ledger_cutover,index_synced:context?.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:10,memo_adapter_after:11,bootstrap:final.economy};
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash&&typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'economy checkpoint source commitment');
    check(sameCanonical(final,migrateEconomy(initial,final.economy.activated_ns,prior.head.state_hash)),'economy checkpoint preserved world');
  }else if(kind==='reservoir_rules_activated'){
    check(initial.version===7&&final.version===8&&publication.version===8&&publication.epoch.version===2&&events.events.length===1,'reservoir checkpoint format');
    check(identityMatches(prior.identity,SPACING_IDENTITY)&&identityMatches(publication.identity,RESERVOIR_IDENTITY),'reservoir exact identities');
    const expected={version:12,migration:'B2Z_RESERVOIR_RULES_16',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context?.ledger_cutover,account_history_complete_through:context?.ledger_cutover,index_synced:context?.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:9,memo_adapter_after:10};
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash&&typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'reservoir checkpoint source commitment');
    check(sameCanonical(final,{...initial,version:8,reservoirs:''}),'reservoir checkpoint preserved world');
  }else if(kind==='context_rules_activated'||kind==='shout_rules_activated'||kind==='spacing_rules_activated'){
    const spacing=kind==='spacing_rules_activated',shout=kind==='shout_rules_activated',predecessor=spacing?SHOUT_IDENTITY:shout?CONTEXT_IDENTITY:DEFLECTOR_IDENTITY,successor=spacing?SPACING_IDENTITY:shout?SHOUT_IDENTITY:CONTEXT_IDENTITY;
    check(initial.version===7&&final.version===7&&((publication.version===7&&publication.epoch.version===1)||(publication.version===8&&publication.epoch.version===2))&&events.events.length===1,'schema7 rules checkpoint format');
    check(identityMatches(prior.identity,predecessor)&&identityMatches(publication.identity,successor),'schema7 checkpoint exact identities');
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash,'schema7 checkpoint metadata commitment');
    const expected={version:spacing?11:shout?10:9,migration:spacing?'B2Z_STRUCTURE_SPACING_RULES_15':shout?'B2Z_ACTION_SHOUT_RULES_14':'B2Z_CONTEXT_STRUCTURES_RULES_13',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:prior.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context.ledger_cutover,account_history_complete_through:context.ledger_cutover,index_synced:context.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:spacing?9:shout?8:7,memo_adapter_after:spacing||shout?9:8};
    check(typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'schema7 checkpoint source boundary');
    check(publication.head.state_hash===prior.head.state_hash&&sameCanonical(initial,final),'schema7 checkpoint unchanged world');
  }else if(final.version===7&&initial.version===6){
    check(publication.version===8&&publication.epoch.version===2&&events.events.length===1&&events.events[0].kind==='deflector_rules_activated','Deflector checkpoint format');
    check(playabilityIdentity(prior.identity,6)&&sameCanonical(Object.fromEntries(Object.keys(COMBINED_IDENTITY).map(k=>[k,prior.identity[k]])),COMBINED_IDENTITY)&&Object.keys(DEFLECTOR_IDENTITY).every(k=>publication.identity[k]===DEFLECTOR_IDENTITY[k]),'Deflector exact predecessor/successor');
    check(context&&context.version===8&&context.migration==='B2Z_BOUNDARY_DEFLECTOR_RULES_12'&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash,'Deflector context commitment');
    const expected={version:8,migration:'B2Z_BOUNDARY_DEFLECTOR_RULES_12',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:publication.head.state_hash,preserved_predecessor_projection:prior.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context.ledger_cutover,account_history_complete_through:context.ledger_cutover,index_synced:context.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:6,memo_adapter_after:7};
    check(typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'Deflector source/epoch boundary');
    const projection=structuredClone(final);check(projection.deflectors.length===0&&projection.next_deflector_id===1&&projection.balls.every(b=>b.den===1n&&b.deflector_rearm===undefined),'Deflector initial extension');
    projection.version=6;delete projection.deflectors;delete projection.next_deflector_id;for(const b of projection.balls)delete b.den;
    check(sameCanonical(initial,projection),'Deflector exact preserved predecessor world');
  }else if(final.version>=6){
    check(context&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash,'checkpoint context commitment');
    check(context.previous_state===await sha256Web(initialBytes),'checkpoint context predecessor');
    for(const k of ['received_e8s','credits','balls','time','next_ball_id','next_cannon_id','next_strike_id','pending'])check(sameCanonical(initial[k],final[k]),'checkpoint preserved '+k);
    if(initial.version===5){
      check(publication.version===8&&publication.epoch.version===2&&events.events.length===1&&events.events[0].kind==='rules_activated'&&context.migration==='B2Z_PLAYABILITY_FROM_V5_01'&&context.version===3,'rules activation context');
      const expected={...initial,version:6,playability:{elapsed_ns:context.observed_ns,next_player_id:initial.next_cannon_id,next_territory_id:initial.next_cannon_id,players:initial.cannons.map(c=>({id:c.id,account:c.account})),territories:initial.cannons.map(c=>({id:c.id,player:c.id})),lifecycle:initial.cannons.map(c=>({cannon:c.id,player:c.id,generation:1}))}};
      check(sameCanonical(expected,final),'rules activation preserved entities');
      check(context.new_state===publication.head.state_hash&&sameCanonical(context.old_identity,prior.identity)&&sameCanonical(context.new_identity,publication.identity),'rules activation identities');
      check(final.playability.elapsed_ns===context.observed_ns,'rules activation time');
    }else if(events.events[0]?.kind==='rules_activated'){
      check(initial.version>=6&&publication.version===(prior.version===6?7:8)&&publication.epoch.version===(prior.version===6?1:2)&&events.events.length===1,'entry checkpoint identity');
      const combined=context.migration==='B2Z_CLEARANCE_WAR_CRY_RULES_11',annotation=context.migration==='B2Z_WAR_CRY_RULES_10',clearance=context.migration==='B2Z_TERRITORY_CLEARANCE_RULES_09',before=combined||annotation||clearance?ENTRY_IDENTITY:PLAYABILITY_IDENTITY,after=combined?COMBINED_IDENTITY:annotation?WAR_CRY_IDENTITY:clearance?CLEARANCE_IDENTITY:ENTRY_IDENTITY;
      check(Object.keys(before).every(k=>prior.identity[k]===before[k])&&Object.keys(after).every(k=>publication.identity[k]===after[k]),'entry rules identities');
      const expected={version:combined?7:annotation?6:clearance?5:4,migration:combined?'B2Z_CLEARANCE_WAR_CRY_RULES_11':annotation?'B2Z_WAR_CRY_RULES_10':clearance?'B2Z_TERRITORY_CLEARANCE_RULES_09':'B2Z_FARTHEST_ENTRY_RULES_07',old_identity:prior.identity,new_identity:publication.identity,previous_state:prior.head.state_hash,new_state:prior.head.state_hash,logical_boundary:initial.time,source_cursor:prior.head.source_to_exclusive,ledger_cutover:context.ledger_cutover,account_history_complete_through:context.ledger_cutover,index_synced:context.index_synced,source_anchor:prior.head.seal?.source_anchor??prior.epoch?.source_anchor,memo_adapter_before:4,memo_adapter_after:annotation||combined?6:4};
      check(typeof context.ledger_cutover==='bigint'&&context.ledger_cutover>=expected.source_cursor&&typeof context.index_synced==='bigint'&&context.index_synced>=context.ledger_cutover&&sameCanonical(context,expected),'entry cutover context');
      check(publication.head.state_hash===prior.head.state_hash&&sameCanonical(initial,final),'entry preserved complete state');
    }else{
      check(initial.version>=6&&publication.version===9&&publication.epoch.version===3&&sameCanonical(publication.identity,prior.identity),'lifecycle checkpoint identity');
      check(events.events[0].kind==='lifecycle_context'&&context.domain==='B2Z-LIFECYCLE-CONTEXT-01'&&context.version===1,'lifecycle context');
      check(typeof context.observed_ns==='bigint'&&context.observed_ns>=initial.playability.elapsed_ns&&final.playability.elapsed_ns===context.observed_ns,'lifecycle observed time');
      const due=initial.playability.lifecycle.filter(l=>l.deadline_ns!==undefined&&l.deadline_ns<=context.observed_ns).map(l=>({cannon:l.cannon,generation:l.generation,deadline_ns:l.deadline_ns})).sort((a,b)=>a.deadline_ns<b.deadline_ns?-1:a.deadline_ns>b.deadline_ns?1:a.cannon-b.cannon||a.generation-b.generation);
      if(initial.version>=9){
        if(initial.version>=10)check(sameCanonical(initial.authorization,final.authorization),'lifecycle authorization continuity');
        check(Array.isArray(context.fences)&&context.fences.length<=due.length&&sameCanonical(due.slice(0,context.fences.length),context.fences),'economy checkpoint due fence prefix');
        check(context.previous_state===prior.head.state_hash&&await sha256Web(encodeCanonical(context))===publication.epoch.metadata_hash,'economy checkpoint metadata commitment');
        const expected=structuredClone(initial.economy);
        const daily=observeEconomy(expected,initial.playability.elapsed_ns,context.observed_ns,participatingPlayers(initial),prior.head.state_hash);
        const expired=events.events.filter(e=>e.kind==='cannon_expired'),snapshots=events.events.filter(e=>e.kind==='economy_snapshot');
        const gone=new Set(context.fences.map(f=>f.cannon));
        check(context.fences.length>0||daily,'economy checkpoint must observe time or retire a cannon');
        check(sameCanonical(expected,final.economy)&&sameCanonical(snapshots.map(e=>e.snapshot),daily?[daily]:[]),'economy checkpoint pricing continuity');
        check(events.events.length===expired.length+snapshots.length+1&&sameCanonical(expired.map(e=>e.cannon),[...gone]),'economy checkpoint expiry events');
        check(sameCanonical(initial.cannons.filter(c=>!gone.has(c.id)),final.cannons)&&sameCanonical(initial.playability.players,final.playability.players)
          &&sameCanonical(initial.balls,final.balls)&&sameCanonical(initial.credits,final.credits)&&initial.received_e8s===final.received_e8s,'economy checkpoint retained entities and finance');
      }else{
        check(due.length>0&&sameCanonical(due,context.fences),'lifecycle complete due fences');const gone=new Set(due.map(f=>f.cannon));
        check(sameCanonical(initial.cannons.filter(c=>!gone.has(c.id)),final.cannons)&&sameCanonical(initial.playability.players,final.playability.players),'lifecycle retained players/entities');
        check(events.events.length===due.length+1&&sameCanonical(events.events.slice(1).map(e=>e.cannon),due.map(f=>f.cannon)),'lifecycle expiry events');
      }
    }
  }else check(events.events.length===0&&((initial.version===3&&final.version===4&&publication.version===7)||(initial.version===4&&final.version===5&&publication.version===8)),'legacy checkpoint identity');
  return {start:at,end:at,initial,final,checkpoint:true,events:events.events,receipts:[],bytes:artifacts.state.length+artifacts.events.length+artifacts.scores.length};
}
/** An ordered view handoff, never a zero-duration append to PlayoutClock. */
export class CheckpointPlayer {
  constructor(segment){check(segment.checkpoint&&segment.start===segment.end,'checkpoint player');this.segment=segment;this.view=new B2zView(segment.final);}
  advance(time){check(time===this.segment.end,'checkpoint presentation boundary');const count=this.segment.events.filter(e=>e.kind==='cannon_expired').length;this.view.lastEvent=count?`${count} dormant cannon${count===1?'':'s'} expired on-chain`:'Authenticated rules checkpoint';return this.view;}
}
