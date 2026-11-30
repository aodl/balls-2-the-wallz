/** UX-04/05/11/12. One presentation owner; no observer, quote or game mutations. */
const delta=(a,b,size,torus)=>torus?((b-a+size/2)%size+size)%size-size/2:b-a;
const pose=c=>({x:c.x,y:c.y,scale:c.scale});
/** UXR-03/21: one working composition for Focus and its disabled predicate. */
export function focusComposition(camera,{top=74,safeTop=top,expanded=false,obstacles=[],aimLane=null}={}){
 const {width:w,height:h}=camera.viewport,narrow=w<=700;
 let sx=narrow?w/2:Math.max(90,(w-380)/2);
 let sy=narrow?Math.min(top+44,h*.27):Math.max(top+80,h*.40);
 for(const r of obstacles){
  if(r&&sx+42>r.left&&sx-42<r.right&&sy+42>r.top&&sy-42<r.bottom&&r.top-43>=safeTop+32)sy=r.top-43;
 }
 // An ordinary cannon is about .8 projected cells across; favour a readable
 // 50–64px silhouette without globally changing model size or hitboxes.
 const scale=Math.min(camera.maxScale,Math.max(camera.fitScale,narrow?64:76,Math.min(88,Math.min(w,h)*.1)));
 if(aimLane){
  // The lane already excludes the pane, editor and compass. Centre the
  // entire 120px aiming orbit within it, including its touch target.
  sx=(aimLane.left+aimLane.right)/2;sy=(aimLane.top+aimLane.bottom)/2;
 }
 return{sx,sy,scale,top,safeTop,expanded,obstacles};
}
export function focusedOn(camera,cell,options={}){
 if(cell===null||cell===undefined)return false;
 const {sx,sy,scale,safeTop,obstacles}=focusComposition(camera,options),p=camera.cellPoint(cell),{width,height}=camera.viewport;
 if(options.aimLane){
  const lane=options.aimLane,r=Math.max(60,camera.scale*.62+2);
  return p.visible&&camera.scale>=scale*.92&&p.sx-r>=lane.left-.5&&p.sx+r<=lane.right+.5
   &&p.sy-r>=lane.top-.5&&p.sy+r<=lane.bottom+.5;
 }
 const tolerance=Math.min(76,width*.12);
 return camera.scale>=scale*.92&&p.visible&&Math.abs(p.sx-sx)<=tolerance&&Math.abs(p.sy-sy)<=64&&p.sy>=safeTop+32&&p.sy<=height-70&&!obstacles.some(r=>r&&p.sx+42>r.left&&p.sx-42<r.right&&p.sy+42>r.top&&p.sy-42<r.bottom);
}
/** One explicit action/target/viewport accommodation, using Camera's projection.
 * Includes the actual source and preview, never changes a draft or world. */
