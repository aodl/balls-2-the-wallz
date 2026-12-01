/** One explicit navigation from the latest authenticated world. No purchases. */
import {islandAt} from './action-quote-v6.mjs';
import {territoryLayout} from './terrain.mjs';
import {wrap} from './camera.mjs';
import {isometricBasis} from './isometric-projection.mjs';
export function compactAxis(intervals,size){
 const rows=intervals.filter(r=>r[1]>r[0]).sort((a,b)=>a[0]-b[0]),merged=[];
 for(const r of rows){const last=merged.at(-1);if(last&&r[0]<=last[1])last[1]=Math.max(last[1],r[1]);else merged.push([...r]);}
 if(!merged.length)return null;let gap=-1,origin=0;
 for(let i=0;i<merged.length;i++){const end=merged[i][1],next=merged[(i+1)%merged.length][0]+(i===merged.length-1?size:0),d=next-end;if(d>gap){gap=d;origin=wrap(next,size);}}
 return{origin,span:size-gap};
}
export function accountTerritoryFrame(world,account,basis=isometricBasis()){
 const mine=world.cannons.filter(c=>c.account===account);if(!mine.length)return null;
 const players=world.version>=6?new Map(world.playability.players.map(p=>[p.id,p.account])):null,territories=world.version>=6?new Map(world.playability.territories.map(t=>[t.id,t.player])):null,cannons=new Map(world.cannons.map(c=>[c.id,c.account]));
 const owner=id=>world.version>=6?players.get(territories.get(id)):cannons.get(id);
 const rects=territoryLayout({...world,torus:world.version>=4,owner:n=>world.cells[n]}).rects.filter(r=>r.owner&&owner(r.owner)===account);
 if(!rects.length)return{x:mine[0].cell%world.width+.5,y:Math.floor(mine[0].cell/world.width)+.5,projectedWidth:1,projectedHeight:1,regions:0};
 const x=compactAxis(rects.map(r=>[r.x,r.x+r.width]),world.width),y=compactAxis(rects.map(r=>[r.y,r.y+r.height]),world.height);let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const r of rects){const a=wrap(r.x-x.origin,world.width),b=wrap(r.y-y.origin,world.height);for(const [dx,dy]of[[0,0],[r.width,0],[0,r.height],[r.width,r.height]]){const p=basis.project(a+dx,b+dy);left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);}}
 const p=basis.unproject((left+right)/2,(top+bottom)/2);return{x:wrap(x.origin+p.x,world.width),y:wrap(y.origin+p.y,world.height),projectedWidth:Math.max(1,right-left),projectedHeight:Math.max(1,bottom-top),regions:rects.length,xSpan:x.span,ySpan:y.span};
}

const scoreGrouping=new Intl.NumberFormat('en',{maximumFractionDigits:0});
export function formatAreaTime(n,d){
 const scale=100n;
 const hundredths=(n*scale+d/2n)/d;
 const fraction=String(hundredths%scale).padStart(2,'0').replace(/0+$/,'');
 const rounded=hundredths*d!==n*scale;
 const amount=scoreGrouping.format(hundredths/scale)+(fraction?'.'+fraction:'');
 return {score:(rounded?'≈':'')+amount,exactScore:n+'/'+d};
}

/** One reference world, independent of the visible segment and its score delta. */
export function accountProgress(world,account){
 const player=world.playability.players.find(p=>p.account===account);
 const islands=new Set(world.playability.territories.filter(t=>t.player===player?.id).map(t=>t.id));
 const balls=world.balls.filter(b=>b.owner===player?.id);
 const active=new Set(balls.map(b=>islandAt(world,b.cell)));
 let area=0,activeArea=0;
 for(const {owner,cells} of world.ownership.counts){
  if(!islands.has(owner))continue;
  area+=cells;
  if(active.has(owner))activeArea+=cells;
 }
 const [n,d]=world.credits.find(c=>c.account===account)?.units??[0n,1n];
 return {area,activeArea,balls:balls.length,cannons:world.cannons.filter(c=>c.account===account).length,...formatAreaTime(n,d)};
}
