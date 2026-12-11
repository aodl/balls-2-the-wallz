import {reservoirOccupancy, reservoirSites} from '../../packages/protocol/reservoir.mjs';
import {compactAxis} from './territory-entry.mjs';
import {wrap} from './camera.mjs';

export function reservoirComponents(occupancy, width, height){
 const remaining=new Set(reservoirSites(occupancy)),groups=[];
 for(const start of remaining){
  remaining.delete(start);
  const tiles=[start];
  for(let i=0;i<tiles.length;i++){
   const cell=tiles[i],x=cell%width,y=Math.floor(cell/width);
   for(const next of [y*width+wrap(x-1,width),y*width+wrap(x+1,width),
    wrap(y-1,height)*width+x,wrap(y+1,height)*width+x]){
    if(remaining.delete(next))tiles.push(next);
   }
  }
  groups.push(tiles);
 }
 return groups;
}

export function ownedReservoirs(world, owns, cache){
 const occupancy=reservoirOccupancy(world);
 if(!occupancy)return [];
 // Compact ranges are canonical, so equal serializations share the same geometry.
 const key=Array.isArray(occupancy)?JSON.stringify(occupancy):occupancy;
 if(cache.key!==key||cache.width!==world.width||cache.height!==world.height){
  Object.assign(cache,{key,width:world.width,height:world.height,
   groups:reservoirComponents(occupancy,world.width,world.height)});
 }
 return cache.groups.flatMap(tiles=>{
  let owned=0,near=null;
  for(const tile of tiles)if(owns(tile)){owned++;near=near===null?tile:Math.min(near,tile);}
  return owned?[{tiles,owned,near}]:[];
 });
}

export function reservoirFrame(tiles, width, height, basis){
 const x=compactAxis(tiles.map(n=>[n%width,n%width+1]),width);
 const y=compactAxis(tiles.map(n=>[Math.floor(n/width),Math.floor(n/width)+1]),height);
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const tile of tiles){
  const a=wrap(tile%width-x.origin,width),b=wrap(Math.floor(tile/width)-y.origin,height);
  for(const [dx,dy] of [[0,0],[0,1],[1,0],[1,1]]){
   const point=basis.project(a+dx,b+dy);
   left=Math.min(left,point.x);right=Math.max(right,point.x);
   top=Math.min(top,point.y);bottom=Math.max(bottom,point.y);
  }
 }
 const centre=basis.unproject((left+right)/2,(top+bottom)/2);
 return {x:wrap(x.origin+centre.x,width),y:wrap(y.origin+centre.y,height),
  projectedWidth:right-left,projectedHeight:bottom-top};
}
