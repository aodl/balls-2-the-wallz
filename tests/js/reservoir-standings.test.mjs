import test from 'node:test';
import assert from 'node:assert/strict';
import {reservoirStandings} from '../../packages/protocol/reservoir.mjs';
import {ownerAt} from '../../packages/kernels/b2z/world.mjs';
import {islandAt} from '../../apps/b2z-observer/action-quote-v6.mjs';

function arena() {
  return {version:13, width:1000, height:1000,
    playability:{
      players:['b','a','c','d'].map((account,i)=>({id:i+1,account:account.repeat(64)})),
      territories:[{id:12,player:1},{id:17,player:1},{id:22,player:2},{id:30,player:3}],
    },
    ownership:{source_width:32, source_height:32, base:Array(1024).fill(0),
      overrides:[{start:0,end:1,owner:12},{start:1,end:3,owner:22},
        {start:4,end:5,owner:30},{start:999,end:1000,owner:17}]},
    reservoir_ranges:[[0,5],[999,1000]]};
}

test('rank tiles per funding account across islands and seams, exclude neutral, share ties',()=>{
  const world=arena();
  const old=structuredClone(world);
  const table=reservoirStandings(world,islandAt);
  assert.deepEqual(table.map(r=>[r.account[0],r.holdings,r.rank]),
    [['a',2,1],['b',2,1],['c',1,3],['d',0,4]]);
  assert.deepEqual(table,reservoirStandings(world,ownerAt));
  assert.deepEqual(world,old);
  world.ownership.overrides[0].owner=0;
  assert.deepEqual(reservoirStandings(world,islandAt).map(r=>r.holdings),[2,1,1,0]);
  world.ownership.overrides[0].owner=22;
  assert.deepEqual(reservoirStandings(world,islandAt).map(r=>r.holdings),[3,1,1,0]);
});

test('bitmap and base ownership agree across simulation and browser, reject missing owner',()=>{
  const world=arena();
  delete world.reservoir_ranges;
  world.reservoirs='5'.repeat(250000);
  world.ownership.base.fill(12);
  for(const lookup of [ownerAt,islandAt]) {
    const rows=reservoirStandings(world,lookup);
    assert.deepEqual(rows.map(r=>r.holdings),[499998,1,1,0]);
  }
  world.ownership.base.fill(40);
  assert.throws(()=>reservoirStandings(world,islandAt),/Unresolved/);
});
