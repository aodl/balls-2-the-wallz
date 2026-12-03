import test from 'node:test';
import assert from 'node:assert/strict';
import {seamCells} from '../../apps/b2z-observer/structure-seams.mjs';
import {wrapSite, hasStructureClearance} from '../../packages/protocol/structure-sites.mjs';
const world={width:24,height:24,torus:true,cannons:new Map([[1,{id:1,cell:0}]]),
 deflectors:new Map(),reservoirs:new Set([7]),color:()=>'#789abc',playerColor:()=>'#b76a42'};
test('wrapped artistic mask follows the exact clearance neighbourhood',()=>{
 const sites=new Map([[0,{kind:'cannon',id:1}]]),field=seamCells(world);
 assert.equal(field.size,49);
 for(let dy=-5;dy<=5;dy++)for(let dx=-5;dx<=5;dx++){
  const cell=wrapSite(dx,dy,24,24);
  assert.equal(field.has(cell),!hasStructureClearance(24,24,cell,null,sites));
 }
});
test('nearest colour survives overlap and only the typed moving source is omitted',()=>{
 const v={...world,deflectors:new Map([[1,{id:1,cell:4,owner:2}]])},both=seamCells(v);
 assert.equal(both.get(2).colour,0x789abc);
 assert.equal(both.get(3).colour,0xb76a42);
 assert.equal(seamCells(v,{kind:'cannon',id:1}).has(0),false);
 assert.equal(seamCells(v,{kind:'deflector',id:1}).get(0).colour,0x789abc);
 assert.equal(seamCells(world).has(7),false);
});
