// The reader owns navigation and input while the underlying composer continues
// observing current authority. A chapter change never opens or submits a quote.
import {Color} from 'three';
import {structureGeometry} from './structure-geometry.mjs';
import {EXCAVATION_DEPTH} from './reservoir-occupancy.mjs';
import {isometricBasis} from './isometric-projection.mjs';

function illustrate(canvas){
 const ctx=canvas.getContext('2d');
 if(!ctx||canvas.dataset.drawn)return;
 const basis=isometricBasis(),kind=canvas.dataset.kind;
 function face(points,ink){
  ctx.beginPath();
  for(const [i,[x,y,z]] of points.entries()){
   const p=basis.project(x,z,y);
   ctx[i?'lineTo':'moveTo'](84+p.x*100,62+p.y*100);
  }
  ctx.closePath();ctx.fillStyle=ink;ctx.fill();
 }
 // Orthographic diagrams share the camera basis and the model's excavation depth.
 if(kind==='spacing'){
  // Plan view keeps the seven blocked rows and the measured separation legible.
  const step=21,left=75,top=8;
  for(let y=-3;y<=3;y++)for(let x=-3;x<=4;x++){
   const px=left+(x+3)*step,py=top+(y+3)*step;
   ctx.fillStyle=x===4?'#29373b':'#456b68';
   if(y===0&&x===4)ctx.fillStyle='#eac88e';
   ctx.fillRect(px,py,step-2,step-2);
   if(y===0&&x>=0){
    ctx.fillStyle=x===4?'#182020':'#fff';ctx.textAlign='center';
    ctx.font='bold 15px sans-serif';ctx.fillText(String(x),px+9,py+15);
   }
  }
 }else if(kind==='connected'){
  const tile=(x,y,colour)=>{
   face([[x-.45,0,y-.45],[x+.45,0,y-.45],[x+.45,0,y+.45],[x-.45,0,y+.45]],colour);
  };
  ctx.save();ctx.translate(70,47);ctx.scale(.15,.15);
  for(const x of [-3,-2,-1,0,2,3])for(const y of [0,1])tile(x,y,x<1?'#7ca79a':'#455756');
  const at=basis.project(-2,0,0);
  ctx.fillStyle='#e5f0ee';ctx.beginPath();ctx.arc(84+at.x*100,62+at.y*100,24,0,Math.PI*2);ctx.fill();
  ctx.restore();
  const launcher=canvas.ownerDocument.createElement('canvas');
  launcher.width=168;launcher.height=112;launcher.dataset.kind='cannon';illustrate(launcher);
  const centre=basis.project(0,0,0);
  ctx.drawImage(launcher,70+(84+100*centre.x)*.15-12,47+(62+100*centre.y)*.15-9,24,16);
 }else if(kind==='basins'||kind==='aim-handle'){
  for(const [i,item] of (kind==='basins'?['dry','reservoir']:['cannon']).entries()){
   const model=canvas.ownerDocument.createElement('canvas');model.width=168;model.height=112;model.dataset.kind=item;illustrate(model);
   ctx.drawImage(model,kind==='basins'?i*82:0,kind==='basins'?20:0,kind==='basins'?94:135,kind==='basins'?70:94);
  }
  if(kind==='aim-handle'){
   const projected=x=>{const p=basis.project(x,0,.282);return [(84+p.x*100)*135/168,(62+p.y*100)*94/112];};
   const muzzle=projected(.421),handle=projected(1.18);
   ctx.strokeStyle='#a2d8c5';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(...muzzle);ctx.lineTo(...handle);ctx.stroke();
   ctx.beginPath();ctx.arc(...handle,7,0,Math.PI*2);ctx.stroke();
  }
 }else if(kind==='ball'){
  ctx.fillStyle='#d9e9e7';ctx.beginPath();ctx.arc(76,61,10,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle='#a2d8c5';ctx.lineWidth=3;ctx.beginPath();ctx.arc(76,61,16,0,2*Math.PI);ctx.stroke();
  ctx.beginPath();ctx.moveTo(89,53);ctx.lineTo(103,45);ctx.lineTo(96,56);ctx.moveTo(103,45);ctx.lineTo(90,45);ctx.stroke();
 }else if(kind==='island'){
  ctx.save();ctx.translate(43,28);ctx.scale(.50,.50);
  for(const [x,z] of [[0,0],[1,0],[0,1]])face([[x-1,0,z-1],[x,0,z-1],[x,0,z],[x-1,0,z]],'#527268');
  ctx.restore();ctx.fillStyle='#e4eeeb';ctx.beginPath();ctx.arc(83,54,5,0,2*Math.PI);ctx.fill();
 }else if(kind==='reservoir'||kind==='dry'){
  const corners=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5]];
  face(corners,'#273741');ctx.save();ctx.clip();
  const surface=corners.map(([x,,z])=>[x,-EXCAVATION_DEPTH/2,z]);
  face(surface,kind==='dry'?'#171d25':'#394594');face([corners[0],corners[1],surface[1],surface[0]],'#192230');
  ctx.restore();
 }else{
  const parts=structureGeometry(kind==='diverter'?'deflector':'cannon'),faces=[];
  for(const mesh of Object.values(parts)){
   const {position,normal,color,accentChannel}=mesh.attributes;
   for(let j=0;j<mesh.index.count;j+=3){
    const ix=mesh.index.getX(j),points=[];
    for(let k=0;k<3;k++){const n=mesh.index.getX(j+k);points.push([position.getX(n),position.getY(n),position.getZ(n)]);}
    const tint=accentChannel.getX(ix)?new Color('#88d5c5'):new Color().fromBufferAttribute(color,ix);
    tint.multiplyScalar(.68+.72*Math.max(0,normal.getY(ix)-normal.getX(ix)*.3));
    faces.push({points,ink:tint.getStyle(),depth:points.reduce((s,[x,y,z])=>s+x+y+z,0)});
   }
   mesh.dispose();
  }
  for(const f of faces.sort((a,b)=>a.depth-b.depth))face(f.points,f.ink);
 }
 canvas.dataset.drawn='true';
}