export function previewComposition(camera,sourceCell,previewCell,rect,{interactive=true,fitInteractive=false}={}){
 const c=Object.assign(Object.create(Object.getPrototypeOf(camera)),camera),pad=2;
 const bounds=()=>{const a=c.cellPoint(sourceCell),b=c.cellPoint(previewCell??sourceCell),body=c.scale*.62+pad,top=c.scale*.60+pad,bottom=c.scale*.17+pad,r=Math.max(60,c.scale*.62);
  return{left:Math.min(a.sx-body,b.sx-(interactive?r:body)),right:Math.max(a.sx+body,b.sx+(interactive?r:body)),top:Math.min(a.sy-top,b.sy-(interactive?r:top)),bottom:Math.max(a.sy+bottom,b.sy+(interactive?r:bottom))};};
 let box=bounds(),w=rect.right-rect.left,h=rect.bottom-rect.top;
 if(w<=0||h<=0)return null;
 if(!interactive&&(box.right-box.left>w||box.bottom-box.top>h)){
  // The screen-space margins do not shrink with the world scale.
  const fit=Math.min((w-2*pad)/(box.right-box.left-2*pad),(h-2*pad)/(box.bottom-box.top-2*pad));
  if(fit<=0)return null;
  c.scale*=fit*.98;c.constrain();box=bounds();
 }
 if(interactive&&fitInteractive&&(box.right-box.left>w||box.bottom-box.top>h)){
  // The target's touch radius is fixed. Only its distance from the source
  // and the projected structure size decrease with zoom.
  let low=c.fitScale,high=c.scale;
  c.scale=low;box=bounds();
  if(box.right-box.left>w||box.bottom-box.top>h)return null;
  for(let i=0;i<10;i++){
   c.scale=(low+high)/2;box=bounds();
   if(box.right-box.left<=w&&box.bottom-box.top<=h)low=c.scale;
   else high=c.scale;
  }
  c.scale=low;box=bounds();
 }
 if(box.right-box.left>w||box.bottom-box.top>h)return null;
 const dx=box.left<rect.left?rect.left-box.left:box.right>rect.right?rect.right-box.right:0,dy=box.top<rect.top?rect.top-box.top:box.bottom>rect.bottom?rect.bottom-box.bottom:0;
 if(!dx&&!dy&&c.scale===camera.scale)return null;
 c.pan(dx,dy);return pose(c);
}
/** UXR-14: preserve coalesced notch magnitude; fine trackpad deltas stay direct. */
export function wheelZoom({deltaY,deltaMode=0,ctrlKey=false},height=800){
 const amount=deltaY*(deltaMode===1?16:deltaMode===2?height:1),n=Math.abs(deltaY);
 return{factor:Math.exp(-Math.max(-500,Math.min(500,amount))*.002),discrete:deltaMode!==0||(!ctrlKey&&Number.isInteger(deltaY)&&n>=40&&(n%40===0||n%100===0))};
}
export class CameraController{
 constructor(camera,{now=()=>performance.now(),reducedMotion=()=>false,onSettled=()=>{},onChange=()=>{}}={}){this.camera=camera;this.now=now;this.reducedMotion=reducedMotion;this.onSettled=onSettled;this.onChange=onChange;this.animation=null;this.rotation=null;this.following=null;this.lastFrame=null;}
 target(fn){const c=Object.assign(Object.create(Object.getPrototypeOf(this.camera)),this.camera);fn(c);return pose(c);}
 sample(now){
  const a=this.animation;if(!a)return false;const c=this.camera,p=Math.max(0,Math.min(1,(now-a.start)/a.duration)),e=p*p*(3-2*p);
  c.scale=p===1?a.to.scale:a.from.scale===a.to.scale?a.from.scale:Math.exp(Math.log(a.from.scale)+(Math.log(a.to.scale)-Math.log(a.from.scale))*e);c.constrain();
  c.centre(a.from.x+a.dx*e,a.from.y+a.dy*e);
  if(a.anchor){const q=c.world(a.anchor.sx,a.anchor.sy);c.centre(c.x+a.anchor.x-q.x,c.y+a.anchor.y-q.y);}
  if(p===1){this.animation=null;this.onSettled(pose(c));this.onChange();}return true;
 }
 go(target,{owner='command',duration,keepFollow=false,anchor=null}={}){
  const now=this.now();this.sample(now);this.animation=null;if(!keepFollow)this.stopFollow();const c=this.camera,from=pose(c),to=this.target(d=>{Object.assign(d,target);d.constrain();}),dx=delta(from.x,to.x,c.width,c.torus),dy=delta(from.y,to.y,c.height,c.torus);
  if(![from.x,from.y,from.scale,to.x,to.y,to.scale].every(Number.isFinite)||c.width<=0||c.height<=0)return false;
  if(!dx&&!dy&&Math.abs(from.scale-to.scale)<1e-10){this.onChange();return false;}
  duration=this.reducedMotion()?0:duration??Math.min(380,220+Math.hypot(dx,dy)*.12+Math.abs(Math.log(to.scale/from.scale))*35);
  if(duration<=0){Object.assign(c,to);c.constrain();if(anchor){const q=c.world(anchor.sx,anchor.sy);c.centre(c.x+anchor.x-q.x,c.y+anchor.y-q.y);}this.onSettled(pose(c));this.onChange();return true;}
  this.animation={owner,from,to,dx,dy,start:now,duration,anchor};this.onChange();return true;
 }
 cancel({follow=false}={}){this.sample(this.now());this.animation=null;if(follow)this.stopFollow();this.onChange();}
 manual(){this.cancel({follow:true});}
 stopFollow(){this.following=null;if(this.animation?.owner==='follow-entry')this.animation=null;}
 focus(cell,options={}){
  const {sx,sy,scale}=focusComposition(this.camera,options);const target=this.target(c=>{c.frameCell(cell);c.scale=options.aimLane?scale:Math.max(c.scale,scale);c.constrain();const p=c.cellPoint(cell);c.pan(sx-p.sx,sy-p.sy);});return this.go(target,{owner:'focus'});
 }
 territory(frame,rect){if(!frame)return false;const scale=Math.max(this.camera.fitScale,Math.min(this.camera.maxScale,(rect.right-rect.left)/(frame.projectedWidth+1.5),(rect.bottom-rect.top)/(frame.projectedHeight+1.5)));return this.go(this.target(c=>{c.scale=scale;c.centre(frame.x,frame.y);c.pan((rect.left+rect.right-c.viewport.width)/2,(rect.top+rect.bottom-c.viewport.height)/2);}),{owner:'entry'});}
 overview(anchor){return this.go({...anchor,scale:this.camera.fitScale},{owner:'overview'});}
 zoom(factor,sx=this.camera.viewport.width/2,sy=this.camera.viewport.height/2,{keepFollow=true,world=null,duration}={}){
  if(!Number.isFinite(factor)||factor<=0)return false;
  const intended=this.animation?.owner==='zoom'?this.animation.to.scale:this.camera.scale;
  this.sample(this.now());const c=this.camera,scale=Math.max(c.fitScale,Math.min(c.maxScale,intended*factor));
  // A maximum-zoom command is a true no-op, including follow/selection state.
  if(Math.abs(scale-intended)<1e-10)return false;
  const p=world??c.world(sx,sy),target=this.target(d=>d.zoom(scale/d.scale,sx,sy));return this.go({...target,scale},{owner:'zoom',keepFollow,anchor:{...p,sx,sy},duration});
 }

