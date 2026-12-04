// Project the production mesh into a few optically simplified, opaque layers.
// Use the deck, upper housing and barrel silhouette; omit bolts and triangle edges.
import {structureGeometry} from '../apps/b2z-observer/structure-geometry.mjs';
import {isometricBasis} from '../apps/b2z-observer/isometric-projection.mjs';

const model=structureGeometry('cannon'), basis=isometricBasis(-.20);
function outline(mesh, include){
 const pos=mesh.attributes.position, points=[];
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
  if(!include(x,y,z,mesh.attributes.materialFinish.getX(i)))continue;
  const p=basis.project(x,z,y);
  points.push([Math.round((12+22*p.x)*10)/10,Math.round((15+22*p.y)*10)/10]);
 }
 points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 function side(input){
  const result=[];
  for(const p of input){
   while(result.length>1){
    const [a,b]=result.slice(-2);
    if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>.2)break;
    result.pop();
   }
   result.push(p);
  }
  return result.slice(0,-1);
 }
 return 'M'+[...side(points),...side(points.reverse())].map(p=>p.join(',')).join(' ')+'Z';
}
const paths=[outline(model.base,()=>true),outline(model.upper,(x,y,z,finish)=>x<.17&&y>.146&&finish<.4),
 outline(model.upper,(x,y,z,finish)=>finish>.6||x>.418),outline(model.upper,x=>x>.4205)];
console.log('<symbol id="cannon-symbol" viewBox="0 0 24 24">'+paths.map(d=>'<path d="'+d+'"/>').join('')+'</symbol>');
