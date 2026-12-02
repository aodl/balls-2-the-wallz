import {createAudioEngine,AUDIO_SETTINGS_KEY} from './audio-engine.mjs';
/** One public master-intent control; browser permission is a separate state. */
export function createAudioUI(doc){const button=doc.getElementById('audio-button');
 let requested=false,next='activate';
 const supported=Boolean(globalThis.AudioContext??globalThis.webkitAudioContext);
 const welcomeOpen=()=>Boolean(doc.querySelector('#reading-layer[open] #welcome-view:not([hidden])'));
 const audio=createAudioEngine({waitForGesture:welcomeOpen(),onStatus(s){
  const muted=!s.settings.enabled;
  const needsActivation=s.blocked||!s.unlocked&&!requested||s.unlocked&&!s.owner;
  const state=muted?'muted':!supported?'unavailable':s.operational?'playing':
   needsActivation?'ready':s.problem&&!s.loading?'interrupted':'starting';
  next=muted||needsActivation?'activate':'mute';
  const label=!supported?'Sound unavailable':next==='mute'?'Mute sound':s.blocked?'Retry sound':'Enable sound';
  button.dataset.muted=String(muted);
  button.dataset.soundState=state;
  button.setAttribute('aria-pressed',String(!muted));
  button.setAttribute('aria-label',label);
  button.setAttribute('aria-description',state==='starting'?'Sound is starting or resuming.':
   state==='interrupted'?s.problem:'');
  button.title=label;
  button.disabled=!supported;
 }});
 button.onclick=e=>{
  if(!e.isTrusted||button.disabled)return;
  if(next==='mute'){requested=false;audio.set({enabled:false});}
  else{requested=true;audio.set({enabled:true},{activate:true});}
 };
 const keyRepeat=e=>{if(e.repeat&&['Enter',' '].includes(e.key))e.preventDefault();};button.addEventListener('keydown',keyRepeat);
 const unlock=e=>{if(!e.isTrusted||e.repeat||e.target?.closest?.('#audio-button')||welcomeOpen()||e.type==='pointerdown'&&(e.button!==0||e.isPrimary===false)||e.type==='keydown'&&['Shift','Alt','Control','Meta','Escape'].includes(e.key))return;if(audio.settings().enabled)requested=true;audio.gesture();};
 doc.addEventListener('pointerdown',unlock,{capture:true,passive:true});doc.addEventListener('keydown',unlock,{capture:true});
 const online=()=>audio.reconcile();globalThis.addEventListener?.('online',online);
 const stored=e=>{if(e.key===AUDIO_SETTINGS_KEY)try{const v=JSON.parse(e.newValue);if(v?.version===2&&typeof v.enabled==='boolean')audio.set({enabled:v.enabled});}catch{}};globalThis.addEventListener?.('storage',stored);
 const dispose=audio.dispose;audio.dispose=()=>{button.removeEventListener('keydown',keyRepeat);doc.removeEventListener('pointerdown',unlock,true);doc.removeEventListener('keydown',unlock,true);globalThis.removeEventListener?.('online',online);globalThis.removeEventListener?.('storage',stored);dispose();};audio.status();return audio;
}
