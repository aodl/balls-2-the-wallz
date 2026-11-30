import assert from 'node:assert/strict';
import {test} from 'node:test';
import {friendlyGuideReach,attachedBallHeading,trajectoryGuide} from '../../apps/b2z-observer/guide-clearance.mjs';
import {arenaClickPair} from '../../apps/b2z-observer/interaction.mjs';
import {clockwiseReorientation} from '../../apps/b2z-observer/headings.mjs';
import {SCREEN_ORIENTATIONS} from '../../packages/protocol/context-structures.mjs';
import {Camera} from '../../apps/b2z-observer/camera.mjs';

const grid=(cells,fallback=0)=>({width:1000,height:1000,torus:true,
 owner:cell=>cells.get(cell)??fallback,playerForTerritory:id=>id===11||id===12?1:id});
const diagonal=1/Math.sqrt(2);
test('a guide stays within contiguous territory and wraps on either axis',()=>{
 const v=grid(new Map([[0,11],[1,12],[3,11],[999,12],[999000,12],[1000,12],[2000,2],[3000,12]]));
 assert.equal(friendlyGuideReach(v,1,.5,.5,1,0,20),1.5);
 assert.equal(friendlyGuideReach(v,1,.5,.5,-1,0,20),1.5);
 assert.equal(friendlyGuideReach(v,1,.5,.5,0,-1,20),1.5);
 assert.equal(friendlyGuideReach(v,1,.5,.5,0,1,20),1.5);
 assert.equal(friendlyGuideReach(v,2,.5,.5,1,0,4),0);
 assert.equal(friendlyGuideReach(v,2,.5,2.5,0,1,4),.5);
});
test('corner and boundary clearance contains the complete stroke and suppresses ambiguous exits',()=>{
 const v=grid(new Map([[0,11],[1001,12]]));
 assert.equal(friendlyGuideReach(v,1,.5,.5,diagonal,diagonal,4),.5/diagonal);
 assert.ok(friendlyGuideReach(v,1,.5,.5,diagonal,diagonal,4,.1)<.5/diagonal);
 assert.equal(friendlyGuideReach(v,1,0,.5,0,1,4,.01),0);
 const c=new Camera();c.configure(1000,1000,390,844,true);c.frameCell(0);c.scale=96;
 for(let quarter=0;quarter<4;quarter++){
  c.angle=-quarter*Math.PI/2;
  const ball={x:.5,y:.5},guide=trajectoryGuide(c,ball,{vx:1,vy:0,owner:1},[],v);
  assert.ok(guide);
  assert.ok(Math.hypot(guide.end.x-guide.start.x,guide.end.y-guide.start.y)<48);
  assert.equal(trajectoryGuide(c,ball,{vx:1,vy:0,owner:2},[],v),null);
 }
});
test('an offscreen guide retains its original friendly run and clips on every edge',()=>{
 const c=new Camera();c.configure(1000,1000,320,640,true);c.scale=78;
 const ball={x:.5,y:.5},friendly=grid(new Map(),1),startingTile=grid(new Map([[0,1]]));
 for(let quarter=0;quarter<4;quarter++){
  c.angle=-quarter*Math.PI/2;
  for(const [sx,sy,dx,dy] of [[-52,320,1,0],[372,320,-1,0],[160,-52,0,1],[160,692,0,-1]]){
   c.centre(ball.x,ball.y);
   const base=c.point(ball.x,ball.y,.14);
   c.pan(sx-base.sx,sy-base.sy);
   const projected=c.basis.unproject(dx,dy),v={vx:projected.x,vy:projected.y,owner:1};
   const guide=trajectoryGuide(c,ball,v,[],friendly);
   assert.ok(guide);
   assert.equal(c.point(ball.x,ball.y,.14).visible,false);
   assert.ok(Math.abs(guide.start.x-(dx===1?12:dx===-1?308:sx))<.001);
   assert.ok(Math.abs(guide.start.y-(dy===1?12:dy===-1?628:sy))<.001);
   assert.equal(trajectoryGuide(c,ball,{...v,vx:-v.vx,vy:-v.vy},[],friendly),null);
   assert.equal(trajectoryGuide(c,ball,v,[],startingTile),null);
  }
 }
});
test('heading remains attached at every scale and uses the rendered torus copy',()=>{
 const c=new Camera(),ball={x:999.75,y:.5},v={vx:2,vy:-1,owner:1};
 const bounds={left:0,top:0,right:320,bottom:640};
 c.configure(1000,1000,320,640,true);
 for(let q=0;q<4;q++)for(let i=0;i<=48;i++){
  c.angle=-Math.PI*q/2;
  c.scale=c.fitScale*(c.maxScale/c.fitScale)**(i/48);
  c.centre(.1,.5);
  const p=c.point(ball.x,ball.y),eye=c.screen(p.x,p.y,.14*Math.max(1,10/c.scale));
  const d=c.basis.project(v.vx,v.vy),actual=attachedBallHeading(c,ball,v,bounds);
  assert.deepEqual(actual,{...eye,angle:Math.atan2(d.y,d.x)*180/Math.PI,offset:0});
 }
 c.scale=c.maxScale;c.centre(500,500);
 assert.equal(attachedBallHeading(c,ball,v,bounds),null);
 c.centre(ball.x,ball.y);c.angle=0;
 const centre=attachedBallHeading(c,ball,v,bounds);
 assert.equal(attachedBallHeading(c,ball,v,{...bounds,right:centre.x+8}).offset,-42);
 const hud={left:centre.x+15,right:centre.x+65,top:centre.y-30,bottom:centre.y+30,width:50,height:60};
 assert.deepEqual(attachedBallHeading(c,ball,v,bounds,[hud]),{...centre,offset:-42});
 assert.equal(attachedBallHeading(c,ball,{vx:0,vy:0},bounds),null);
 assert.equal(attachedBallHeading(c,null,v,bounds),null);
 const neutral=grid(new Map()),foreign=grid(new Map(),2);
 for(const view of [neutral,foreign]){
  assert.equal(trajectoryGuide(c,ball,v,[],view),null);
  assert.ok(attachedBallHeading(c,ball,v,bounds));
 }
 // An onscreen origin in the viewport's guide margin still needs a full arrow.
 c.pan(8-centre.x,0);
 const narrow={...bounds,right:42};
 assert.equal(trajectoryGuide(c,ball,v,[],grid(new Map(),1),narrow),null);
 assert.ok(attachedBallHeading(c,ball,v,narrow));
});
test('mouse navigation claims only a second click within the established time and distance',()=>{
 const first={at:50,p:{x:10,y:10}};
 assert.ok(arenaClickPair(first,{x:17,y:10},450));
 assert.equal(arenaClickPair(first,{x:10,y:10},451),false);
 assert.equal(arenaClickPair(first,{x:16,y:15},54),false);
 assert.equal(arenaClickPair(null,{x:10,y:10},100),false);
});
test('default divergence uses canonical clockwise orientation order',()=>{
 const directions=['N','E','S','W'];
 for(const [i,direction] of directions.entries())
  assert.equal(clockwiseReorientation(SCREEN_ORIENTATIONS[direction]),SCREEN_ORIENTATIONS[directions[(i+1)%4]]);
});
