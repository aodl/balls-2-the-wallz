/** Resolve the owner from the displayed world. Entity and territory IDs are separate from player IDs. */
export function displayedOwnership(view,target,payer){
 if(!view||!target)return null;
 const current=view.version>=6;
 let player,subject;
 switch(target.kind){
  case 'cannon':{
   const cannon=view.cannons.get(target.id);
   if(!cannon)return null;
   player=view.playerForCannon(cannon.id);
   subject='Cannon #'+cannon.id;
   break;
  }
  case 'deflector':
  case 'ball':{
   const entity=(target.kind==='ball'?view.balls:view.deflectors)?.get(target.id);
   if(!entity)return null;
   player=entity.owner;
   subject=(target.kind==='ball'?'Ball #':'Diverter #')+entity.id;
   break;
  }
  case 'camera':{
   const cell=target.cell;
   if(!Number.isSafeInteger(cell)||cell<0||cell>=view.width*view.height)return null;
   player=view.playerForTerritory(view.owner(cell));
   subject=(view.reservoirs?.has(cell)?'Reservoir at tile ':'Tile ')+cell;
   break;
  }
  default:return null;
 }
 if(player===0)return {subject,label:'Neutral territory',account:null};
 const account=current?view.playability.players.find(p=>p.id===player)?.account:view.cannons.get(player)?.account;
 if(!account)return null;
 const label=(current?'Player #':'Cannon owner #')+player+(payer?(account===payer?' · Your account':' · Other account'):'');
 return {subject,label,account};
}
