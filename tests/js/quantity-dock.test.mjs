import test from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{quantityPlacement,quantityDockStrip}from'../../apps/b2z-observer/quantity-placement.mjs';
import{Camera}from'../../apps/b2z-observer/camera.mjs';import{aimingArrow}from'../../apps/b2z-observer/guide-clearance.mjs';import{screenToWorld}from'../../apps/b2z-observer/headings.mjs';
const pose=JSON.parse(readFileSync(new URL('../fixtures/quantity-live-geometry.json',import.meta.url))),dock={left:10,top:526,right:140,bottom:572,width:130,height:46};
function input(degrees=347.15){const c=new Camera();c.configure(1000,1000,320,640,true);Object.assign(c,{x:pose.camera[0],y:pose.camera[1],scale:pose.camera[2]});const a=screenToWorld(degrees),p=c.cellPoint(0),end=c.screen(p.x+Math.cos(a*Math.PI/180),p.y+Math.sin(a*Math.PI/180));return{origin:pose.origin,direction:{x:end.x-p.sx,y:end.y-p.sy},width:130,height:46,scale:64,viewport:{width:320,height:640},top:67,obstacles:Object.values(pose.rects),arrow:aimingArrow(c,{cannon:{cell:0},angle:a},Object.values(pose.rects).slice(0,3))?.screen??[],dock};}
test('retained347.15 pose falls back to a reserved control-rail dock, never a guessed additional slot',()=>{const diagnostics=[];const i=input(),r=quantityPlacement({...i,diagnostics});assert.equal(r.mode,'dock');assert.deepEqual(r.rect,dock);assert.equal(diagnostics.length,13);assert(diagnostics.every(x=>!x.accepted));});
test('complete sub-degree sweep in both directions, all previous-slot histories, retains available measured dock',()=>{for(const sign of[1,-1]){let previous=null;for(let n=0;n<3600;n++){const deg=((sign*n/10)%360+360)%360,r=quantityPlacement({...input(deg),previous});assert(r,`${deg} missing`);assert(r.rect.left>=8&&r.rect.right<=312&&r.rect.top>=67&&r.rect.bottom<=632);previous=r;}}});
test('constrained dock is heading-independent; focus/pointer lock preserves the existing actual target',()=>{const i=input(),r=quantityPlacement({...i,preferDock:true});for(let n=0;n<360;n++){assert.deepEqual(quantityPlacement({...input(n),preferDock:true}),r);assert.deepEqual(quantityPlacement({...input(n),previous:r,locked:true}),r);}const floating=quantityPlacement({...i,viewport:{width:1440,height:900},obstacles:[],origin:{x:500,y:400},arrow:[]});assert.equal(floating.mode,'floating');assert.deepEqual(quantityPlacement({...i,previous:floating,locked:true,viewport:{width:1440,height:900}}),floating);});
test('visible viewport offsets/insets constrain both preferences and dock; invalid offscreen reservation is rejected',()=>{const i={...input(),viewport:{left:40,top:30,width:260,height:500},dock:{...dock,left:105,right:235,top:400,bottom:446},preferDock:true};assert.equal(quantityPlacement(i).mode,'dock');assert.equal(quantityPlacement({...i,obstacles:[{left:-1e4,right:1e4,top:-1e4,bottom:1e4}],dock:{...dock,left:0,right:130}}),null);});

test('contracted reservation derives free intervals from actual controls rather than adding a slot',()=>{const base={viewport:{width:320,height:350},top:67,width:130,height:46,obstacles:[{left:10,right:54,top:66,bottom:110}]},r=quantityDockStrip(base);assert.deepEqual(r,{left:62,right:192,top:67,bottom:113,width:130,height:46});const next=quantityDockStrip({...base,obstacles:[{left:0,right:320,top:66,bottom:110}]});assert.equal(next.top,118);assert.equal(next.left,8);});

test('an edge build can slide its editor beside the preview before using a distant strip',()=>{
 const options={origin:{x:986,y:410},direction:{x:1,y:0},scale:64,width:282,height:46,
  viewport:{width:1000,height:780},obstacles:[{left:500,right:940,top:368,bottom:440}]};
 const previous=quantityPlacement(options);
 const placed=quantityPlacement({...options,previewSlots:true});
 assert.equal(previous.rect.top,74);
 assert.match(placed.slot,/^preview-/);
 assert.equal(placed.rect.right,992);
 assert.ok(Math.abs(placed.rect.top-options.origin.y)<110);
});
