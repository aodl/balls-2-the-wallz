/** UXR regressions: interaction intent and presentation only; no rules changes. */
import test from'node:test';import assert from'node:assert/strict';
import{Camera}from'../../apps/b2z-observer/camera.mjs';
import{CameraController,focusedOn}from'../../apps/b2z-observer/camera-controller.mjs';
import{playerAnchor}from'../../apps/b2z-observer/player-anchor.mjs';
import{displayedMotion}from'../../apps/b2z-observer/motion-effects.mjs';
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,`${a} != ${b}`);
const camera=()=>{const c=new Camera();c.configure(1000,1000,1440,900,true);c.frameCell(500500);return c;};
test('UXR-06 rapid discrete zoom accumulates pending intent, reverses and clamps',()=>{let now=0;const c=camera(),m=new CameraController(c,{now:()=>now});m.zoom(1.4);now=20;m.update(now);m.zoom(1.4);now=1000;m.update(now);close(c.scale,94.08);m.zoom(1.4);m.zoom(1.4);now=2000;m.update(now);close(c.scale,c.maxScale);m.zoom(1/1.4);m.zoom(1.4);now=3000;m.update(now);close(c.scale,c.maxScale);});
test('UXR-03 off-composition visible cannon is not already focused',()=>{const c=camera();c.pan(200,0);assert.equal(c.cellPoint(500500).visible,true);assert.equal(focusedOn(c,500500),false);});
test('UXR-18 selected cannon relocation invalidates a stable owner anchor',()=>{const c={id:1,cell:1001,account:'a'},v={width:1000,height:1000,torus:true,cannons:new Map([[1,c]]),owner:()=>1};const cache=playerAnchor(),surface={revision:1,layout:{rects:[{owner:1,x:0,y:0,width:3,height:3}]}},a=cache.resolve(v,surface,'a',1,{x:0,y:0});c.cell=600600;surface.revision++;surface.layout.rects=[{owner:1,x:599,y:599,width:3,height:3}];const b=cache.resolve(v,surface,'a',1,{x:0,y:0});assert.ok(b.x>599&&b.x<602);assert.notDeepEqual(a,b);});
test('UXR-07/08 real Trickle travel retains a visible recent path; stationary/camera work cannot refresh it',()=>{const m=displayedMotion();for(let ms=0;ms<=20000;ms+=100)m.sample([{id:1,x:10+ms/100000,y:10}],{width:1000,height:1000,time:ms/100000,wallMs:ms,pixelsPerCell:48});const tails=m.tails(20000);assert.ok(tails.reduce((n,p)=>n+p.distance,0)*48>=6,'visible travelled wake at Trickle');m.sample([{id:1,x:10.2,y:10}],{width:1000,height:1000,time:.2,wallMs:21000,pixelsPerCell:48});assert.equal(m.tails(21000).length,0);});
import{placementIntent,samePlacementContext}from'../../apps/b2z-observer/interaction.mjs';
import{minimapBacking}from'../../apps/b2z-observer/minimap.mjs';
test('UXR-01 placement captures immutable canonical target across revisions/camera changes; fences changed context/identity/gesture',()=>{const context={context:'account/1/move/452578',identity:'epoch-4',sequence:7,revision:'head-a'},hit={kind:'place',cell:452577};const intent=placementIntent(hit,context);hit.cell=451576;assert.equal(intent.cell,452577);assert.ok(Object.isFrozen(intent));assert.equal(samePlacementContext(intent,{...context,revision:'head-b'}),true);for(const change of[{context:'account/1/build/452578'},{identity:'epoch-5'},{sequence:8},{context:'account/1/move/0'}])assert.equal(samePlacementContext(intent,{...context,...change}),false);});
test('UXR-19 minimap DPR is bounded, sharp and independent of canonical geometry',()=>{for(const dpr of[1,1.5,2,3,5]){const b=minimapBacking(164,164/Math.sqrt(3),dpr);assert.ok(b.width<=512&&b.width*b.height<=262144);close(b.width,Math.round(164*Math.min(3,dpr)));}assert.equal(minimapBacking(124,72,2).width,248);});
test('UXR-16 maximum zoom no-op preserves active follow',()=>{const c=camera(),m=new CameraController(c);c.scale=c.maxScale;m.follow(4,'epoch',{x:c.x,y:c.y});const follow=m.following;assert.equal(m.zoom(1.65,50,50,{keepFollow:false}),false);assert.equal(m.following,follow);});
test('UXR-18 minor captures retain map cut; significant displaced territory moves it, with seam-safe centroid',()=>{const v={width:1000,height:1000,torus:true,cannons:new Map([[1,{id:1,account:'a',cell:999999}]]),owner:()=>1},cache=playerAnchor(),surface={revision:1,layout:{rects:[{owner:1,x:998,y:998,width:2,height:2},{owner:1,x:0,y:998,width:2,height:2}]}},a=cache.resolve(v,surface,'a',1,{x:999,y:999});surface.revision++;surface.layout.rects.push({owner:1,x:2,y:999,width:1,height:1});assert.equal(cache.resolve(v,surface,'a',1,{x:0,y:0}),a);surface.revision++;surface.layout.rects=[{owner:1,x:600,y:600,width:20,height:20}];const b=cache.resolve(v,surface,'a',1,{x:0,y:0});assert.ok(b.x>609&&b.x<611);});
for(const rate of[.01,.05,1])test(`UXR-07/08 real ${rate} ticks/s: bounded screen-space travel, reflections, expiry and independent wake`,()=>{const m=displayedMotion();for(let ms=0;ms<=30000;ms+=50){const d=ms/1000*rate,x=d<.3?999.8+d:1000.4-d;m.sample([{id:1,x:(x%1000+1000)%1000,y:10}],{time:ms/1000*rate,wallMs:ms,width:1000,height:1000,torus:true,pixelsPerCell:76});}const tail=m.tails(30000);assert.ok(tail.length<=64);assert.ok(tail.every(p=>p.distance<=1.2&&p.alpha>0&&p.alpha<=1));assert.ok(tail.reduce((s,p)=>s+p.distance,0)<=1.20001);const state=m.inspect();assert.ok(state.tiles<=128&&state.pathPoints<=64);assert.equal(m.tails(31000).length,0);m.reset();assert.equal(m.inspect().pathPoints,0);});
import{wheelZoom}from'../../apps/b2z-observer/camera-controller.mjs';
test('UXR-14 coalesced wheel notches count; fine/ctrl trackpad input remains direct',()=>{close(wheelZoom({deltaY:-200}).factor,wheelZoom({deltaY:-100}).factor**2);assert.equal(wheelZoom({deltaY:-100}).discrete,true);for(const deltaY of[-.5,-3,-17.4,-60])assert.equal(wheelZoom({deltaY}).discrete,false);assert.equal(wheelZoom({deltaY:-100,ctrlKey:true}).discrete,false);assert.equal(wheelZoom({deltaY:-3,deltaMode:1}).discrete,true);});
for(const pace of[.01,.05,1])test(`UXR-07 canonical 31-cell/tick trajectory at ${pace} pace retains a visible, bounded actual path`,()=>{const m=displayedMotion();for(let frame=0;frame<=1200;frame++){const wallMs=frame*1000/60,time=frame/60*pace;m.sample([{id:1,x:10+31*time,y:10}],{time,wallMs,width:1000,height:1000,pixelsPerCell:76});}const t=m.tails(20000),length=t.reduce((n,p)=>n+p.distance,0);assert.ok(length*76*Math.sqrt(2/3)>8);assert.ok(length*76*Math.sqrt(2/3)<=32.01);assert.equal(m.tails(21000).length,0);});
test('UXR-07 slow-rendered Normal frames keep a proven unchanged trajectory suffix; changed trajectories fail safely',()=>{const m=displayedMotion(),tracks=new Map([[1,{vx:31744,vy:0,x0:10240n,y0:10240n}]]),sample=(x,time,wallMs)=>m.sample([{id:1,x,y:10}],{time,wallMs,width:1000,height:1000,pixelsPerCell:76,trajectories:tracks});sample(10,0,0);sample(13.1,.1,100);assert.ok(m.tails(100).length>0,'a verified straight 3.1-cell frame is not a teleport');assert.ok(m.tails(100).reduce((n,p)=>n+p.distance,0)*76*Math.sqrt(2/3)<=32.01);tracks.set(1,{vx:-31744,vy:0,x0:50000n,y0:10240n});sample(16.2,.2,200);assert.equal(m.tails(200).length,0,'a large changed trajectory cannot invent a chord through a reflection');});

