import {test} from 'node:test';
import assert from 'node:assert/strict';
import {deflectorDegrees,reorientEntryDegrees} from '../../apps/b2z-observer/deflector-policy.mjs';
import {ownedReservoirs,reservoirComponents,reservoirFrame} from '../../apps/b2z-observer/owned-reservoirs.mjs';
import {isometricBasis} from '../../apps/b2z-observer/isometric-projection.mjs';

test('Reorient proposes the clockwise turn and restores only different explicit facings',()=>{
 const facings=['NE','SE','SW','NW'];
 for(const [index,current] of facings.entries()){
  const next=deflectorDegrees(facings[(index+1)%4]),opposite=deflectorDegrees(facings[(index+2)%4]);
  assert.equal(reorientEntryDegrees(current,null),next);
  assert.equal(reorientEntryDegrees(current,deflectorDegrees(current)),next);
  assert.equal(reorientEntryDegrees(current,opposite),opposite);
 }
});

test('Reservoir adjacency crosses both seams, leaves diagonals apart and uses physical tiles',()=>{
 const occupancy=[[0,1],[4,5],[6,7],[12,13],[20,21],[24,25]];
 const groups=reservoirComponents(occupancy,5,5);
 assert.deepEqual(groups.map(tiles=>[...tiles].sort((a,b)=>a-b)),[[0,4,20,24],[6],[12]]);
 const cache={},world={width:5,height:5,reservoir_ranges:occupancy};
 const [part,whole]=ownedReservoirs(world,n=>n===4||n===6||n===24,cache);
 assert.deepEqual([part.near,part.owned,part.tiles.length],[4,2,4]);
 assert.deepEqual([whole.near,whole.owned,whole.tiles.length],[6,1,1]);
 const geometry=cache.groups;
 assert.equal(ownedReservoirs({...world,reservoir_ranges:structuredClone(occupancy)},n=>n===20,cache)[0].near,20);
 assert.equal(cache.groups,geometry);
 assert.equal(ownedReservoirs({...world,reservoir_ranges:[[0,7],[12,13],[20,21],[24,25]]},n=>n===6,cache)[0].tiles.length,9);
 assert.notEqual(cache.groups,geometry);
 const frame=reservoirFrame(part.tiles,5,5,isometricBasis());
 assert.equal(frame.x,0);assert.equal(frame.y,0);
 assert.ok(frame.projectedWidth<3&&frame.projectedHeight<3);
});
