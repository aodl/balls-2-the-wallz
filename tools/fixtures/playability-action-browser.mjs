import{parseWarCryMemo}from'../../packages/protocol/war-cry.mjs';
import {aimingArrow,movementArrow} from '../../apps/b2z-observer/guide-clearance.mjs';
import {audibleCue,audioPose} from '../../apps/b2z-observer/audio-visibility.mjs';
import{retainLatestVerifiedInterval,resumeVerifiedClock}from'../../apps/b2z-observer/warm-return.mjs';
import{LIVE_BUFFER_LIMITS}from'../../apps/b2z-observer/model.mjs';
import{elasticPlayback}from'../../apps/b2z-observer/elastic-playback.mjs';
import{legalMoveDestination,quoteV6}from'../../apps/b2z-observer/action-quote-v6.mjs';
import {createMinimap} from '../../apps/b2z-observer/minimap.mjs';
import {cycleReadout,renderCycleReadout} from '../../apps/b2z-observer/public-cycles.mjs';
import {encodedHeading} from '../../apps/b2z-observer/headings.mjs';
import {parseV6TextMemo} from '../../packages/protocol/memo-v6.mjs';
/** Synthetic populated journey using the actual composer, projection and renderer.
 * No certificate claim: canonical kernel outputs are integrity-checked here only. */