// Contextual routes share the Guide's dialog and history. The composer owns all packet bytes.
export const actionTopics={
 join:{title:'Join',name:'About joining',chapter:0,choice:'Choose your sending account and initial aim. Your first Cannon and one Ball appear at an automatically chosen site.',rule:'Pointing at a tile does not choose the automatic site.'},
 fire:{title:'Fire Balls',name:'About firing Balls',chapter:2,choice:'Set its aim and choose the maximum number of Balls to request.',rule:'Capacity and processing conditions can limit fulfilment. An optional Shout is public on-chain text.'},
 revive:{title:'Revive a dormant Cannon',name:'About reviving this Cannon',chapter:2,choice:'Choose the Cannon, aim and maximum number of Balls to request.',rule:'Revive before the Cannon expires. A dormant Cannon cannot move, and Ball capacity can limit fulfilment.'},
 cannon:{title:'Build a Cannon',name:'About building a Cannon',chapter:2,choice:'Choose an eligible owned tile and the initial aim and Ball request.',rule:'Choose a tile at least four tiles from every other Cannon or Diverter. Other site checks still apply. A preview is not a reservation.'},
 diverter:{title:'Build a Diverter',name:'About building a Diverter',chapter:2,choice:'Choose the exact proposed tile and facing shown by the preview.',rule:'Facing and hit side determine how friendly and enemy Balls turn or reflect. The preview does not reserve the site.'},
 reservoir:{title:'Build a Reservoir',name:'About building a Reservoir',chapter:1,choice:'The dry preview marks the exact proposed tile. Completed neighbouring basins join visually.',rule:'A Reservoir has no resources or score of its own. Balls pass over it unchanged. The preview does not reserve the tile.'},
 moveCannon:{title:'Move a Cannon',name:'About moving this Cannon',chapter:2,choice:'Review the proposed tile or select another eligible destination. The memo identifies the Cannon and tile.',rule:'The move does not launch Balls or reserve its destination. An optional Shout is public on-chain text.'},
 moveDiverter:{title:'Move a Diverter',name:'About moving this Diverter',chapter:2,choice:'Review the proposed tile or select another eligible destination. The Diverter keeps its facing.',rule:'Use Reorient to change its facing. A preview does not reserve the site. An optional Shout is public on-chain text.'},
 reorient:{title:'Reorient a Diverter',name:'About reorienting this Diverter',chapter:2,choice:'Choose a different direction. Use the preview and the compass to check the facing.',rule:'Reorient keeps the Diverter on its existing cell. An optional Shout is public on-chain text.'},
};

