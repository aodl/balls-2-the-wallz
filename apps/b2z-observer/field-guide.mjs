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
 if(kind==='reservoir'){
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
 function route({topic,offset}){
  const menu=topic===null;
  $('reader-title').textContent=menu?'Menu':'Field Guide';
  $('menu-routes').hidden=!menu;$('help-view').hidden=menu;
  $('reader-back').hidden=history.length<2;
  if(!menu){
   chapter.value=String(topic);
   for(const section of doc.querySelectorAll('[data-guide-chapter]'))section.hidden=section.dataset.guideChapter!==chapter.value;
   if(topic===1)doc.querySelectorAll('.guide-model').forEach(illustrate);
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
  route(history.at(-1));(topic===null?$('help-button'):chapter).focus({preventScroll:true});
 }
 function close(){
  if(!dialog.open)return;
  dialog.close();history=[];refresh();
  const back=opener?.isConnected&&opener.getClientRects().length&&!opener.disabled?opener:$('identify-button');
  back.focus({preventScroll:true});
 }
 $('reader-close').onclick=close;
 $('reader-back').onclick=()=>{history.pop();route(history.at(-1));(history.at(-1).topic===null?$('help-button'):chapter).focus();};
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
 dialog.addEventListener('copy',e=>e.stopPropagation());
 dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();close();}
 });
 return {open:()=>open(0)};
}