 follow(id,identity,point){
  this.cancel({follow:true});this.following={id,identity,time:null};if(point)this.go({x:point.x,y:point.y,scale:this.camera.scale},{owner:'follow-entry',keepFollow:true,duration:this.reducedMotion()?0:260});
 }
 rotateNorthTo(direction){
  if(!Number.isInteger(direction)||direction<1||direction>3)return false;
  // Compose repeated input against the intended cardinal pose while the
  // display catches up. A button names North's new screen position.
  const angle=this.rotation?.target??this.camera.angle;
  const quarter=Math.round(-angle/(Math.PI/2));
  return this.rotate((quarter-direction+8)%4);
 }
 rotate(quarter){
  if(!Number.isInteger(quarter)||quarter<0||quarter>3)return false;
  const now=this.now(),c=this.camera;this.sampleRotation(now);this.cancel();
  const target=-quarter*Math.PI/2,turn=((target-c.angle+Math.PI)%(2*Math.PI)+2*Math.PI)%(2*Math.PI)-Math.PI;
  if(Math.abs(turn)<1e-10||this.reducedMotion()){c.angle=target;this.rotation=null;this.onSettled(pose(c));this.onChange();}
  else this.rotation={from:c.angle,turn,target,start:now};
  return true;
 }
 sampleRotation(now){
  if(!this.rotation)return false;
  const r=this.rotation,t=Math.max(0,Math.min(1,(now-r.start)/320));
  this.camera.angle=t===1?r.target:r.from+r.turn*t*t*(3-2*t);
  if(t===1){this.rotation=null;this.onSettled(pose(this.camera));this.onChange();}
  return true;
 }
 update(now,{point,time,identity}={}){
  const elapsed=this.lastFrame===null?0:Math.min(.1,Math.max(0,(now-this.lastFrame)/1000));this.lastFrame=now;
  if(this.following&&identity!==undefined&&(this.following.identity!==identity||!point)){this.cancel({follow:true});return;}
  const rotating=this.sampleRotation(now);if(this.sample(now)||rotating)return;
  const f=this.following,c=this.camera;if(!f||!point||time===f.time)return;if(f.time!==null&&time<f.time){this.stopFollow();return;}f.time=time;
  const p=c.point(point.x,point.y),sx=p.sx-c.viewport.width/2,sy=p.sy-c.viewport.height*.46,radius=32;
  if(Math.hypot(sx,sy)<=radius)return;
  const k=this.reducedMotion()?1:1-Math.exp(-elapsed/.12),fraction=1-radius/Math.hypot(sx,sy),q=c.world(c.viewport.width/2+sx*fraction,c.viewport.height/2+sy*fraction);
  c.centre(c.x+(q.x-c.x)*k,c.y+(q.y-c.y)*k);
 }
 zoomAvailability(){const c=this.camera,s=Math.max(c.fitScale,Math.min(c.maxScale,this.animation?.to.scale??c.scale)),e=Math.max(1e-10,c.maxScale*1e-9);return{in:s<c.maxScale-e,out:s>c.fitScale+e,overview:s>c.fitScale+e};}
 get active(){return Boolean(this.animation||this.rotation);}
}
