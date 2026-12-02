// A cell stores the colour and centre offset of its nearest spacing emitter.
// Stable kind/ID order resolves ties. No contributions are added together.
import {STRUCTURE_MIN_DISTANCE, wrapSite} from '../../packages/protocol/structure-sites.mjs';

export function seamCells(view, moving) {
 const cells=new Map(),radius=STRUCTURE_MIN_DISTANCE-1;
 const sets=[['cannon',view.cannons],['deflector',view.deflectors]];
 for(const [kind,structures] of sets){
  const sources=Array.from(structures?.values()??[]).sort((a,b)=>a.id-b.id);
  for(const source of sources){
   if(moving?.kind===kind&&moving.id===source.id)continue;
   const rgb=kind==='cannon'?view.color(source.id):view.playerColor(source.owner);
   const colour=parseInt(rgb.slice(1),16);
   const x=source.cell%view.width,y=Math.floor(source.cell/view.width);
   for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){
    const cell=wrapSite(x+dx,y+dy,view.width,view.height);
    const distance=Math.max(Math.abs(dx),Math.abs(dy));
    const prior=cells.get(cell);
    if(prior&&prior.distance<=distance)continue;
    cells.set(cell,{colour,distance,offset:1+(dy+radius)*8+dx+radius});
   }
  }
 }
 return cells;
}
