import {AudioLoader} from './audio-loader.mjs';
import {AudioMusic} from './audio-music.mjs';
import {DisplayedAudioEvents} from './audio-events.mjs';
import {zoomGain,SoundBudget} from './audio-policy.mjs';
import {audibleCue} from './audio-visibility.mjs';
import {audioOwnership} from './audio-ownership.mjs';
export const AUDIO_MIX=Object.freeze({master:.8,music:.5,effects:3,effectsReservedPeak:.20});
export const AUDIO_SETTINGS_KEY='b2z.audio.v2',LEGACY_AUDIO_SETTINGS_KEY='b2z.audio.v1';
/** Explicit master mute wins. Old default-disabled lanes cannot establish intent. */
export function audioSettings(value){return{version:2,enabled:value?.version===2&&typeof value.enabled==='boolean'?value.enabled:value?.mute===true?false:true};}
export function readAudioSettings(storage){
 try{const current=JSON.parse(storage?.getItem(AUDIO_SETTINGS_KEY)??'null');if(current?.version===2&&typeof current.enabled==='boolean')return audioSettings(current);}catch{}
 let value;try{value=audioSettings(JSON.parse(storage?.getItem(LEGACY_AUDIO_SETTINGS_KEY)??'null'));}catch{value=audioSettings();}
 try{storage?.setItem(AUDIO_SETTINGS_KEY,JSON.stringify(value));}catch{}return value;
}
const automations=new WeakMap();
function ramp(param,value,time,seconds=.06){const prior=automations.get(param);if(prior?.to===value)return;const mix=prior?Math.max(0,Math.min(1,(time-prior.at)/(prior.end-prior.at))):1,current=prior?prior.from+(prior.to-prior.from)*mix:param.value;param.cancelScheduledValues(time);param.setValueAtTime(current,time);param.linearRampToValueAtTime(value,time+seconds);automations.set(param,{from:current,to:value,at:time,end:time+seconds});}
const FX_KEYS=['wall-ripple-a','wall-ripple-b','wall-ripple-c','cannon-launch-soft','friendly-contact-a','friendly-contact-b','neutral-contact'];
function nativeContextFactory(){
 const Context=globalThis.AudioContext??globalThis.webkitAudioContext;
 return Context?()=>new Context({sampleRate:48000}):null;
}
export function createAudioEngine({onStatus=()=>{},contextFactory=nativeContextFactory(),storage,ownershipOptions,waitForGesture=false}={}){
 try{storage??=globalThis.localStorage;}catch{}let settings=readAudioSettings(storage);
 let context=null,loader=null,music=null,manifest=null,master,musicLevel,musicFade,sfxBus,hidden=false,disposed=false,generation=0,loading=false,problem='',musicProblem='',fxProblem='',lastError='',gameReady=false,armed=false,framePrevious=0,activation=0,timer=null,resumeTimer=null,resumeAt=-Infinity,permitted=false,blocked=false,recreated=0,recreatePending=false,allowed=false,nextMusic=0,nextFx=0,musicFailures=0,fxFailures=0,savedPhase=0,loadJob=null,effectsStarted=false;
 const costs=new Float64Array(256);let costCount=0;const events=new DisplayedAudioEvents(),budget=new SoundBudget(),fx=new Map(),voices=new Set(),stats={inspections:0,candidates:0,eligible:0,starts:0,dropped:0,maxVoices:0,frames:0,maxFrameMs:0,maxReservedPeak:0,reconciliations:0,contextCreations:0};
 const ownership=audioOwnership(()=>{queueMicrotask(()=>{if(!disposed)reconcile('ownership');});},ownershipOptions);
 const usable=()=>Boolean(settings.enabled&&!hidden&&ownership.owns()&&context?.state==='running'&&permitted);
 const playbackReady=()=>usable()&&(effectsStarted||Boolean(music?.active&&music.epoch<=context.currentTime&&
  music.scheduledUntil>context.currentTime));
 function notify(){onStatus({settings:{...settings},unlocked:permitted,usable:usable(),operational:playbackReady(),owner:ownership.owns(),blocked,loading:loading||Boolean(music?.starting||music?.retryTimer),problem:problem||musicProblem||fxProblem,contextState:context?.state??'uncreated'});}
 function fault(e,lane){lastError=String(e?.message??e).slice(0,200);const now=performance.now();if(lane==='music'){musicProblem='Music temporarily unavailable; retrying automatically.';nextMusic=now+Math.min(30000,2000*2**Math.min(4,musicFailures++));}else if(lane==='effects'){fxProblem='Effects temporarily unavailable; retrying automatically.';nextFx=now+Math.min(30000,2000*2**Math.min(4,fxFailures++));}else problem='Sound temporarily unavailable; will retry when permitted.';notify();}
 function stopVoices(){for(const v of [...voices]){try{v.node.stop();}catch{}v.node.disconnect();v.gain.disconnect();v.pan.disconnect();v.node.buffer=null;voices.delete(v);}}
 function fence(){stopVoices();events.reset();armed=false;}
 function silenceEffects(){effectsStarted=false;fence();}
 function stop(){activation++;generation++;clearTimeout(resumeTimer);resumeTimer=null;loader?.cancel();if(music){music.stop({fade:!hidden&&!disposed});savedPhase=music.phase;}silenceEffects();loading=false;loadJob=null;}
 function levels(){if(!context)return;ramp(master.gain,settings.enabled&&!hidden&&ownership.owns()?AUDIO_MIX.master:0,context.currentTime);ramp(sfxBus.gain,AUDIO_MIX.effects,context.currentTime);ramp(musicLevel.gain,AUDIO_MIX.music,context.currentTime);}
 function ensureContext(reason){
  if(!contextFactory)return false;
  if(context?.state==='closed'){const meaningful=['gesture','visible','online'].includes(reason);if(loader?.decodePending){recreatePending||=meaningful;return false;}if(recreated>=1||!meaningful&&!recreatePending)return false;recreatePending=false;recreated++;stop();context.onstatechange=null;context=null;fx.clear();}
  if(context)return true;
  try{context=contextFactory();stats.contextCreations++;master=context.createGain();musicLevel=context.createGain();musicFade=context.createGain();sfxBus=context.createGain();master.gain.setValueAtTime(0,context.currentTime);musicFade.connect(musicLevel);musicLevel.connect(master);sfxBus.connect(master);master.connect(context.destination);loader=new AudioLoader(context);music=new AudioMusic(context,loader,musicFade,e=>fault(e,'music'),notify);music.phase=savedPhase;
   context.onstatechange=()=>{if(disposed)return;if(context.state!=='running'){stop();if(!hidden&&settings.enabled&&ownership.owns())blocked=true;}else{permitted=true;blocked=false;problem='';}queueMicrotask(()=>reconcile('context'));notify();};return true;
  }catch(e){fault(e);blocked=true;return false;}
 }
 function resume(reason){const now=performance.now();if(context?.state==='running'){permitted=true;blocked=false;return;}if(!context||context.state==='closed')return;if(reason!=='gesture'&&(!permitted&&blocked||now-resumeAt<2000))return;resumeAt=now;if(reason==='gesture')blocked=false;const token=++activation;
  try{const resumed=context.resume();clearTimeout(resumeTimer);resumeTimer=setTimeout(()=>{if(token===activation&&context?.state!=='running'){blocked=true;notify();}},4000);Promise.resolve(resumed).then(()=>{if(disposed||token!==activation)return;clearTimeout(resumeTimer);resumeTimer=null;if(context.state==='running'){permitted=true;blocked=false;problem='';reconcile('resumed');}}).catch(e=>{if(token!==activation||disposed)return;blocked=true;fault(e);});}catch(e){blocked=true;fault(e);}
 }
 function load(){if(loadJob||!context||context.state!=='running'||!allowed)return;const gen=generation;loading=true;notify();
  const musicWork=async()=>{if(!settings.enabled||music.active||music.starting||music.retryTimer||performance.now()<nextMusic)return;music.failures=0;musicProblem='';await music.start(manifest);if(gen===generation&&music.active){musicFailures=0;musicProblem='';}};
  const effectsWork=async()=>{if(performance.now()<nextFx)return;let failed=false;for(const key of FX_KEYS){if(gen!==generation)return;if(fx.has(key))continue;try{const spec=manifest.effects[key];if(!spec)continue;const estimate=Math.ceil(spec.decodedFrames*context.sampleRate/48000)*8,used=[...fx.values()].reduce((n,b)=>n+b.length*8,0);if(used+estimate>4*1024*1024)throw Error('Effects memory budget');const buffer=await loader.load(spec);if(gen!==generation)return;fx.set(key,buffer);}catch(e){if(gen!==generation)return;failed=true;fault(e,'effects');}}if(!failed){fxProblem='';fxFailures=0;}};
  loadJob=(async()=>{try{manifest??=await loader.manifest();if(gen!==generation||!allowed)return;await Promise.allSettled([musicWork(),effectsWork()]);}catch(e){if(gen===generation){fault(e,'music');fault(e,'effects');}}finally{if(gen===generation){loading=false;loadJob=null;notify();}}})();
 }
 function schedule(){clearTimeout(timer);timer=null;if(contextFactory&&!disposed&&!hidden&&settings.enabled&&gameReady)timer=setTimeout(()=>reconcile('timer'),1000);}
 function reconcile(reason='update'){
  if(disposed)return;stats.reconciliations++;const eligible=settings.enabled&&gameReady&&!waitForGesture;ownership.set(eligible,!hidden);ownership.tick();const desired=eligible&&!hidden&&ownership.owns();
  if(!desired){if(allowed){allowed=false;stop();if(context&&context.state==='running')void context.suspend().catch(()=>{});}levels();notify();schedule();return;}
  allowed=true;if(!ensureContext(reason)){schedule();return;}resume(reason);levels();
  if(context.state==='running'){permitted=true;blocked=false;if(music.active)music.ensureCoverage();if(!loading&&((!music.active&&!music.starting&&!music.retryTimer&&performance.now()>=nextMusic)||(fx.size<FX_KEYS.length&&performance.now()>=nextFx)))load();}
  notify();schedule();
 }
 function gesture(){if(disposed||!settings.enabled||hidden)return;waitForGesture=false;nextMusic=nextFx=0;musicProblem=fxProblem='';ownership.set(gameReady,true);ownership.claim();if(!gameReady&&ensureContext('gesture'))resume('gesture');reconcile('gesture');}
 function set(patch,{activate=false}={}){if(typeof patch?.enabled!=='boolean')return;const before=settings.enabled;settings=audioSettings({version:2,enabled:patch.enabled});try{storage?.setItem(AUDIO_SETTINGS_KEY,JSON.stringify(settings));}catch{}if(before!==settings.enabled){fence();if(!settings.enabled){allowed=false;stop();ownership.set(false,!hidden);}else{nextMusic=nextFx=0;musicProblem=fxProblem='';}}if(activate&&settings.enabled)gesture();else reconcile('preference');}
 function toggle(){if(!settings.enabled||!usable()){set({enabled:true},{activate:true});}else set({enabled:false});}
 function begin({time,previous,elapsed,now,ready,failed,camera,account=null}){framePrevious=previous;if(events.perspective(account)){stopVoices();armed=false;}if(gameReady!==Boolean(ready)){gameReady=Boolean(ready);reconcile('ready');}const enabled=Boolean(allowed&&context?.state==='running'&&ready&&!failed&&fx.size);
  if(!enabled){armed=false;events.begin({enabled:false,previous,time,elapsed,now:now/1000});return null;}if(!armed){events.arm(previous);armed=true;}events.begin({enabled:zoomGain(camera.scale)>0,previous,time,elapsed,now:now/1000});return events;
 }
 function voice(cue,visibility){const kind=cue.kind,key=kind==='cannon'?'cannon-launch-soft':(cue.meaning==='friendly'?['friendly-contact-a','friendly-contact-b']:cue.meaning==='threat'?['wall-ripple-a','wall-ripple-b','wall-ripple-c']:['neutral-contact'])[[...cue.key].reduce((n,c)=>(n*33+c.charCodeAt(0))>>>0,0)%(cue.meaning==='friendly'?2:cue.meaning==='threat'?3:1)],buffer=fx.get(key);if(!buffer||voices.size>=8||[...voices].filter(v=>v.cue.kind===kind).length>=(kind==='wall'?6:2))return false;
  const peak=manifest.effects[key].peakLinear*Math.SQRT2,used=[...voices].reduce((n,v)=>n+v.peak*v.reservation,0),reservation=Math.min(1,(kind==='wall'?.065:.09)/peak,Math.max(0,AUDIO_MIX.effectsReservedPeak-used)/peak);if(reservation<=0)return false;
  const node=context.createBufferSource(),gain=context.createGain(),pan=context.createStereoPanner();node.buffer=buffer;node.playbackRate.value=1;node.detune.value=0;gain.gain.setValueAtTime(reservation*visibility.gain,context.currentTime);pan.pan.value=visibility.pan;node.connect(gain);gain.connect(pan);pan.connect(sfxBus);const v={cue,node,gain,pan,peak,reservation,ending:false};voices.add(v);node.onended=()=>{node.disconnect();gain.disconnect();pan.disconnect();node.buffer=null;voices.delete(v);};node.start();if(!effectsStarted){effectsStarted=true;notify();}stats.starts++;stats.maxVoices=Math.max(stats.maxVoices,voices.size);stats.maxReservedPeak=Math.max(stats.maxReservedPeak,used+peak*reservation);return true;
 }
 function recordCost(start){const cost=performance.now()-start;costs[costCount++%256]=cost;stats.maxFrameMs=Math.max(stats.maxFrameMs,cost);if(cost>2)events.limit=Math.max(16,Math.floor(events.limit*.75));}
 function flush({camera,membership,occluders,time,elapsed,continuous=true,failed=false}){const started=performance.now();stats.frames++;const rows=events.take();stats.inspections+=events.stats.inspected;stats.candidates+=rows.length;if(!allowed||failed||!continuous||context?.state!=='running'){events.fail();stopVoices();recordCost(started);return;}
  for(const v of voices){const vis=audibleCue(v.cue,camera,membership,occluders);if(!vis&&!v.ending){v.ending=true;ramp(v.gain.gain,0,context.currentTime,.06);v.node.stop(context.currentTime+.065);}else if(vis&&!v.ending){ramp(v.gain.gain,v.reservation*vis.gain,context.currentTime);ramp(v.pan.pan,vis.pan,context.currentTime);}}
  const eligible=rows.map(cue=>({cue,visibility:audibleCue(cue,camera,membership,occluders)})).filter(r=>r.visibility).sort((a,b)=>(b.cue.kind==='cannon')-(a.cue.kind==='cannon')||b.visibility.centrality-a.visibility.centrality||b.cue.time-a.cue.time||a.cue.key.localeCompare(b.cue.key));
  stats.eligible+=eligible.length;const bins=new Set(),volleys=new Set();let starts=0;for(const {cue,visibility}of eligible){if(starts>=2)break;if(bins.has(visibility.bin)||volleys.has(cue.volley))continue;if(voices.size>=8||[...voices].filter(v=>v.cue.kind===cue.kind).length>=(cue.kind==='wall'?6:2))continue;const now=performance.now()/1000;if(!budget.available(cue,visibility.bin,now))continue;if(voice(cue,visibility)){budget.accept(cue,visibility.bin,now);starts++;bins.add(visibility.bin);volleys.add(cue.volley);}}
  stats.dropped+=rows.length-starts;recordCost(started);
 }
 function lifecycle(value){if(hidden===Boolean(value))return;hidden=Boolean(value);if(hidden){allowed=false;ownership.set(settings.enabled&&gameReady&&!waitForGesture,false);stop();void context?.suspend().catch(()=>{});}else{nextMusic=nextFx=0;musicProblem=fxProblem='';reconcile('visible');}notify();}
 return{effectsReady:()=>Boolean(allowed&&fx.size&&context?.state==='running'),gesture,toggle,set,begin,flush,fence,settings:()=>({...settings}),status:notify,reconcile:()=>reconcile('online'),lifecycle,fail(e){silenceEffects();fault(e);nextMusic=performance.now()+2000;reconcile('failure');},inspect:()=>({contextState:context?.state,loading,gameReady,generation,lastError,unlocked:permitted,blocked,hidden,usable:usable(),settings:{...settings},ownership:ownership.inspect(),activeVoices:voices.size,fxBuffers:fx.size,music:music?{...music.stats,active:music.active,nodes:music.nodes.size,queuedNodes:[...music.nodes].filter(n=>!n.ending).length,buffers:music.buffers.size,phase:music.position(),coveredSeconds:Math.max(0,(music.scheduledUntil??context.currentTime)-context.currentTime)}:null,loader:loader?{...loader.stats,cacheDisabled:loader.cacheDisabled,encoded:loader.encoded,pending:loader.pending,decodePending:loader.decodePending}:null,events:events.stats,eventTotals:{...events.observations},seen:events.seen.keys.size,cooldowns:budget.entities.size,stats:{...stats,inspectionLimit:events.limit,flushP95:[...costs.slice(0,Math.min(costCount,256))].sort((a,b)=>a-b)[Math.max(0,Math.ceil(Math.min(costCount,256)*.95)-1)]??0,flushP99:[...costs.slice(0,Math.min(costCount,256))].sort((a,b)=>a-b)[Math.max(0,Math.ceil(Math.min(costCount,256)*.99)-1)]??0},mix:{...AUDIO_MIX},sampleRate:context?.sampleRate,baseLatency:context?.baseLatency,outputLatency:context?.outputLatency}),dispose(){disposed=true;clearTimeout(timer);stop();ownership.dispose();context&&(context.onstatechange=null);void context?.close();}};
}