import{previewComposition}from'../../apps/b2z-observer/camera-controller.mjs';
function mobileComposition(height=640){const c=new Camera();c.configure(1000,1000,320,height,true);c.scale=64;c.centre(578.5,453.5);const p=c.cellPoint(453578);c.pan(160-p.sx,168-p.sy);return c;}
test('final composition fits a neighbouring Build aimer once without changing canonical cells or zoom',()=>{const c=mobileComposition(),before={...c},rect={left:8,right:312,top:63,bottom:214},target=previewComposition(c,453578,454578,rect);assert.ok(target);assert.equal(c.y,before.y,'pure until CameraController applies the pose');assert.equal(target.scale,64);Object.assign(c,target);const p=c.cellPoint(454578);assert.ok(p.sy-60>=rect.top-1e-8&&p.sy+60<=rect.bottom+1e-8);assert.equal(previewComposition(c,453578,454578,rect),null,'no repeated recentering');assert.equal(focusedOn(c,453578,{top:124,safeTop:63}),true,'use the actual unobstructed header bound');});
test('keyboard composition retains source and preview in a bounded free strip and clamps scale',()=>{const c=mobileComposition(300),rect={left:8,right:312,top:63,bottom:136},target=previewComposition(c,453578,454578,rect,{interactive:false});assert.ok(target);assert.ok(target.scale>=c.fitScale&&target.scale<=64);Object.assign(c,target);for(const cell of[453578,454578]){const p=c.cellPoint(cell);assert.ok(p.sy-c.scale*.60-2>=rect.top-1e-7);assert.ok(p.sy+c.scale*.17+2<=rect.bottom+1e-7);}});
test('contracted composition fits the cannon between the editor strip and payment panel',()=>{
 const camera=mobileComposition(430),cell=453578,rect={left:8,right:382,top:116,bottom:148};
 const target=previewComposition(camera,cell,cell,rect,{interactive:false});
 assert.ok(target&&target.scale<camera.scale);
 Object.assign(camera,target);
 const p=camera.cellPoint(cell);
 assert.ok(p.sy-camera.scale*.60-2>=rect.top-1e-7);
 assert.ok(p.sy+camera.scale*.17+2<=rect.bottom+1e-7);
});
test('Focus and its settled predicate share the clear area above the narrow payment panel',()=>{
 const camera=mobileComposition(),cell=453578;
 const panel={left:8,right:312,top:179,bottom:473};
 const options={top:124,safeTop:64,expanded:true,obstacles:[panel]};
 const motion=new CameraController(camera,{reducedMotion:()=>true});
 assert.equal(motion.focus(cell,options),true);
 assert.ok(camera.cellPoint(cell).sy+42<panel.top);
 assert.equal(focusedOn(camera,cell,options),true);
});
test('a narrow Build fits the source and full touch radius without moving the toolbar',()=>{
 const camera=mobileComposition(),source=453578,site=453579,rect={left:8,right:312,top:56,bottom:179};
 const target=previewComposition(camera,source,site,rect,{fitInteractive:true});
 assert.ok(target&&target.scale<camera.scale);
 Object.assign(camera,target);
 const p=camera.cellPoint(site),c=camera.cellPoint(source);
 assert.ok(p.sy-60>=rect.top-1e-7&&p.sy+60<=rect.bottom+1e-7);
 assert.ok(c.sy-camera.scale*.60-2>=rect.top-1e-7&&c.sy+camera.scale*.17+2<=rect.bottom+1e-7);
});
test('preview accommodation is seam-safe and declines distant pairs that cannot fit',()=>{const c=mobileComposition();c.centre(.5,.5);const rect={left:8,right:312,top:63,bottom:214},before={x:c.x,y:c.y};const target=previewComposition(c,0,999,rect);assert.ok(target);assert.ok(Math.abs(((target.x-before.x+1500)%1000)-500)<10);assert.equal(previewComposition(c,0,500500,rect),null);});

test('the board describes both keyboard controls and Ball selection once',async()=>{
 const {readFile}=await import('node:fs/promises');
 const html=await readFile(new URL('../../apps/b2z-observer/index.html',import.meta.url),'utf8');
 const board=html.match(/<canvas\b[^>]*\bid="board"[^>]*>/)[0];
 const descriptions=[...board.matchAll(/\baria-describedby="([^"]+)"/g)];
 assert.deepEqual(descriptions.map(m=>m[1]),['arena-keys board-help']);
 assert.match(html,/<p id="arena-keys"[^>]*>[^<]*Alt plus arrow keys[^<]*Aim with bracket keys/);
 assert.match(html,/<p id="board-help"[^>]*>[^<]*Press B[^<]*Ctrl-click/);
});