export function fieldGuide(doc,{refresh,account,lookup,inspect,showTransfer}){
 const $=id=>doc.getElementById(id),dialog=$('reading-layer'),chapter=$('guide-chapter');
 let opener=null,history=[];
 const about=$('action-about');
 const rail=$('chapter-rail');
 const links=Array.from(chapter.options,option=>{
  const button=doc.createElement('button');button.type='button';button.textContent=option.text;
  button.onclick=()=>open(Number(option.value));rail.append(button);return button;
 });
 const contextualOption=doc.createElement('option');
 contextualOption.value='about';contextualOption.disabled=true;contextualOption.hidden=true;
 chapter.append(contextualOption);
 const chapterFocus=()=>about.hidden?(rail.offsetWidth?links[chapter.selectedIndex]:chapter):$('action-about-title');
 function route({topic,offset}){
  const welcome=topic==='welcome',menu=topic===null,action=typeof topic==='string'?actionTopics[topic]:null;
  about.hidden=!action;
  if(action){
   $('action-about-title').textContent=action.title;
   $('action-about-choice').textContent=action.choice;
   $('action-about-rule').textContent=topic==='reservoir'&&!$('competitive-reservoir').hidden?
    'Each owned tile counts toward your rank. Enemy capture destroys it. Balls pass over water unchanged. The preview does not reserve the tile.':action.rule;
  }
  showTransfer(action?topic:null);
  $('reader-title').textContent=welcome?'Welcome':menu?'Menu':'Field Guide';
  $('menu-routes').hidden=!menu;$('help-view').hidden=menu||welcome;$('welcome-view').hidden=!welcome;
  $('reader-back').hidden=history.length<2;
  if(!menu&&!welcome){
   if(action)contextualOption.textContent=action.title;
   chapter.value=action?'about':String(topic);
   for(const section of doc.querySelectorAll('[data-guide-chapter]'))section.hidden=Boolean(action)||section.dataset.guideChapter!==chapter.value;
   links.forEach((button,i)=>{if(i===(action?.chapter??topic))button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
   doc.querySelectorAll('[data-guide-chapter="'+topic+'"] canvas').forEach(illustrate);
   $('guide-article').scrollTop=offset;
  }
 }
 function open(topic,trigger){
  if(!dialog.open){
   opener=trigger??doc.activeElement;history=[];
   doc.dispatchEvent(new Event('b2z-reader-open'));dialog.showModal();
  }
  const previous=history.at(-1);
  if(previous)previous.offset=$('guide-article').scrollTop;
  if(!previous||previous.topic!==topic)history.push({topic,offset:0});
  route(history.at(-1));focusRoute(topic);
 }
 function focusRoute(topic){
  const target=topic==='welcome'?$('welcome-explore'):topic===null?$('help-button'):typeof topic==='string'?$('action-about-title'):chapterFocus();
  target.focus({preventScroll:true});
 }
 function close(){
  if(!dialog.open)return;
  dialog.close();history=[];showTransfer(null);refresh();
  if(opener===$('account-help')&&opener.closest('#account-layer')&&!$('account-layer').open)$('account-layer').showModal();
  const back=opener?.isConnected&&opener.getClientRects().length&&!opener.closest('[hidden],[inert]')&&!opener.disabled?opener:$('identify-button');
  back.focus({preventScroll:true});
 }
 $('reader-close').onclick=close;
 $('menu-welcome').onclick=()=>open('welcome');
 $('welcome-explore').onclick=close;
 $('welcome-guide').onclick=()=>open(0);
 $('welcome-account').onclick=()=>{close();lookup();};
 $('reader-back').onclick=()=>{history.pop();route(history.at(-1));focusRoute(history.at(-1).topic);};
 $('identify-button').onclick=e=>open(null,e.currentTarget);
 $('help-button').onclick=()=>open(0);
 $('about-action').onclick=e=>open(e.currentTarget.dataset.topic,e.currentTarget);
 $('about-payments').onclick=()=>open(4);
 chapter.onchange=()=>open(Number(chapter.value));
 $('menu-account').onclick=()=>{close();account();};
 for(const button of [$('inspect-ownership'),$('menu-inspect')])button.onclick=()=>{close();inspect();};
 const desktop=matchMedia('(min-width:701px) and (min-height:481px)');
 desktop.addEventListener('change',()=>{
  if(dialog.open&&!$('help-view').hidden&&(!dialog.contains(doc.activeElement)||!doc.activeElement.getClientRects().length))
   chapterFocus().focus({preventScroll:true});
 });
 doc.addEventListener('keydown',e=>{
  if(dialog.open&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();close();}
 },true);
 dialog.addEventListener('copy',e=>e.stopPropagation());
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();
 });
 let visited=false;
 return {open:()=>open(0),accountHelp(){
  if($('account-layer').open)$('account-layer').close();
  open(4,$('account-help'));
 },firstVisit(storage){
  if(visited)return;
  visited=true;
  const preference='B2Z-welcome-seen-v1';
  try{
   if(storage?.getItem(preference))return;
   let returning=false;
   for(let i=0;i<(storage?.length??0);i++){
    if(/^(BTZ-identify-v1:|B2Z-(view|activity)-v1:)/.test(storage.key(i))){returning=true;break;}
   }
   storage?.setItem(preference,'1');
   if(returning)return;
  }catch{/* Session dismissal also works with device storage unavailable. */}
  open('welcome',$('board'));
 }};
}