import {createAudioUI} from '../../apps/b2z-observer/audio-ui.mjs';
import {createArcade} from '../../apps/b2z-observer/arcade.mjs';
import {Camera} from '../../apps/b2z-observer/camera.mjs';
import{displayedBalls,ballPresentation}from'../../apps/b2z-observer/ball-presentation.mjs';
const ballPoints=ballPresentation();let audioQualification=false;let controlledHidden=false,controlledSkip=false,elastic=null,lastDrawAt=0,statusOverride=null,manufacturingFixture=[],manufacturingSample=false;
import {createShell} from '../../apps/b2z-observer/shell.mjs';
import {createArenaRenderer} from '../../apps/b2z-observer/render.mjs';
import {B2zView,SegmentPlayer,prepareDerivedSegment,liveBufferPolicy} from '../../apps/b2z-observer/model.mjs';
import {PlayoutClock} from '@dtr/timeline-runtime/client/playout';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';
import {decodeCanonical,encodeCanonical} from '@dtr/timeline-runtime/runtime/canonical';
import {sha256Web as sha256} from '@dtr/timeline-runtime/client/verification';
const data=await(await fetch('fixture.json')).json(),bytes=s=>Uint8Array.from(s.match(/../g),b=>parseInt(b,16));
const names=new Map([['01'.repeat(32),accountIdentifier('aaaaa-aa')],['02'.repeat(32),accountIdentifier('rrkah-fqaaa-aaaaa-aaaaq-cai')]]);
function accounts(v){if(Array.isArray(v))return v.map(accounts);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,v])=>[k,accounts(v)]));return names.get(v)??v;}
const config=decodeCanonical(bytes(new URLSearchParams(location.search).has('rules21')?data.rules21_config:new URLSearchParams(location.search).has('rules20')?data.rules20_config:new URLSearchParams(location.search).has('economy')?data.economy_config:new URLSearchParams(location.search).has('reservoir')?data.reservoir_config:new URLSearchParams(location.search).has('spacing')?data.spacing_config:new URLSearchParams(location.search).has('orbit')?data.shout_config:new URLSearchParams(location.search).has('deflector')?data.deflector_config:new URLSearchParams(location.search).has('combined')?data.combined_config:new URLSearchParams(location.search).has('war-cry')?data.war_cry_config:new URLSearchParams(location.search).has('entry')?data.entry_config:data.config)),owner='s5ir5-gqaaa-aaaas-amyna-cai',source={network:'pocketic-local-ui-fixture',owner,subaccount:0n,recipient:accountIdentifier(owner)};
const arcade=createArcade(document),camera=new Camera(),canvas=document.getElementById('board'),renderer=createArenaRenderer(canvas);let world,view,clock=null,queue=[],time=0,rate=.1,playbackScale=1,motionName=null,motionIndex=0,prior=null,stats={},frames=[],drawTimes=[],renderTimes=[],shellTimes=[],statusTimes=[];
const shell=createShell(document,camera,arcade,{selected:()=>view?.cannons.get(arcade.selectedCannon()),cell:(n,p)=>{if(arcade.moveSelection())return arcade.chooseCell(n);const c=[...view.cannons.values()].find(c=>c.cell===n);return c?arcade.selectCannon(c.id):false;}});
function draw(now){const began=performance.now();const rect=canvas.getBoundingClientRect();camera.configure(view.width,view.height,rect.width,rect.height,true);const points=ballPoints.get(view,time);shell.advance(view,time,now??performance.now(),'fixture',points);stats=renderer.draw(view,camera,{time,points,manufacturing:manufacturingFixture,audioEligible:audioQualification,followed:shell.followedBall(),selectedBalls:shell.selectedBalls(),hover:shell.hover(),selection:arcade.moveSelection(),selected:arcade.selectedCannon(),selectedDeflector:arcade.selectedDeflector?.(),guideObstacles:shell.guideObstacles(),aim:arcade.aim(),reducedMotion:matchMedia('(prefers-reduced-motion: reduce)').matches,...(now===undefined?{}:{wallMs:now}),selectedTile:arcade.selectedTile?.()});const rendered=performance.now();lastDrawAt=rendered;shell.update(view,renderer.surface());renderTimes.push(rendered-began);shellTimes.push(performance.now()-rendered);if(renderTimes.length>1200)renderTimes.shift();if(shellTimes.length>1200)shellTimes.shift();drawTimes.push(performance.now()-began);if(drawTimes.length>1200)drawTimes.shift();}
function healthy(phase='PLAYING') {return {phase,worldReady:true,live:true,verified:true,fresh:true,healthy:true,operationalFresh:true,advancing:clock?clock.started&&clock.available>clock.playhead:true,world,presentationLagSeconds:clock?Math.max(0,Number(world.time[0])/Number(world.time[1])-time)/rate:0,operational:{run:{running:true,idle:world.balls.length===0,last_error:[],pace:{mode:rate<.5?'Trickle':'Normal',nominal_milli:Math.round(rate*1000),supported_milli:Math.round(rate*1000),admission_open:true}},source:{binding_checked:true,last_error:[]}}};}
function render(name,phase='initial'){statusOverride=null;controlledHidden=controlledSkip=false;elastic=null;shell.invalidateFollow();shell.controller.cancel();clock=null;queue=[];world=accounts(decodeCanonical(bytes(data.cases[name][phase])));view=new B2zView(world,config.rules_version===14);time=Number(world.time[0])/Number(world.time[1]);renderer.reset();arcade.render(world,config,source);arcade.receipts(phase==='final'?accounts(decodeCanonical(bytes(data.cases[name].events))).receipts:[]);arcade.status(healthy());camera.configure(view.width,view.height,innerWidth,innerHeight,true);if(!camera.focused){if(world.cannons.length)camera.frameCell(world.cannons[0].cell);camera.focused=true;}draw();return{cannons:world.cannons.length,balls:world.balls.length};}
async function motion(name='idle',speed=.1){
 render(name);rate=speed;motionName=name;motionIndex=0;const row=data.cases[name],initial=encodeCanonical(world),final=encodeCanonical(accounts(decodeCanonical(bytes(row.final)))),events=encodeCanonical(accounts(decodeCanonical(bytes(row.events))));
 const seal=decodeCanonical(bytes(row.seal)),identity={config_hash:seal.config_hash,rules_hash:seal.rules_hash,schema_hash:seal.schema_hash};
 const publication={version:8,identity,render_format:null,head:{seal:{...seal,previous_state:await sha256(initial)},state_hash:await sha256(final)},artifacts:[{kind:'events',sha256:await sha256(events)}]};
 // This synthetic account substitution changes artifact hashes, never IC certificates.
 const segment=await prepareDerivedSegment(initial,final,events,publication);
 clock=new PlayoutClock({start:segment.start,...liveBufferPolicy({run:{publication_ticks:1,pace:{mode:speed<.5?'Trickle':'Normal',nominal_milli:Math.round(speed*1000),supported_milli:Math.round(speed*1000)}}})});clock.append(segment.start,segment.end);queue=[{segment,player:new SegmentPlayer(segment)}];
 world=accounts(decodeCanonical(bytes(row.final)));arcade.render(world,config,source);return true;
}
async function appendMotion(){
 if(!clock)throw Error('motion clock required');
 const row=data.sequences[motionName]?.[motionIndex++];if(!row)throw Error('bounded fixture sequence exhausted');
 const initial=encodeCanonical(accounts(decodeCanonical(bytes(row.initial)))),seal=decodeCanonical(bytes(row.seal)),out={state:encodeCanonical(accounts(decodeCanonical(bytes(row.final)))),events:encodeCanonical(accounts(decodeCanonical(bytes(row.events))))};
 const publication={version:8,identity:{config_hash:seal.config_hash,rules_hash:seal.rules_hash,schema_hash:seal.schema_hash},render_format:null,head:{seal:{...seal,previous_state:await sha256(initial)},state_hash:await sha256(out.state)},artifacts:[{kind:'events',sha256:await sha256(out.events)}]};
 const segment=await prepareDerivedSegment(initial,out.state,out.events,publication);clock.append(segment.start,segment.end);queue.push({segment,player:new SegmentPlayer(segment)});world=decodeCanonical(out.state);arcade.render(world,config,source);return true;
}
function frame(now){if(controlledHidden){prior=null;requestAnimationFrame(frame);return;}if(manufacturingSample)time+=.000001;const dt=prior===null?0:Math.min(.1,(now-prior)/1000);if(prior!==null)frames.push(now-prior);if(frames.length>1200)frames.shift();prior=now;
 if(clock){time=clock.sample(dt*(elastic?elastic.rate({now,nominal:rate,remaining:clock.available-clock.playhead,seconds:dt}):rate)*playbackScale).playhead;while(queue.length&&time>=queue[0].segment.end){view=queue.shift().player.advance(time);}if(queue.length)view=queue[0].player.advance(time);const statusAt=performance.now();arcade.status(statusOverride??healthy(clock.phase));statusTimes.push(performance.now()-statusAt);if(statusTimes.length>1200)statusTimes.shift();}draw(now);requestAnimationFrame(frame);}
