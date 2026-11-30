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
 if(kind==='ball'){
  ctx.fillStyle='#d9e9e7';ctx.beginPath();ctx.arc(76,61,10,0,2*Math.PI);ctx.fill();
  ctx.strokeStyle='#a2d8c5';ctx.lineWidth=3;ctx.beginPath();ctx.arc(76,61,16,0,2*Math.PI);ctx.stroke();
  ctx.beginPath();ctx.moveTo(89,53);ctx.lineTo(103,45);ctx.lineTo(96,56);ctx.moveTo(103,45);ctx.lineTo(90,45);ctx.stroke();
 }else if(kind==='island'){
  ctx.save();ctx.translate(43,28);ctx.scale(.50,.50);
  for(const [x,z] of [[0,0],[1,0],[0,1]])face([[x-1,0,z-1],[x,0,z-1],[x,0,z],[x-1,0,z]],'#527268');
  ctx.restore();ctx.fillStyle='#e4eeeb';ctx.beginPath();ctx.arc(83,54,5,0,2*Math.PI);ctx.fill();
 }else if(kind==='reservoir'){
  const corners=[[-.5,0,-.5],[.5,0,-.5],[.5,0,.5],[-.5,0,.5]];
  face(corners,'#273741');ctx.save();ctx.clip();
  const surface=corners.map(([x,,z])=>[x,-EXCAVATION_DEPTH/2,z]);
  face(surface,'#394594');face([corners[0],corners[1],surface[1],surface[0]],'#192230');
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

export function fieldGuide(doc,{refresh,account,inspect}){
 const $=id=>doc.getElementById(id),dialog=$('reading-layer'),chapter=$('guide-chapter');
 let opener=null,history=[];
 const rail=$('chapter-rail');
 const links=Array.from(chapter.options,option=>{
  const button=doc.createElement('button');button.type='button';button.textContent=option.text;
  button.onclick=()=>open(Number(option.value));rail.append(button);return button;
 });
 const chapterFocus=()=>rail.offsetWidth?links[chapter.selectedIndex]:chapter;
 function route({topic,offset}){
  const menu=topic===null;
  $('reader-title').textContent=menu?'Menu':'Field Guide';
  $('menu-routes').hidden=!menu;$('help-view').hidden=menu;
  $('reader-back').hidden=history.length<2;
  if(!menu){
   chapter.value=String(topic);
   for(const section of doc.querySelectorAll('[data-guide-chapter]'))section.hidden=section.dataset.guideChapter!==chapter.value;
   links.forEach((button,i)=>{if(i===topic)button.setAttribute('aria-current','page');else button.removeAttribute('aria-current');});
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
  route(history.at(-1));(topic===null?$('help-button'):chapterFocus()).focus({preventScroll:true});
 }
 function close(){
  if(!dialog.open)return;
  dialog.close();history=[];refresh();
  const back=opener?.isConnected&&opener.getClientRects().length&&!opener.disabled?opener:$('identify-button');
  back.focus({preventScroll:true});
 }
 $('reader-close').onclick=close;
 $('reader-back').onclick=()=>{history.pop();route(history.at(-1));(history.at(-1).topic===null?$('help-button'):chapterFocus()).focus();};
 $('identify-button').onclick=e=>open(null,e.currentTarget);
 $('help-button').onclick=()=>open(0);
 $('about-action').onclick=e=>{
  const heading=$('guide-'+e.currentTarget.dataset.topic);
  open(Number(heading.closest('[data-guide-chapter]').dataset.guideChapter),e.currentTarget);
  const article=$('guide-article');
  article.scrollTop+=heading.getBoundingClientRect().top-article.getBoundingClientRect().top-8;
 };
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
 return {open:()=>open(0)};
}
