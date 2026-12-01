import test from 'node:test';import assert from 'node:assert/strict';
import {compactAxis,accountTerritoryFrame,accountProgress,formatAreaTime} from '../../apps/b2z-observer/territory-entry.mjs';
import {Camera} from '../../apps/b2z-observer/camera.mjs';
import {CameraController} from '../../apps/b2z-observer/camera-controller.mjs';
test('wrapped ownership extent chooses the empty cut, not the canonical atlas boundary',()=>{assert.deepEqual(compactAxis([[0,3],[997,1000]],1000),{origin:997,span:6});assert.deepEqual(compactAxis([[0,1000]],1000),{origin:0,span:1000});});
function world(){return{version:6,width:1000,height:1000,ownership:{source_width:32,source_height:32,base:Array(1024).fill(0),overrides:[{start:0,end:3,owner:20},{start:997,end:1000,owner:30}]},cannons:[{id:1,account:'A',cell:0},{id:2,account:'A',cell:997}],playability:{players:[{id:7,account:'A'},{id:20,account:'B'}],territories:[{id:20,player:7},{id:30,player:7}],lifecycle:[{cannon:1,player:7,deadline_ns:99n},{cannon:2,player:7}]}};}
test('canonical account maps multiple islands and dormant anchors; wrong subaccount is not an owner',()=>{const w=world(),f=accountTerritoryFrame(w,'A');assert.equal(f.xSpan,6);assert.equal(f.regions,2);assert.equal(accountTerritoryFrame(w,'B'),null);assert.equal(accountTerritoryFrame(w,'A/nondefault'),null);});
test('explicit territory transition uses bounded useful fit and is interruptible without selecting',()=>{const c=new Camera();c.configure(1000,1000,390,844,true);let now=0;const m=new CameraController(c,{now:()=>now}),f=accountTerritoryFrame(world(),'A');assert(m.territory(f,{left:24,right:366,top:84,bottom:680}));now=500;m.sample(now);assert(c.scale>=c.fitScale&&c.scale<=c.maxScale);assert(c.scale<64);const p=[c.x,c.y,c.scale];m.manual();now=1000;m.sample(now);assert.deepEqual([c.x,c.y,c.scale],p);});

test('account progress uses friendly occupation per island and cumulative rational credits',()=>{
 const w=world();
 w.ownership.counts=[{owner:20,cells:3},{owner:30,cells:3}];
 w.balls=[{owner:7,cell:0},{owner:20,cell:997}];
 w.credits=[{account:'A',units:[25n,3n]},{account:'former',units:[101n,1n]}];
 assert.deepEqual(accountProgress(w,'A'),{area:6,activeArea:3,balls:1,cannons:2,score:'≈8.33',exactScore:'25/3'});
 assert.deepEqual(accountProgress(w,'former'),{area:0,activeArea:0,balls:0,cannons:0,score:'101',exactScore:'101/1'});
 assert.deepEqual(accountProgress(w,'new'),{area:0,activeArea:0,balls:0,cannons:0,score:'0',exactScore:'0/1'});
 w.balls=[];
 assert.equal(accountProgress(w,'A').activeArea,0);
});

test('area-time formatting rounds with exact BigInt arithmetic and retains the ratio',()=>{
 assert.deepEqual(formatAreaTime(1n,1000n),{score:'≈0',exactScore:'1/1000'});
 assert.deepEqual(formatAreaTime(999995n,1000n),{score:'≈1,000',exactScore:'999995/1000'});
 assert.deepEqual(formatAreaTime(625n,100n),{score:'6.25',exactScore:'625/100'});
 assert.deepEqual(formatAreaTime(123456789012345678901n,3n),{
  score:'≈41,152,263,004,115,226,300.33',exactScore:'123456789012345678901/3'
 });
});