const params=new URLSearchParams(location.search);if(params.has('arrival'))arcade.firstVisit();render(params.get('case')??'first',params.get('phase')??'initial');
// This journey uses the pose actually saved by the shell before reload.
if(params.has('retain-camera')){
 const saved=arcade.camera();
 if(saved?.projection==='isometric-1'){
  camera.scale=saved.scale;camera.angle=-saved.quarter*Math.PI/2;
  camera.centre(saved.x,saved.y);draw();
 }
}
import {activityDrawer} from '../../apps/b2z-observer/arena-activity.mjs';
globalThis.fixture={
  activitySession(session){
   const update=activityDrawer(document,()=>view,()=>arcade.account());
   session.referenceWorld=world;
   session.source=source;
   update(session,true);
   return fresh=>update(session,fresh);
  },
  cycleRecord(balance,rate,detail){
   renderCycleReadout(document,{balance:balance===null?null:BigInt(balance),
     verifiedBurn:rate===null?null:{cyclesPerDay:BigInt(rate),detail}});
  },

  paymentTestArcade:arcade,
  pointCell(cell){const {sx:x,sy:y}=camera.cellPoint(cell);return {x,y};},
  audioProbeStart(){
   const engine=createAudioUI(document);
   engine.begin({time:0,previous:0,elapsed:0,now:performance.now(),ready:true,camera});
   return engine;
  },
  manufacturing(sites){manufacturingFixture=sites.map(site=>({...site,account:world.cannons[0].account}));draw();},
  manufacturingMeasure(active){manufacturingSample=active;},
  pose(cell,scale,quarter=0){const p=camera.cellPoint(cell);camera.centre(p.x,p.y);camera.scale=scale;camera.angle=-quarter*Math.PI/2;draw();},
  inspectSite(cell){
    const quotes={};
    for(const kind of ['new','deflect','reservoir']){
      try{quotes[kind]=quoteV6(world,config,arcade.account(),{kind,cell,quantity:1,angle:'225'}).memo;}
      catch(error){quotes[kind]=error.message;}
    }
    return {quotes,selectable:arcade.tileSelectable(cell),current:arcade.moveSelection()?.legal?.(cell)};
  },
  moveGuide(){
 const move=arcade.moveSelection(),source=move?.deflector??world.cannons.find(c=>c.id===move?.id);
 return source&&move.legal(move.cell)?movementArrow(camera,source.cell,move.cell):null;
},entryState:()=>arcade.entryState(),quantity:()=>arcade.quantity(),arrow:()=>aimingArrow(camera,arcade.aim(),shell.guideObstacles()),destinations:()=>arcade.destinationState(),audioProbe(){audioQualification=true;renderer.reset();draw();const membership=renderer.audioMembership(),rect=canvas.getBoundingClientRect(),masks=shell.audioOccluders(rect),rows=[];if(membership)for(const [kind,key]of [['cannon','cannons'],['wall','balls']])for(const [entity,p]of membership[key]){const cue={kind,entity,...p,width:view.width,height:view.height,torus:view.torus},screen=camera.screen(p.x,p.y,kind==='wall'?.14:.25);rows.push({kind,entity,screen,plain:audibleCue(cue,camera,membership,[]),masked:audibleCue(cue,camera,membership,masks)});}return{rows,masks,canvas:rect.toJSON(),pose:audioPose(camera),membershipPose:membership?.pose,scale:camera.scale};},minimapSeamPixels(origin){const canvas=document.createElement('canvas');canvas.style.cssText='position:fixed;left:0;top:0;width:164px;height:95px;pointer-events:none';document.body.append(canvas);const rgba=new Uint8Array(1000*1000*4);for(let i=0;i<rgba.length;i+=4)rgba.set([143,111,79,255],i);const camera=new Camera();camera.configure(1000,1000,1440,900,true);camera.minimapPolygons=()=>[];const map=createMinimap(canvas,camera,()=>{},{origin:()=>origin});map.draw({width:1000,height:1000,cannons:new Map(),entityKey:()=>''},{revision:1,rgba,layout:{rects:[{x:0,y:0,width:1000,height:1000}]},dirtyRows:[]},null,null);const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let bad=0,samples=0,min=255;for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){if(Math.abs(x-canvas.width/2)/(canvas.width/2)+Math.abs(y-canvas.height/2)/(canvas.height/2)>.90)continue;const i=(y*canvas.width+x)*4;samples++;min=Math.min(min,pixels[i+3]);if([143,111,79,255].some((n,k)=>Math.abs(n-pixels[i+k])>2))bad++;}map.dispose();canvas.remove();return{bad,samples,minAlpha:min};},controlledHide(){controlledHidden=true;return clock.state();},async controlledAppend(){await appendMotion();const s={clock,queue,bytes:queue.reduce((n,q)=>n+q.segment.bytes,0)};controlledSkip=retainLatestVerifiedInterval(s,LIVE_BUFFER_LIMITS)||controlledSkip;return{queue:queue.length,bytes:s.bytes,state:clock.state()};},controlledReturn(){clock.min_rate=clock.max_rate=clock.rate=1;const s={clock,queue};resumeVerifiedClock(s);if(controlledSkip){time=clock.playhead;view=queue[0].player.advance(time);renderer.reset();shell.rebaseFollow();}controlledSkip=false;controlledHidden=false;prior=null;elastic??=elasticPlayback();arcade.render(world,config,source);draw();return{state:clock.state(),renderedAt:lastDrawAt,queue:queue.length,bytes:queue.reduce((n,q)=>n+q.segment.bytes,0),sameClock:this.sameClock()};},depthPixels(size=128){renderer.reset();draw();const c=view.cannons.get(arcade.selectedCannon()),p=camera.cellPoint(c.cell),r=canvas.getBoundingClientRect(),g=canvas.getContext('webgl2'),ratio=canvas.width/r.width,a=new Uint8Array(size*size*4);g.readPixels(Math.round(p.sx*ratio)-size/2,Math.round((r.height-p.sy)*ratio)-size/2,size,size,g.RGBA,g.UNSIGNED_BYTE,a);return [...a];},source:()=>source,records:()=>JSON.parse(localStorage.getItem(`B2Z-activity-v1:${source.network}:${source.owner}`)||'[]'),moveSites(id){const c=world.cannons.find(c=>c.id===id),out=[];for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const n=((Math.floor(c.cell/1000)+dy+1000)%1000)*1000+(c.cell%1000+dx+1000)%1000;if(legalMoveDestination(world,c.account,id,n))out.push(n);}return out;},shell,displayedBalls:()=>displayedBalls(view,time),terrainScene(){view.ownership.base.fill(0);view.ownership.overrides=[];view.territoryRevision++;renderer.reset();},pixelCrop(x,y,scale){renderer.reset();camera.scale=scale;camera.centre(x,y);draw();const gl=canvas.getContext('webgl2'),a=new Uint8Array(32*32*4);gl.readPixels(Math.floor(canvas.width/2)-16,Math.floor(canvas.height/2)-16,32,32,gl.RGBA,gl.UNSIGNED_BYTE,a);return [...a];},cycles(kind){const value={balance:2000000000000n,label:kind==='hidden'?'Stale':'Available'};
if(kind==='error'){value.label='Unavailable';value.balance=null;}
if(kind==='certified')value.verifiedBurn={cyclesPerDay:8000000000n,detail:'Settled estimate from verified telemetry.'};
renderCycleReadout(document,value);return cycleReadout(value).burn;},markSurface(){this.savedRaster=renderer.surface().rgba;},paintCell(n,owner){view.ownership.overrides=view.ownership.overrides.filter(r=>r.start!==n).concat([{start:n,end:n+1,owner}]).sort((a,b)=>a.start-b.start);view.territoryRevision++;draw();const data=renderer.surface();return{same:this.savedRaster===data.rgba,rows:data.dirtyRows.length,uploadedBytes:data.ranges.reduce((s,r)=>s+r.count,0)};},effectGap(){renderer.reset();renderer.draw(view,camera,{time:0,wallMs:0});const moving=renderer.draw(view,camera,{time:.01,wallMs:100});const stopped=renderer.draw(view,camera,{time:.01,wallMs:3100});renderer.reset();return {moving,stopped};},aim:()=>arcade.aim(),inspect:()=>renderer.inspect(),expectedHeading:encodedHeading,command:()=>parseWarCryMemo(new TextEncoder().encode(document.getElementById('text-memo').textContent)).command,publish(name,phase,displayed=false){world=accounts(decodeCanonical(bytes(data.cases[name][phase])));arcade.render(world,config,source,'synthetic-revision-'+name+phase);if(displayed)view=new B2zView(world);},fragmented(){render('bridge_both','initial');view.ownership.base.fill(0);const cells=new Map([[499499,1],[499500,1],[500499,1],[500500,0],[500501,1],[500503,3],[501499,1],[501500,1],[0,1],[999,3],[999000,3],[999999,1]]);for(let y=497;y<=503;y++)cells.set(y*1000+502,1);view.ownership.overrides=[...cells].filter(([,owner])=>owner).sort((a,b)=>a[0]-b[0]).map(([cell,owner])=>({start:cell,end:cell+1,owner}));view.ownership.counts=[1,3].map(owner=>({owner,cells:[...cells.values()].filter(n=>n===owner).length}));view.territoryRevision++;camera.centre(500.5,500.5);draw();return [...cells];},surface:n=>{const s=renderer.surface();return {owner:s.owner(n),rgba:[...s.rgba.slice(n*4,n*4+4)],revision:s.revision,previews:renderer.previews()};},render,motion,appendMotion,playbackScale(value){playbackScale=value;},status:v=>{statusOverride=v;return arcade.status(v);},receipts:v=>arcade.receipts(v),intent:()=>arcade.intentContext(),pauseFrames(value){controlledHidden=value;},proposal:()=>arcade.proposedAction(),setHeading:v=>arcade.setHeading(v),action:k=>arcade.action(k),select:n=>arcade.selectCannon(n),choose:n=>arcade.chooseCell(n),sites:()=>arcade.moveSelection()?.cells??[],canPay:()=>arcade.canPay(),world:()=>world,reservoirs:()=>renderer.reservoirs(),draw,open:draw,point(id){const c=view.cannons.get(id),p=camera.cellPoint(c.cell);return{x:p.sx,y:p.sy};},camera,summary:()=>({account:arcade.account(),selected:arcade.selectedCannon(),cannons:world.cannons.length,balls:world.balls.length,camera:[camera.x,camera.y,camera.scale],time,queue:queue.length,clock:clock?.state(),stats}),markClock(){this.savedClock=clock;this.savedQueue=queue;},sameClock(){return clock===this.savedClock&&queue===this.savedQueue;},metricsReset(){frames=[];drawTimes=[];renderTimes=[];shellTimes=[];statusTimes=[];},metrics(){const d=drawTimes.slice().sort((a,b)=>a-b),f=frames.slice().sort((a,b)=>a-b);return{frames:f.length,p50:f[Math.floor(f.length*.5)],p95:f[Math.floor(f.length*.95)],draw_p50:d[Math.floor(d.length*.5)],draw_p95:d[Math.floor(d.length*.95)],render_p95:renderTimes.slice().sort((a,b)=>a-b)[Math.floor(renderTimes.length*.95)]??0,shell_p95:shellTimes.slice().sort((a,b)=>a-b)[Math.floor(shellTimes.length*.95)]??0,status_p95:statusTimes.slice().sort((a,b)=>a-b)[Math.floor(statusTimes.length*.95)]??0,heap:performance.memory?.usedJSHeapSize,stats};}};
requestAnimationFrame(frame);

