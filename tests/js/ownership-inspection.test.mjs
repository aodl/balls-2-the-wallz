import test from 'node:test';
import assert from 'node:assert/strict';
import {displayedOwnership} from '../../apps/b2z-observer/ownership-inspection.mjs';

const a='1'.repeat(64),b='2'.repeat(64);
const sample=()=>{
 const cells=[31,42,0,31];
 return {
  cells,version:11,width:2,height:2,owner:n=>cells[n],
  playerForTerritory:id=>({0:0,31:5,42:7})[id],
  playerForCannon:()=>5,
  playability:{players:[{id:5,account:a},{id:7,account:b}]},
  cannons:new Map([[7,{id:7,account:a}]]),
  deflectors:new Map([[5,{id:5,owner:7}]]),
  balls:new Map([[5,{id:5,owner:7}]]),
  reservoirs:new Set([3]),
 };
};

test('ownership uses displayed player IDs for entities and separated regions',()=>{
 const view=sample();
 const read=(kind,key)=>displayedOwnership(view,{kind,...key},a);
 assert.deepEqual(read('cannon',{id:7}),{subject:'Cannon #7',label:'Player #5 · Your account',account:a});
 assert.deepEqual(read('deflector',{id:5}),{subject:'Diverter #5',label:'Player #7 · Other account',account:b});
 assert.deepEqual(read('ball',{id:5}),{subject:'Ball #5',label:'Player #7 · Other account',account:b});
 assert.equal(read('camera',{cell:0}).label,read('camera',{cell:3}).label);
 assert.equal(read('camera',{cell:3}).subject,'Reservoir at tile 3');
 assert.equal(read('camera',{cell:1}).label,'Player #7 · Other account');
 assert.equal(read('camera',{cell:2}).label,'Neutral territory');
 view.cells[0]=42;
 assert.equal(read('camera',{cell:0}).account,b);
 view.balls.clear();
 assert.equal(read('ball',{id:5}),null);
 assert.equal(read('camera',{cell:null}),null);
});

test('historical ownership describes the canonical cannon owner',()=>{
 const view={version:5,cannons:new Map([[7,{id:7,account:a}]]),balls:new Map([[5,{id:5,owner:7}]])};
 assert.deepEqual(displayedOwnership(view,{kind:'ball',id:5}),{subject:'Ball #5',label:'Cannon owner #7',account:a});
});
