import {reservoirFrame} from './owned-reservoirs.mjs';
/** One local gesture/camera owner. Never touches observation, quotes or clocks. */
import{displayedOwnership}from'./ownership-inspection.mjs';
import{resolveInteraction,placementIntent,samePlacementContext,aimingVicinity,arenaClickPair,segmentDistance}from'./interaction.mjs';
import{createMinimap}from'./minimap.mjs';
import{CameraController,focusedOn,wheelZoom,previewComposition}from'./camera-controller.mjs';
import{playerAnchor}from'./player-anchor.mjs';
import{accountTerritoryFrame}from'./territory-entry.mjs';
import{aimingArrow,movementArrow,attachedBallHeading,trajectoryGuide}from'./guide-clearance.mjs';
import{quantityPlacement,quantityDockStrip}from'./quantity-placement.mjs';
import{actionPanelPlacement}from'./action-panel-placement.mjs';
import{displayedBall,displayedBalls,selectTrajectory,trajectoryColors}from'./ball-presentation.mjs';
export function createShell(doc,camera,arcade,onPick){
 const $=id=>doc.getElementById(id),canvas=$('board'),card=$('workspace'),handle=$('aim-handle'),ring=$('aim-ring'),cleanups=[];
 let hover=null,pointer=null,actionPlacement=null,saveTimer=null,disposed=false,lastView=null,lastSurface=null,lastPoints=[],lastTime=0,lastIdentity='',positionKey='',lastViewport='',layoutDirty=true,layout=null,cardBounds=null,wasShort=false,anchor=null,pendingTap=null,lastTap=null,followRebase=false,gestureSequence=0,doubleHandled=false,nativePairWorld=null,compositionKey='',locateGeneration=0,completedTouch=null,narrowPositionKey='',narrowFocusGeneration=0,narrowY=null,narrowAimClearance=0,narrowAimTop=0,narrowAimBottom=Infinity,narrowQuarter=camera.quarter;
 let pendingTerritory=null,quantitySlot=null;const quantityPointers=new Map(),quantityWidget=$('launch-editors');let quantitySize={width:130,height:46},quantityDocked=false,quantityContext='',quantityReserved=false,quantityReservation='none',quantityClickCancelled=false;
 let contractedCamera=null,focusLane=null;
 const ballSlots=new Map();
 const cameraPose=()=>[camera.x,camera.y,camera.scale,camera.angle];
 const anchorCache=playerAnchor(),reducedMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
 function save(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>{if(!disposed)arcade.camera({projection:'isometric-1',x:camera.x,y:camera.y,scale:camera.scale,quarter:camera.quarter});},400);}
 function zoomButtons(){const a=motion.zoomAvailability();for(const [id,enabled] of [['zoom-in',a.in],['zoom-out',a.out],['fit',a.overview]]){const b=$(id);if(b.disabled===enabled)b.disabled=!enabled;}}
 const motion=new CameraController(camera,{reducedMotion,onChange:zoomButtons,onSettled:save});
 const listen=(node,event,fn,options)=>{if(!node)return;node.addEventListener(event,fn,options);cleanups.push(()=>node.removeEventListener(event,fn,options));};
 const quantityObserver=new ResizeObserver(entries=>{const r=entries[0]?.borderBoxSize?.[0];if(r?.inlineSize>0&&r.blockSize>0){const changed=quantitySize.width!==r.inlineSize||quantitySize.height!==r.blockSize;quantitySize={width:r.inlineSize,height:r.blockSize};if(changed)invalidateLayout();}else{const b=quantityWidget.getBoundingClientRect();if(b.width)quantitySize={width:b.width,height:b.height};}});quantityObserver.observe(quantityWidget);
 const quantityViewport=()=>[innerWidth,innerHeight,globalThis.visualViewport?.width,globalThis.visualViewport?.height,globalThis.visualViewport?.offsetLeft,globalThis.visualViewport?.offsetTop,devicePixelRatio].join('/');
 listen(quantityWidget,'pointerdown',e=>{quantityPointers.set(e.pointerId,{target:e.target,viewport:quantityViewport()});quantityClickCancelled=false;e.stopPropagation();});
 for(const event of ['pointerup','pointercancel'])listen(doc,event,e=>{const press=quantityPointers.get(e.pointerId);if(press&&(event==='pointercancel'||press.viewport!==quantityViewport()))quantityClickCancelled=true;quantityPointers.delete(e.pointerId);},true);
 listen(quantityWidget,'keydown',e=>{if(!e.repeat&&['Enter',' '].includes(e.key))quantityClickCancelled=false;});
 for(const event of ['dblclick','click']){listen(quantityWidget,event,e=>{if(quantityClickCancelled){quantityClickCancelled=false;e.preventDefault();e.stopImmediatePropagation();}},true);listen(quantityWidget,event,e=>e.stopPropagation());}
 const compass=[...doc.querySelectorAll('[data-board-quarter]')];
 let compassKey='';
 function syncCompass(){
  const rotating=Boolean(motion.rotation),target=motion.rotation?.target??camera.angle,quarter=(Math.round(-target/(Math.PI/2))+4)%4;
  const key=[camera.angle,quarter,rotating].join('/');
  if(key===compassKey)return;
  compassKey=key;
  for(const button of compass){
   const direction=Number(button.dataset.boardQuarter),angle=camera.angle+direction*Math.PI/2;
   button.style.setProperty('--compass-x',Math.sin(angle).toFixed(6));
   button.style.setProperty('--compass-y',(-Math.cos(angle)).toFixed(6));
   if(direction===0)button.style.setProperty('--north-angle',angle+'rad');
   const disabled=direction===0,pressed=String(!rotating&&disabled);
   if(button.disabled!==disabled)button.disabled=disabled;
   if(button.getAttribute('aria-pressed')!==pressed)button.setAttribute('aria-pressed',pressed);
   if(!rotating)button.dataset.compassSlot=String((direction-quarter+4)%4);
  }
 }
 syncCompass();
 for(const button of compass)listen(button,'click',()=>{cancelTap();motion.rotateNorthTo(Number(button.dataset.boardQuarter));syncCompass();});
 const map=createMinimap($('minimap'),camera,save,{controller:motion,origin:()=>anchor});
 // Long-press discovers an icon without activating it; keyboard gets the same
 // explicit name/reason. This is local feedback, never a gesture/game command.
 let explained=null,helpTimer=null,helpHide=null,helpConsumed=false,keyboardFocus=false;
 const header=card.querySelector('.panel-header'),hint=$('toolbar-hint');
 const panelPointers=new Map();
 let panelClickCancelled=false;
 listen(card,'pointerdown',e=>{panelClickCancelled=false;panelPointers.set(e.pointerId,e.target);},true);
 for(const event of ['pointerup','pointercancel'])listen(doc,event,e=>{
  if(panelPointers.delete(e.pointerId)&&event==='pointercancel')panelClickCancelled=true;
 },true);
 listen(card,'click',e=>{if(panelClickCancelled&&e.detail){panelClickCancelled=false;e.preventDefault();e.stopImmediatePropagation();}},true);
 const rail=$('structure-rail'),sourceLink=$('source-link'),home=$('centre-cannon'),recovery=$('locate-context');
 const playerControls=doc.querySelector('.player-controls'),sound=doc.querySelector('.audio-controls'),cycles=$('cycles-display');
 function moveChrome(rules20){
  if(rules20){
   rail.prepend(home,recovery);rail.insertBefore(sound,$('aiming-mode'));$('status-button').before(cycles);
  }else{
   $('join-action').after(home);sourceLink.after(recovery);doc.querySelector('.camera-controls').after(sound);card.before(cycles);
  }
  rail.hidden=!rules20;
 }
 // Each launcher owns its transient explanation and consumes only its own hold.
 for(const button of [home,$('diverter-launcher'),$('reservoir-launcher'),$('audio-button')]){
  const label=button.querySelector('.launcher-hint');
  let timer=null,held=false;
  function place(){
   const r=button.getBoundingClientRect(),v=visibleBounds();
   label.textContent=button.getAttribute('aria-label');
   const h=label.getBoundingClientRect(),side=rail.contains(button)&&getComputedStyle(rail).display==='grid';
   const left=side?r.right+6:r.left,top=side?r.top+(r.height-h.height)/2:r.top-h.height-6;
   label.style.left=Math.max(v.left+4,Math.min(left,v.left+v.width-h.width-4))+'px';
   label.style.top=Math.max(v.top+4,Math.min(top,v.top+v.height-h.height-4))+'px';
  }
  for(const event of ['focus','pointerenter'])listen(button,event,place);
  listen(globalThis,'resize',()=>{if(button.matches(':hover,:focus-visible,[data-explained]'))place();});
  listen(button,'pointerdown',e=>{
   held=false;
   if(e.pointerType==='touch')timer=setTimeout(()=>{held=true;button.dataset.explained='';place();},550);
  });
  for(const event of ['pointerup','pointercancel','pointerleave'])listen(button,event,()=>{clearTimeout(timer);delete button.dataset.explained;});
  listen(button,'click',e=>{if(held&&e.detail){e.preventDefault();e.stopImmediatePropagation();held=false;}},true);
  const nameObserver=new MutationObserver(()=>{if(label.textContent!==button.getAttribute('aria-label')&&button.matches(':hover,:focus-visible,[data-explained]'))place();});
  nameObserver.observe(button,{attributes:true,attributeFilter:['aria-label']});
  cleanups.push(()=>{clearTimeout(timer);nameObserver.disconnect();});
 }
 const clearHelp=()=>{clearTimeout(helpTimer);helpTimer=null;};
 const hideHelp=()=>{clearTimeout(helpHide);hint.hidden=true;explained=null;};
 const showHelp=b=>{
  const restricted=b.getAttribute('aria-disabled')==='true';
  explained=restricted?b:null;
  hint.textContent=restricted?b.getAttribute('aria-label')+' · '+b.title:b.title||b.getAttribute('aria-label');
  hint.hidden=false;clearTimeout(helpHide);if(!restricted)helpHide=setTimeout(hideHelp,2000);
 };
 listen(doc,'pointerdown',()=>{completedTouch=null;keyboardFocus=false;hideHelp();clearHelp();},true);
 // A handled touch can reveal a toolbar under its original coordinates. Its
 // later compatibility click must not activate that newly revealed control.
 listen(doc,'click',e=>{const t=completedTouch;completedTouch=null;if(t&&e.detail>0&&e.target!==canvas&&performance.now()-t.at<750&&Math.hypot(e.clientX-t.x,e.clientY-t.y)<4){e.preventDefault();e.stopImmediatePropagation();}},true);
 listen(doc,'keydown',()=>{keyboardFocus=true;},true);
 listen(header,'pointerdown',e=>{const b=e.target.closest('button');helpConsumed=false;if(!b||e.pointerType!=='touch')return;helpTimer=setTimeout(()=>{helpConsumed=true;showHelp(b);},550);});
 listen(header,'pointerup',clearHelp);
 listen(header,'pointercancel',()=>{clearHelp();helpConsumed=false;hideHelp();});
 listen(header,'pointerleave',e=>{clearHelp();if(e.pointerType!=='touch')hideHelp();});
 listen(header,'click',e=>{const button=e.target.closest('button[aria-disabled="true"]');
  if(button){e.preventDefault();e.stopImmediatePropagation();showHelp(button);return;}
  if(helpConsumed){e.preventDefault();e.stopImmediatePropagation();helpConsumed=false;}else hideHelp();},true);
 listen(header,'focusin',e=>{if(keyboardFocus&&e.target.matches('button:focus-visible'))showHelp(e.target);});
 listen(header,'focusout',hideHelp);
 // Native Tab reveals the button. Include the label/value beside it when a
 // wrapped payment row extends beyond the button's own border box.
 listen(card.querySelector('.payment-grid'),'focusin',({target})=>{
  if(!keyboardFocus||!target.matches('#about-action,#payer-change,[data-copy]'))return;
  const port=target.closest('.panel-scroll');
  const field=target.matches('[data-copy]')?target.previousElementSibling:target.parentElement;
  requestAnimationFrame(()=>{
   if(disposed||doc.activeElement!==target)return;
   const control=target.getBoundingClientRect(),label=field.getBoundingClientRect();
   const top=Math.min(control.top,label.top),bottom=Math.max(control.bottom,label.bottom);
   const view=port.getBoundingClientRect();
   if(bottom-top>port.clientHeight)return;
   if(top<view.top)port.scrollTop-=Math.ceil(view.top-top);
   else if(bottom>view.top+port.clientHeight)port.scrollTop+=Math.ceil(bottom-view.top-port.clientHeight);
  });
 });
 const pointers=new Map();let origin=null,last=null,owner=null,moved=false,pinched=false,pinch=null,aimOrigin=null,keyboardTarget=null;
 const point=e=>{const r=canvas.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,pointerType:e.pointerType??'mouse',additive:e.ctrlKey||e.metaKey};};
 const pair=()=>{const[a,b]=[...pointers.values()];return{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};};
 function stopFollowing(){followRebase=false;motion.stopFollow();}
 function clearBalls(){stopFollowing();ballSlots.clear();}
 function lastSelectedBall(){return [...ballSlots.keys()].at(-1);}
 function cancelTap(){gestureSequence++;pendingTap=lastTap=null;}
 function fireContext(){return arcade.context()==='action'&&arcade.mode()==='ball'&&arcade.selectedCannon()!=null?arcade.intentContext():null;}
 let fireGesture=null;
 function aimAt(p,at=aimOrigin){if(!at)return;const w=camera.world(p.x,p.y),dx=w.x-at.x,dy=w.y-at.y;if(Math.hypot(dx,dy)>.08)arcade.aimAt(dx,dy);}
 let pendingAim=null;
 function flushAim(){const point=pendingAim;pendingAim=null;if(point&&owner==='aim'&&(!fireGesture||fireGesture.context===fireContext()))aimAt(point);}

 function measure(){
  if(!layoutDirty&&layout)return layout;
  layoutDirty=false;
  const editor=quantityWidget.getBoundingClientRect();
  if(editor.width>0&&editor.height>0)quantitySize={width:editor.width,height:editor.height};
  const body=card.querySelector('.panel-content'),scroll=card.querySelector('.panel-scroll');
  const padding=getComputedStyle(scroll),safe=getComputedStyle(doc.documentElement);
  const headerHeight=Math.ceil(header.getBoundingClientRect().height);
  const bodyHeight=Math.ceil(Math.max(body.scrollHeight,body.getBoundingClientRect().height)+parseFloat(padding.paddingTop)+parseFloat(padding.paddingBottom));
  layout={fontSize:safe.fontSize,safe:Object.fromEntries(['left','right','top','bottom'].map(k=>[k,parseFloat(safe.getPropertyValue('--quantity-safe-'+k))||0])),
   guideObstacles:[$('status-button'),$('identify-button'),doc.querySelector('.brand'),...(rail.hidden?[]:[playerControls,rail])]
    .filter(n=>getComputedStyle(n).visibility==='visible').map(n=>n.getBoundingClientRect().toJSON()).filter(r=>r.width&&r.height),
   rail:getComputedStyle(rail).visibility==='visible'?rail.getBoundingClientRect():null,
   top:Math.ceil(doc.querySelector('.arena-chrome').getBoundingClientRect().bottom)+10,headerBottom:Math.ceil(doc.querySelector('.arena-header').getBoundingClientRect().bottom),
   mini:$('minimap').getBoundingClientRect(),cycles:$('cycles-display').getBoundingClientRect(),buttons:doc.querySelector('.camera-controls').getBoundingClientRect(),sound:getComputedStyle(sound).visibility==='visible'?sound.getBoundingClientRect():new DOMRectReadOnly(),
   headerHeight,headerWidth:header.getBoundingClientRect().width,desired:headerHeight+bodyHeight};
  return layout;
 }
 let layoutFrame=null,layoutRevision=0,committedLayoutRevision=0;
 function invalidateLayout(){
  if(disposed)return;layoutDirty=true;layoutRevision++;
  if(layoutFrame===null)layoutFrame=requestAnimationFrame(()=>{layoutFrame=null;if(!disposed)position();});
 }
 const cameraControls=doc.querySelector('.camera-controls');
 const cameraObserver=new ResizeObserver(()=>{
  const r=cameraControls.getBoundingClientRect();
  rail.style.setProperty('--camera-height',r.height+'px');
  rail.style.setProperty('--camera-right',r.right+'px');
  invalidateLayout();
 });
 cameraObserver.observe(cameraControls);
 const observer=new ResizeObserver(invalidateLayout);for(const n of [rail,doc.querySelector('.arena-chrome'),card.querySelector('.panel-header'),card.querySelector('.panel-content'),$('minimap'),$('cycles-display'),$('status-button')])observer.observe(n);
 // Content can hide and return to its previous size within one task. In that
 // case ResizeObserver reports no change, although a synchronous overlay read
 // may have cached the intermediate height. Invalidate from actual content
 // mutations too; readiness-only disabled/ARIA writes are not layout changes.
 const contentObserver=new MutationObserver(records=>{
  if(records.some(r=>{
   const node=r.target.nodeType===1?r.target:r.target.parentElement;
   if(node?.closest('.panel-view')?.hidden)return false;
   return r.type!=='attributes'||r.oldValue!==r.target.getAttribute(r.attributeName);
  }))invalidateLayout();
 });
 contentObserver.observe(card.querySelector('.panel-content'),{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden','open'],attributeOldValue:true});
 const measureChrome=()=>{const chrome=doc.querySelector('.arena-chrome'),root=doc.documentElement,safe=getComputedStyle(root),insets=['left','right'].map(k=>parseFloat(safe.getPropertyValue('--quantity-safe-'+k))||0);root.style.setProperty('--launch-editor-space',Math.max(0,Math.min(globalThis.innerWidth,globalThis.visualViewport?.width??Infinity)-insets[0]-insets[1])+'px');root.style.setProperty('--chrome-bottom',Math.ceil(chrome.getBoundingClientRect().bottom+12)+'px');layoutDirty=true;};measureChrome();function resized(){if(panelPointers.size){panelClickCancelled=true;for(const[id,target]of panelPointers)if(target.hasPointerCapture?.(id))target.releasePointerCapture(id);panelPointers.clear();}if(quantityPointers.size){quantityClickCancelled=true;for(const[id,{target}]of quantityPointers)if(target.hasPointerCapture?.(id))target.releasePointerCapture(id);}clearInput();quantitySlot=null;quantityContext='';measureChrome();invalidateLayout();}
 listen(globalThis,'resize',resized);if(globalThis.visualViewport){listen(visualViewport,'resize',resized);listen(visualViewport,'scroll',resized);}
 listen(doc,'b2z-entry-cancel',()=>{pendingTerritory=null;if(motion.animation?.owner==='entry')motion.cancel();});
 listen(doc,'b2z-return-territory',e=>{if(e.detail?.current?.()){stopFollowing();cancelTap();pendingTerritory={...e.detail,until:performance.now()+10000};}});
 listen($('minimap'),'pointerdown',()=>arcade.cancelEntryNavigation?.(),true);listen($('minimap'),'keydown',()=>arcade.cancelEntryNavigation?.(),true);
 function locate(){arcade.cancelEntryNavigation?.();locateGeneration++;const c=arcade.anchor?.()??onPick.selected();if(!c||pointers.size)return;stopFollowing();cancelTap();motion.focus(c.cell,focusOptions(measure()));}
 listen(doc,'b2z-locate',locate);
 listen(doc,'b2z-view-cell',event=>{
  if(pointers.size||!card.hidden)return;
  stopFollowing();cancelTap();
  motion.focus(event.detail.cell,focusOptions(measure()));
 });
 listen(doc,'b2z-reservoir-focus',event=>{
  if(pointers.size)return;
  stopFollowing();cancelTap();
  const {tiles,width,height}=event.detail,m=measure(),v=visibleBounds(),left=Math.max(v.left+16,rail.getBoundingClientRect().right+8);
  const bottom=Math.min(v.top+v.height-16,minimapArea(m.mini).top-8);
  const panel=card.getBoundingClientRect(),frame=reservoirFrame(tiles,width,height,camera.basis);
  const top=Math.max(m.headerBottom+8,panel.bottom+8);
  motion.territory(frame,{left,right:v.left+v.width-16,top:Math.min(top,bottom-90),bottom});
 });listen(doc,'b2z-precision',()=>{});
 $('locate-destination').onclick=()=>{
  const destination=arcade.movementPanel?.()?.destination;
  if(destination!=null&&!pointers.size){stopFollowing();cancelTap();motion.focus(destination,focusOptions(measure()));}
 };
 $('ball-exit').onclick=()=>{
  if(motion.following)stopFollowing();else clearBalls();
  $('board').focus({preventScroll:true});
 };
 $('locate-context').onclick=$('focus-cannon').onclick=locate;
 $('status-button').onclick=()=>arcade.openStatus();for(const [launcher,kind] of [['centre-cannon','cannons'],['diverter-launcher','diverters'],['reservoir-launcher','reservoirs']]){
  $(launcher).onclick=event=>arcade.openRoster({kind,focusChoice:event.detail===0});
 }
 $('fit').onclick=()=>{arcade.cancelEntryNavigation?.();stopFollowing();cancelTap();if(lastView)anchor=anchorCache.resolve(lastView,lastSurface,arcade.account(),arcade.selectedCannon(),{x:camera.x,y:camera.y},{recenter:true,identity:lastIdentity});motion.overview(anchor??{x:camera.x,y:camera.y});zoomButtons();};
 $('zoom-in').onclick=()=>{arcade.cancelEntryNavigation?.();motion.zoom(1.4);zoomButtons();};$('zoom-out').onclick=()=>{arcade.cancelEntryNavigation?.();motion.zoom(1/1.4);zoomButtons();};
 listen(doc,'keydown',e=>{if(e.key==='Escape'){cancelTap();if(arcade.context()!=='account')clearBalls();arcade.cancel();e.preventDefault();}});
 function preferSite(cell){
  if(!arcade.structureContexts?.())return false;
  return arcade.tileSelectable?.(cell)||[...(lastView?.deflectors?.values()??[]),...(lastView?.cannons?.values()??[])].some(d=>d.cell===cell);
 }
 function down(e){if(e.button!==0)return;arcade.cancelEntryNavigation?.();keyboardTarget=null;const p=point(e);nativePairWorld=lastTap&&Math.hypot(p.x-lastTap.p.x,p.y-lastTap.p.y)<=7?lastTap.world:null;pointers.set(e.pointerId,p);canvas.setPointerCapture(e.pointerId);motion.cancel();
  if(pointers.size===1){origin=last=p;moved=false;pinched=false;fireGesture=null;const context=fireContext(),handlePress=e.currentTarget===handle;if(context)fireGesture={context,handlePress};owner=handlePress||aimingVicinity(camera,arcade.aim(),p,e.pointerType,arcade.moveSelection(),guideRects(),preferSite)?'aim':'pan';canvas.dataset.cursor=owner==='aim'?'aim':'camera';aimOrigin=arcade.aim()?camera.cellPoint(arcade.aim().cannon.cell):null;
   const hit=resolve(p);if(hit.kind!=='ball'||hit.id!==motion.following?.id)stopFollowing();
   if(owner==='aim'){cancelTap();if(!fireGesture&&e.currentTarget!==handle&&Math.hypot(p.x-aimOrigin.sx,p.y-aimOrigin.sy)>6)aimAt(p);}
  }
  else{pendingAim=null;pinch=pair();owner='camera';pinched=true;moved=true;cancelTap();motion.manual();}
  if(e.currentTarget!==handle)canvas.focus({preventScroll:true});e.preventDefault();
 }
 listen(canvas,'pointerdown',down);listen(handle,'pointerdown',down);
 listen(doc,'pointerdown',e=>{
  if(e.pointerType==='touch'&&pointers.size&&e.target!==canvas&&!handle.contains(e.target)){
   pendingAim=null;moved=pinched=true;cancelTap();
  }
 },true);
 listen(canvas,'pointermove',e=>{if(!pointers.has(e.pointerId))return;const p=point(e);pointers.set(e.pointerId,p);
  if(pointers.size>=2){const next=pair();if(pinch){camera.zoom(next.d/Math.max(1,pinch.d),pinch.x,pinch.y);camera.pan(next.x-pinch.x,next.y-pinch.y);}pinch=next;save();zoomButtons();return;}
  if(!last||pinched)return;if(owner==='aim'){if(!fireGesture||moved||Math.hypot(p.x-origin.x,p.y-origin.y)>6){pendingAim=p;moved=true;}}else{if(Math.hypot(p.x-origin.x,p.y-origin.y)>6){moved=true;cancelTap();motion.manual();}if(moved){camera.pan(p.x-last.x,p.y-last.y);save();}}last=p;
 });
 function resolveBoard(p,selection){
  return resolveInteraction(camera,onPick.cannons?.()??lastView?.cannons??new Map(),p,selection,arcade.aim(),lastPoints,arcade.structureContexts?.()?lastView?.deflectors:null);
 }
 let ownershipTarget=null,ownershipIdentity=null;
 const inspectingOwnership=()=>arcade.context()==='ownership';
 function updateOwnership(){
  if(!inspectingOwnership())return;
  const available=$('render-error').hidden&&lastView;
  const result=available&&ownershipIdentity===lastIdentity&&displayedOwnership(lastView,ownershipTarget,arcade.account());
  const text=result?result.subject+' · '+result.label:!available?'The arena must be available to inspect ownership.':ownershipTarget?'This object is no longer displayed.':'Choose an object or tile.';
  const status=$('ownership-result'),account=$('ownership-account'),details=$('ownership-details');
  if(status.textContent!==text)status.textContent=text;
  if(account.textContent!==(result?.account??''))account.textContent=result?.account??'';
  details.hidden=!result?.account;
 }
 listen(doc,'b2z-inspect-ownership',()=>{
  ownershipTarget=null;ownershipIdentity=null;keyboardTarget=null;cancelTap();stopFollowing();
  $('ownership-details').open=false;arcade.openOwnership();updateOwnership();
  ($('render-error').hidden&&lastView?canvas:card).focus({preventScroll:true});
 });
 function resolve(p){
  if(inspectingOwnership())return {kind:'ownership',target:resolveBoard(p,null)};
  if(p.additive){const hit=resolveBoard(p,null);if(hit.kind==='ball')return hit;}
  if(aimingVicinity(camera,arcade.aim(),p,p.pointerType??'mouse',arcade.moveSelection(),guideRects(),preferSite))return {kind:'aim'};
  const hit=resolveBoard(p,arcade.moveSelection());
  if(hit.kind==='cannon'&&arcade.hasCannon&&!arcade.hasCannon(hit.id))return {kind:'camera',cell:hit.cell};
  if(hit.kind==='camera'&&arcade.tileSelectable?.(hit.cell))return {kind:'tile',cell:hit.cell};
  return hit;
 }
 function activate(hit,p){
  if(hit.kind==='ownership'){
   ownershipTarget=hit.target;ownershipIdentity=lastIdentity;updateOwnership();return;
  }
  if(hit.kind==='place'||hit.kind==='invalid'){if(hit.cell!==null)arcade.chooseCell(hit.cell);return;}
  if(hit.kind==='cannon'||hit.kind==='deflector'||hit.kind==='tile'){
   stopFollowing();motion.cancel();
   const picked=hit.kind==='cannon'?arcade.selectCannon(hit.id):hit.kind==='deflector'?arcade.selectDeflector(hit.id):arcade.selectTile(hit.cell);
   if(picked)layoutDirty=true;return;
  }
  if(hit.kind==='ball'){
   if(arcade.hasBall&&!arcade.hasBall(hit.id))return;
   if(!p.additive&&ballSlots.size===1&&motion.following?.id===hit.id)return;
   stopFollowing();motion.cancel();selectTrajectory(ballSlots,hit.id,p.additive);
   if(!p.additive){arcade.selectBall();motion.follow(hit.id,lastIdentity,lastPoints.find(b=>b.id===hit.id));}
   return;
  }
  if(hit.kind==='aim')return;
  clearBalls();const w=camera.world(p.x,p.y),n=camera.cell(p.x,p.y);if(n!==null)onPick.cell(n,w,p);
 }
 function tap(p,type,eventTime=performance.now(),commit=null){const now=eventTime;
  if(type==='touch'){lastTap=null;if(commit)commit();else activate(resolve(p),p);return;}
  if(arenaClickPair(lastTap,p,now)){const target=lastTap.world;cancelTap();doubleHandled=true;if(motion.zoom(1.65,p.x,p.y,{keepFollow:false,world:target}))stopFollowing();return;}
  doubleHandled=false;lastTap={at:now,p,world:camera.world(p.x,p.y)};
  if(commit){commit();return;}
  const hit=resolve(p);
  // A mouse pair owns navigation. Keep tile/action and destination mutation
  // pending until the pair window closes so the first press cannot flash a panel.
  if(['place','invalid','tile'].includes(hit.kind))pendingTap={due:performance.now()+400,intent:placementIntent(hit,{context:arcade.intentContext(),identity:lastIdentity,sequence:gestureSequence,revision:arcade.revision()})};else activate(hit,p);
 }
 listen(canvas,'dblclick',e=>{e.preventDefault();e.stopPropagation();
  // Native click count remains decisive when a busy renderer delays event
  // handling past our modest pair window. Never commit while a pointer is down.
  if(doubleHandled){doubleHandled=false;return;}
  const p=point(e),target=nativePairWorld??lastTap?.world??camera.world(p.x,p.y);cancelTap();if(motion.zoom(1.65,p.x,p.y,{keepFollow:false,world:target}))stopFollowing();
 });
 function updateHover(){
  if(fireContext()&&!pointers.size){hover=null;canvas.dataset.cursor=pointer&&doc.elementFromPoint?.(pointer.x,pointer.y)===canvas?'aim':'camera';return;}
  if(keyboardTarget&&keyboardTarget.context===arcade.intentContext()&&!pointers.size){const selection=arcade.moveSelection(),cell=keyboardTarget.cell;hover=selection?(selection.legal?selection.legal(cell):selection.cells.includes(cell))?{kind:'place',cell}:null:arcade.tileSelectable?.(cell)?{kind:'tile',cell}:null;return;}
  if(disposed||doc.hidden||pointers.size||!pointer){hover=null;canvas.dataset.cursor=owner==='aim'?'aim':pointers.size&&moved?'grabbing':'camera';return;}
  const node=doc.elementFromPoint?.(pointer.x,pointer.y);hover=node&&node!==canvas?null:resolve(pointer);if(['camera','invalid','ownership'].includes(hover?.kind)||hover?.alternate)hover=null;canvas.dataset.cursor=hover?.kind??'camera';
 }
 listen(canvas,'pointermove',e=>{if(e.pointerType!=='touch')pointer=point(e);});
 listen(canvas,'pointerleave',()=>{pointer=null;hover=null;canvas.dataset.cursor='camera';});
 function clearInput(){pendingAim=null;fireGesture=null;if(quantityPointers.size)quantityClickCancelled=true;quantityPointers.clear();hideHelp();clearHelp();pointer=null;hover=null;cancelTap();motion.cancel();for(const id of pointers.keys())if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);pointers.clear();owner=null;origin=last=pinch=aimOrigin=null;moved=true;pinched=true;canvas.dataset.cursor='camera';}
 listen(doc,'b2z-reader-open',()=>{
  for(const [id,{target}] of quantityPointers)if(target.hasPointerCapture?.(id))target.releasePointerCapture(id);
  clearInput();
 });
 listen(doc,'visibilitychange',()=>{if(doc.hidden)clearInput();});listen(doc,'freeze',clearInput);listen(canvas,'webglcontextlost',()=>{clearInput();stopFollowing();});
 listen(canvas,'pointerup',e=>{
  const p=point(e),tracked=pointers.has(e.pointerId),fire=fireGesture;
  const still=tracked&&canvas.hasPointerCapture(e.pointerId)&&!moved&&!pinched&&Math.hypot(p.x-origin.x,p.y-origin.y)<=6;
  const adopt=still&&fire&&fire.context===fireContext()&&!fire.handlePress&&doc.elementFromPoint(e.clientX,e.clientY)===canvas;
  const isTap=still&&!fire&&owner==='pan'&&!fireContext();
  if(tracked)flushAim();
  pointers.delete(e.pointerId);
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  if(adopt||isTap){
   if(e.pointerType==='touch')completedTouch={at:performance.now(),x:e.clientX,y:e.clientY};
   tap(p,e.pointerType,e.timeStamp,adopt?()=>{
    const hit=resolveBoard(p,null);
    if(hit.kind==='ball'){activate(hit,p);return;}
    const cannon=arcade.aim()?.cannon;if(cannon)aimAt(p,camera.cellPoint(cannon.cell));
   }:null);
  }
  if(!pointers.size){origin=last=pinch=aimOrigin=null;owner=fireGesture=null;pinched=false;}
 });
 const cancel=e=>{if(!pointers.has(e.pointerId))return;pointers.delete(e.pointerId);pendingAim=null;owner=null;moved=true;pinched=true;pinch=null;cancelTap();};listen(canvas,'pointercancel',cancel);listen(canvas,'lostpointercapture',cancel);
 listen(canvas,'wheel',e=>{e.preventDefault();const p=point(e),{discrete,factor}=wheelZoom(e,camera.viewport.height);
  if(discrete){arcade.cancelEntryNavigation?.();motion.zoom(factor,p.x,p.y,{keepFollow:false,duration:130});}
  else{arcade.cancelEntryNavigation?.();motion.manual();camera.zoom(factor,p.x,p.y);save();zoomButtons();}
 },{passive:false});
 listen(handle,'keydown',e=>{const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];if(n){arcade.adjustAngle(n*(e.altKey?.01:e.shiftKey?5:1));e.preventDefault();e.stopPropagation();}});
 listen(canvas,'keydown',e=>{const d={ArrowLeft:[40,0],ArrowRight:[-40,0],ArrowUp:[0,40],ArrowDown:[0,-40]}[e.key];
  if(d&&e.altKey&&!inspectingOwnership()&&!fireContext()&&(arcade.moveSelection()||arcade.structureContexts?.())){
   cancelTap();stopFollowing();const selection=arcade.moveSelection(),context=arcade.intentContext(),n=keyboardTarget?.context===context?keyboardTarget.cell:selection?.cell??arcade.anchor()?.cell??camera.cell(camera.viewport.width/2,camera.viewport.height/2)??0,step=camera.tileStep(...{ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]),x=(n%camera.width+step[0]+camera.width)%camera.width,y=(Math.floor(n/camera.width)+step[1]+camera.height)%camera.height;
   keyboardTarget={cell:y*camera.width+x,context};pointer=null;const p=camera.cellPoint(keyboardTarget.cell);if(!p.visible)motion.go(motion.target(c=>c.centre(x+.5,y+.5)),{owner:'keyboard'});e.preventDefault();
  }
  else if(d){arcade.cancelEntryNavigation?.();keyboardTarget=null;cancelTap();stopFollowing();motion.go(motion.target(c=>c.pan(...d)),{owner:'keyboard'});e.preventDefault();}
  else if(['+','=','-','Home'].includes(e.key)){if(e.key!=='Home')arcade.cancelEntryNavigation?.();if(e.key==='Home')$('fit').click();else motion.zoom(e.key==='-'?1/1.25:1.25);e.preventDefault();}
  else if(e.key==='Enter'&&!fireContext()){if(!inspectingOwnership()&&keyboardTarget?.context===arcade.intentContext()){if(arcade.moveSelection())arcade.chooseCell(keyboardTarget.cell);else arcade.selectTile?.(keyboardTarget.cell);}else activate(resolve({x:camera.viewport.width/2,y:camera.viewport.height/2}),{x:camera.viewport.width/2,y:camera.viewport.height/2});e.preventDefault();}
  else if(e.key.toLowerCase()==='b'&&lastPoints.length){const ids=lastPoints.map(b=>b.id).sort((a,b)=>a-b),current=inspectingOwnership()?ownershipTarget?.id:lastSelectedBall(),id=ids[(ids.indexOf(current)+1)%ids.length];const target={kind:'ball',id};activate(inspectingOwnership()?{kind:'ownership',target}:target,{x:0,y:0});e.preventDefault();}
  else if(['[',']'].includes(e.key)){arcade.adjustAngle((e.key==='['?-1:1)*(e.altKey?.01:e.shiftKey?5:1));e.preventDefault();}
 });
 function visibleBounds(){const v=globalThis.visualViewport,m=measure(),left=(v?.offsetLeft??0)+m.safe.left,top=(v?.offsetTop??0)+m.safe.top;return{left,top,width:Math.max(0,Math.min(camera.viewport.width,v?.width??Infinity)-m.safe.left-m.safe.right),height:Math.max(0,Math.min(camera.viewport.height,v?.height??Infinity)-m.safe.top-m.safe.bottom)};}
 function quantityStrip(m,viewport){
  return quantityReservation==='strip'?quantityDockStrip({viewport,top:Math.max(m.headerBottom+10,viewport.top+8),...quantitySize,obstacles:[...m.guideObstacles,m.sound,m.cycles]}):null;
 }
 function compassRects(m){
  if(m.compassAngle!==camera.angle){
   m.compass=compass.map(button=>button.getBoundingClientRect());
   m.compassAngle=camera.angle;
  }
  return m.compass;
 }
 function quantityRail(m,viewport){
  const left=Math.max(viewport.left+8,Math.min(m.buttons.left,viewport.left+viewport.width-quantitySize.width-8));
  // An empty corner of the compass cluster leaves space for the editor.
  const middle=viewport.top+viewport.height/2;
  const lower=rail.hidden?[m.cycles,m.sound.top>middle?m.sound:null]:[m.rail];
  const obstacles=[m.mini,...compassRects(m),...lower].filter(r=>r&&(rail.hidden||r.top>middle)&&left<r.right&&left+quantitySize.width>r.left);
  const top=Math.min(m.buttons.top,viewport.top+viewport.height,...obstacles.map(r=>r.top))-quantitySize.height-4;
  return{left,top,right:left+quantitySize.width,bottom:top+quantitySize.height,...quantitySize};
 }
 function guideRects(){
  const m=measure(),r=[...m.guideObstacles,m.cycles,...(rail.hidden?[]:[m.sound])];
  if(arcade.movementPanel?.()&&!card.hidden&&cardBounds)r.push({...cardBounds,width:cardBounds.right-cardBounds.left,height:cardBounds.bottom-cardBounds.top});
  if(quantitySlot&&!quantityWidget.hidden)r.push(quantitySlot.rect);
  return r;
 }
 function minimapArea(rect){
  if(wasShort)return {left:0,right:0,top:0,bottom:0,width:0};
  const bounds=[rect,...compassRects(measure())],left=Math.min(...bounds.map(b=>b.left)),right=Math.max(...bounds.map(b=>b.right));
  return{left,right,top:Math.min(...bounds.map(b=>b.top)),bottom:Math.max(...bounds.map(b=>b.bottom)),width:right-left};
 }
 function lowerChrome(m){return [minimapArea(m.mini),...(rail.hidden?[m.cycles]:[]),...(quantityReservation==='rail'?[quantityRail(m,visibleBounds())]:[]),m.buttons];}
 function focusOptions(m,obstacles=lowerChrome(m)){
  const expanded=arcade.context()==='action';
  const lane=focusLane;
  const aimLane=expanded&&lane?.context===fireContext()&&lane.viewport===quantityViewport()?lane.rect:null;
  // Keep the landscape focus anchor below a full row of player controls.
  const top=!rail.hidden&&landscapeAimViewport(camera.viewport.width,camera.viewport.height)?Math.max(m.top,m.headerBottom+58):m.top;
  return {aimLane,top,safeTop:m.headerBottom+8,expanded,obstacles:expanded&&cardBounds?[...obstacles,cardBounds]:obstacles};
 }
 const landscapeAimViewport=(width,height)=>width>=640&&height>=350&&height<520;
 const overlaps=(a,b)=>a.left<b.right+2&&a.right>b.left-2&&a.top<b.bottom+2&&a.bottom>b.top-2;
 function positionQuantity(){
  const editor=arcade.launchEditor?.(),qa=arcade.aim(),movement=arcade.movementPanel?.();
  $('quantity-controls').hidden=!arcade.quantity?.()?.active;
  quantityWidget.hidden=!editor?.active||card.hidden||card.inert;
  if(quantityWidget.hidden){quantitySlot=null;quantityContext='';return;}
  const cell=qa?.cannon.cell??movement?.destination??movement?.source??arcade.anchor?.()?.cell;
  const origin=cell==null?null:camera.cellPoint(cell);
  const m=measure(),viewport=visibleBounds();
  const obstacles=[...m.guideObstacles,minimapArea(m.mini),m.cycles,m.buttons,m.sound,cardBounds];
  const aimTarget=qa&&!handle.hidden?handle.getBoundingClientRect():null;
  if(aimTarget)obstacles.push(aimTarget);
  if(movement?.source!=null){
   const source=camera.cellPoint(movement.source),radius=Math.max(24,camera.scale*.62);
   if(source.visible)obstacles.push({left:source.sx-radius,right:source.sx+radius,top:source.sy-radius,bottom:source.sy+radius});
  }
  const context=[arcade.mode(),cell,viewport.left,viewport.top,viewport.width,viewport.height,quantitySize.width,quantitySize.height].join('/');
  if(context!==quantityContext){quantityContext=context;quantitySlot=null;quantityDocked=wasShort||viewport.width<2*(Math.max(24,camera.scale*.62+2)+quantitySize.width+8);}
  const strip=quantityStrip(m,viewport);
  const rail=quantityReservation==='rail'?quantityRail(m,viewport):null;
  const dockLeft=rail?rail.left:strip?strip.left:quantityReservation==='inline'?Math.max(viewport.left+8,cardBounds.left+6):Math.max(viewport.left+8,Math.min(viewport.left+viewport.width-quantitySize.width-8,cardBounds.left+(cardBounds.right-cardBounds.left-quantitySize.width)/2)),dockTop=rail?rail.top:strip?strip.top:cardBounds.top+m.headerHeight-quantitySize.height-4,dock={left:dockLeft,top:dockTop,right:dockLeft+quantitySize.width,bottom:dockTop+quantitySize.height,...quantitySize};
  // The reserved rail knows the HUD, but its position is independent of
  // heading. A rail that would intercept the aim target needs a measured
  // alternate dock, even when a clipped arrow reports no collision.
  let clearDock=dock;
  if(aimTarget&&overlaps(dock,aimTarget)){
   const blocked=[...obstacles,ring.getBoundingClientRect()];
   const top=Math.max(m.headerBottom+10,viewport.top+8);
   clearDock=quantityDockStrip({viewport,top:Math.max(top,dock.top),...quantitySize,obstacles:blocked})
    ??quantityDockStrip({viewport,top,...quantitySize,obstacles:blocked});
  }
  // Unanchored actions use the external workspace dock. No world point is
  // assigned to automatic Join or an offscreen destination.
  let next={slot:'dock',mode:'dock',rect:dock};
  if(!origin?.visible&&viewport.width>700){
   const {width,height}=quantitySize,top=cardBounds.top;
   for(const left of [cardBounds.left-width-8,cardBounds.right+8]){
    const rect={left,top,right:left+width,bottom:top+height,width,height};
    if(left>=viewport.left+8&&rect.right<=viewport.left+viewport.width-8&&top>=viewport.top+8&&rect.bottom<=viewport.top+viewport.height-8
       &&!obstacles.some(r=>r&&r.left<rect.right+2&&r.right>left-2&&r.top<rect.bottom+2&&r.bottom>top-2)){
     next={slot:'workspace-side',mode:'dock',rect};break;
    }
   }
  }else if(origin?.visible){
   const a=(qa?.angle??0)*Math.PI/180,end=camera.screen(origin.x+Math.cos(a),origin.y+Math.sin(a));
   const guide=qa?aimingArrow(camera,qa,m.guideObstacles):movement?movementArrow(camera,movement.source,movement.destination):null;
   next=quantityPlacement({origin:{x:origin.sx,y:origin.sy},direction:{x:end.x-origin.sx,y:end.y-origin.sy},...quantitySize,scale:camera.scale,viewport,top:quantityReservation==='inline'?viewport.top+8:Math.max(m.headerBottom+10,viewport.top+8),obstacles,arrow:guide?.screen??[],dock:clearDock,preferDock:quantityDocked,allowTopSlots:Boolean(qa),previewSlots:viewport.width>700&&['start','deflect'].includes(arcade.mode()),previous:quantitySlot,locked:quantityPointers.size>0||pointers.size>0,editing:quantityWidget.contains(doc.activeElement)});
  }
  // A supported visible action has reserved measured space; never hide on slot exhaustion.
  // Extremely small or manually panned views can exhaust every slot. Keep
  // the editor reachable while allowing normal composition to recover.
  if(!next)next={slot:'dock',mode:'dock',rect:clearDock??dock};
  quantitySlot=next;if(next.mode==='dock'&&qa)quantityDocked=true;quantityWidget.dataset.placement=next.mode;$('quantity-controls').dataset.placement=next.mode;
  const left=`${Math.round(next.rect.left)}px`,top=`${Math.round(next.rect.top)}px`;if(quantityWidget.style.left!==left)quantityWidget.style.left=left;if(quantityWidget.style.top!==top)quantityWidget.style.top=top;
 }
 function placeAction(at,movement,bounds,width,m,top,context,initial,reflow){
  const narrow=bounds.width<=700&&!landscapeAimViewport(bounds.width,bounds.height);
  const left=Math.ceil(narrow&&!wasShort&&arcade.rules20Layout?.()?Math.max(bounds.left+8,(m.rail?.right??0)+6):bounds.left+8),right=Math.floor(bounds.left+bounds.width-8);
  const bottom=Math.floor(bounds.top+bounds.height-8);
  const preferred={x:initial.x,y:initial.y};
  const clamp=x=>Math.max(left,Math.min(right-width,x));
  const obstacles=[...m.guideObstacles,m.cycles,m.sound];
  if(!wasShort)obstacles.push(m.buttons,m.mini,...compassRects(m));
  if(quantityReservation==='rail')obstacles.push(quantityRail(m,bounds));
  const strip=quantityStrip(m,bounds);
  if(strip)obstacles.push(strip);
  if(quantitySlot&&(quantityPointers.size||quantityWidget.contains(doc.activeElement)))obstacles.push(quantitySlot.rect);
  if(!handle.hidden)obstacles.push(handle.getBoundingClientRect());
  if(at?.visible&&arcade.rules20Layout?.()&&fireContext()&&!wasShort){
   obstacles.push({left:at.sx-60,right:at.sx+60,top:at.sy-60,bottom:at.sy+60});
  }

  const lanes=[{x:left,y:top,dock:true},{x:right-width,y:top,dock:true}];
  if(at?.visible){
   const margin=movement?Math.max(27,camera.scale*.74):Math.ceil(camera.scale/Math.SQRT2+24);
   const target={left:at.sx-margin,right:at.sx+margin,top:at.sy-margin,bottom:at.sy+margin/2};
   if(movement){
    const guide=movementArrow(camera,movement.source,movement.destination)?.screen??[];
    for(const {x,y} of guide){
     if(Math.hypot(x-at.sx,y-at.sy)>margin+80)continue;
     target.left=Math.min(target.left,x-8);target.right=Math.max(target.right,x+8);
     target.top=Math.min(target.top,y-8);target.bottom=Math.max(target.bottom,y+8);
    }
    const source=movement.source==null?null:camera.cellPoint(movement.source);
    if(source?.visible)obstacles.push({left:source.sx-margin,right:source.sx+margin,top:source.sy-margin,bottom:source.sy+margin/2});
   }
   // Side lanes reserve 24px beyond the projected subject. Let small pans
   // use four of those pixels before relocating an otherwise clear pane.
   obstacles.push(!narrow&&!movement?{...target,left:target.left+4,right:target.right-4}:target);
   const middle=clamp(at.sx-width/2);
   lanes.unshift({x:middle,y:target.bottom+6},{x:middle,y:target.top-6-m.desired});
   if(!narrow){
    lanes.unshift({x:Math.ceil(target.right+6),y:at.sy-26},{x:Math.floor(target.left-6-width),y:at.sy-26});
    preferred.x=at.sx<left+(right-left)/2?target.right+6:target.left-6-width;
    preferred.y=at.sy-26;
   }
  }
  if(narrow)lanes.unshift({x:initial.x,y:initial.y});
  // A Move with no visible destination needs an edge dock so the player
  // can pick a new tile. Its old world-relative lane can cover the board.
  const moveLane=movement&&!at?.visible?'move-dock':'';
  // Explicit Focus changes the intended composition. A lane chosen mid-flight
  // can fit a collapsed toolbar above the source but not the opened pane.
  // Choose again at the final pose; ordinary pans retain their existing lane.
  const focusPhase=narrow?'':locateGeneration+'/'+(motion.animation?.owner==='focus');
  const key=[arcade.anchor?.()?.cell,movement?.destination,moveLane,focusPhase,bounds.left,bounds.top,bounds.width,bounds.height].join('/');
  const previous=actionPlacement?.key===key?actionPlacement:null;
  const options={
   bounds:{left,right,top:Math.ceil(top),bottom},width,header:m.headerHeight,
   height:context==='inspect'?m.headerHeight:m.desired,preferred,previous,lanes,obstacles,
   reflow
  };
  let candidate=actionPanelPlacement(options);
  // Try to clear nearby machinery without sacrificing natural height or the aim lane.
  if(!narrow&&candidate&&at?.visible&&arcade.rules20Layout?.()){
   const site=movement?.destination??arcade.anchor()?.cell;
   const radius=Math.max(12,camera.scale*.62);
   // A Fire toolbar directly beneath a different Cannon looks attached
   // to it. Keep half a toolbar of separation if an equally usable lane fits.
   const below=!landscapeAimViewport(bounds.width,bounds.height)&&fireContext()?m.headerHeight/2:0;
   const neighbours=arcade.neighbouringMachines(site).map(cell=>camera.cellPoint(cell))
    .filter(p=>p.visible).map(p=>({left:p.sx-radius,right:p.sx+radius,top:p.sy-radius,bottom:p.sy+radius/2+below}));
   if(neighbours.some(r=>candidate.x+candidate.width>r.left&&candidate.x<r.right&&candidate.y+candidate.visible>r.top&&candidate.y<r.bottom)){
    const clear=actionPanelPlacement({...options,obstacles:[...obstacles,...neighbours]});
    if(clear&&clear.visible>=candidate.visible)candidate=clear;
   }
  }
  if(candidate)actionPlacement={key,x:candidate.x,y:candidate.y};
  return candidate;
 }
 function position(){
  const accountLayer=$('account-layer');
  if(accountLayer.open){
   sourceLink.setAttribute('hidden','');
   const viewport=visibleBounds();
   accountLayer.style.setProperty('--account-height',Math.max(1,viewport.height-16)+'px');
   accountLayer.style.setProperty('--account-width',Math.max(1,viewport.width-16)+'px');
   accountLayer.style.left=(viewport.left+viewport.width/2)+'px';
   accountLayer.style.top=(viewport.top+viewport.height/2)+'px';
   $('locate-context').hidden=true;card.inert=false;card.classList.remove('offscreen');
   $('focus-cannon').hidden=true;handle.hidden=ring.hidden=quantityWidget.hidden=true;
   return;
  }
  if([...quantityPointers.values()].some(p=>p.viewport!==quantityViewport())){quantityClickCancelled=true;clearInput();quantitySlot=null;quantityContext='';}
  if(explained){
   if(explained.hidden||explained.getAttribute('aria-disabled')!=='true')hideHelp();
   else{const reason=explained.getAttribute('aria-label')+' · '+explained.title;if(hint.textContent!==reason)hint.textContent=reason;}
  }
  const rules20=Boolean(arcade.rules20Layout?.());
  if(doc.documentElement.classList.contains('rules20-layout')!==rules20){
   doc.documentElement.classList.toggle('rules20-layout',rules20);moveChrome(rules20);layoutDirty=true;
  }
  const height=Math.min(camera.viewport.height,globalThis.visualViewport?.height??Infinity);
  const editing=doc.activeElement?.matches('input:not([type=checkbox]),textarea') &&
   (quantityWidget.contains(doc.activeElement)||card.contains(doc.activeElement));
  const landscapeAim=landscapeAimViewport(camera.viewport.width,height);
  const landscapePlay=landscapeAim||camera.viewport.width>700&&height<520&&!editing;
  const short=height<520&&!landscapePlay&&(editing||arcade.context()==='action');
  const reserve=Boolean(arcade.launchEditor?.().active);
  const reservation=reserve?(height<280?'inline':short?'strip':'rail'):'none';
  if(reservation!==quantityReservation){quantityReserved=reserve;quantityReservation=reservation;card.dataset.quantityReserved=reservation;doc.documentElement.classList.toggle('quantity-constrained',reservation==='inline');doc.documentElement.classList.toggle('quantity-rail',reservation==='rail');audioMask=null;layoutDirty=true;}
  const movement=arcade.movementPanel?.();
  const changedShort=short!==wasShort,viewport=[camera.viewport.width,height].join('/');
  if(contractedCamera&&(contractedCamera.context!==arcade.intentContext()||cameraPose().some((n,i)=>n!==contractedCamera.applied[i])))contractedCamera=null;
  if(!movement&&changedShort&&short&&lastViewport&&arcade.anchor?.()&&!pointers.size){
   const pose=cameraPose();contractedCamera={context:arcade.intentContext(),pose,applied:pose};
  }
  doc.documentElement.classList.toggle('short-edit',short);if(changedShort){wasShort=short;layoutDirty=true;}
  if(viewport!==lastViewport||changedShort){
   lastViewport=viewport;layoutDirty=true;
   const c=arcade.anchor?.();
   if(!short&&contractedCamera&&!pointers.size){
    // Leaving the keyboard layout removes its temporary pan. The player may
    // have changed the view while contracted, in which case it was released above.
    const [x,y,scale]=contractedCamera.pose;
    motion.cancel();camera.scale=scale;camera.centre(x,y);
   }else if(!movement&&(editing||arcade.context()==='action')&&c&&!pointers.size){
    const p=camera.cellPoint(c.cell);
    if(landscapePlay&&fireContext()){motion.focus(c.cell,focusOptions(measure()));}
    else if(short||!p.visible){motion.cancel();camera.pan(short?camera.viewport.width-42-p.sx:0,measure().top+(short?24:80)-p.sy);}
   }
  }
  if(!short)contractedCamera=null;
  else if(contractedCamera)contractedCamera.applied=cameraPose();
  const aim=arcade.aim(),p=aim?camera.cellPoint(aim.cannon.cell):null;const aimLabel=aim?.kind==='deflect'?`Diverter direction ${aim.direction??aim.orientation}. Use arrow keys to cycle four directions.`:'Aim cannon',hideAim=short||!p?.visible;if(handle.getAttribute('aria-label')!==aimLabel)handle.setAttribute('aria-label',aimLabel);if(handle.hidden!==hideAim)handle.hidden=ring.hidden=hideAim;
  if(p?.visible){const a=aim.angle*Math.PI/180,end=camera.screen(p.x+Math.cos(a),p.y+Math.sin(a)),dx=end.x-p.sx,dy=end.y-p.sy,d=Math.hypot(dx,dy);
   const bearing=Math.atan2(dy,dx)+'rad';
   if(handle.style.getPropertyValue('--aim-bearing')!==bearing)handle.style.setProperty('--aim-bearing',bearing);
   for(const [node,k,value]of [[handle,'left',p.sx+dx/d*38-22],[handle,'top',p.sy+dy/d*38-22],[ring,'left',p.sx-38],[ring,'top',p.sy-38]]){const px=`${value}px`;if(node.style[k]!==px)node.style[k]=px;}}
  const destination=movement?.destination;
  const destinationOff=destination!=null&&!camera.cellPoint(destination).visible;
  if($('locate-destination').hidden===destinationOff)$('locate-destination').hidden=!destinationOff;
  const context=arcade.context?.(),c=['inspect','action'].includes(context)?arcade.anchor?.():null,at=movement?camera.cellPoint(movement.destination??movement.source):c?camera.cellPoint(c.cell):null,off=Boolean(!movement&&at&&!at.visible);$('locate-context').hidden=card.hidden||!off;card.classList.toggle('offscreen',off);card.inert=off;$('focus-cannon').hidden=!c;
  const anchored=Boolean(c&&!card.hidden&&!off);
  if(doc.documentElement.classList.contains('cannon-context')!==anchored){
   doc.documentElement.classList.toggle('cannon-context',anchored);layoutDirty=true;
  }
  const bounds=visibleBounds(),W=bounds.width,H=bounds.height,narrow=W<=700&&!landscapeAim;
  // A choice-only workspace needs the tool strip and subject, without wallet columns.
  const viewportKey=quantityViewport();
  const heldLayout=(panelPointers.size||quantityPointers.size)&&cardBounds?.viewport===viewportKey&&cardBounds.context===context;
  if(!heldLayout)card.toggleAttribute('data-unprepared',context==='action'&&$('prepared-card').hidden);
  const compact=!narrow&&card.hasAttribute('data-unprepared');
  // In short landscape a half-width lane must also clear the selected
  // machine. A 360px pane can straddle both lanes, leaving only the gap
  // between the orbit and the editor rail. Reflow the wallet rows instead.
  const sideWidth=landscapeAim&&W<=700&&context==='action'
   ?Math.floor(W/2-Math.ceil(camera.scale/Math.SQRT2+24)-14):360;
  const reading=['roster','status','reservoir-inspect','ownership'].includes(context);
  const horizontalRail=W>=640&&H<520;
  const railBox=rules20&&getComputedStyle(rail).visibility==='visible'?rail.getBoundingClientRect():null;
  const railRight=railBox&&!short&&((reading&&!horizontalRail)||(narrow&&['action','inspect'].includes(context)))?railBox.right:0;
  const paneLeft=Math.max(bounds.left+8,railRight+6);
  let cw=Math.max(1,Math.min(compact?264:360,Math.max(224,sideWidth),Math.floor(W-(paneLeft-bounds.left)-8)));
  const rosterLeft=context==='roster'&&railBox?Math.max(bounds.left+8,horizontalRail?railBox.left:railBox.right+6):null;
  if(rosterLeft!==null)cw=Math.min(cw,Math.floor(bounds.left+W-8-rosterLeft));
  const reflow=rules20&&landscapeAim&&context==='action'&&!card.hasAttribute('data-unprepared')
   ?{body:96,minWidth:224}:null;
  // Measure the width actually on screen. On reflow the chosen lane writes
  // its width below; ResizeObserver measures the newly wrapped content.
  if(!heldLayout&&!reflow&&card.style.width!==cw+'px'){card.style.width=cw+'px';layoutDirty=true;}
  const m=measure(),expanded=context==='action',lowerObstacles=lowerChrome(m);
  $('focus-cannon').disabled=Boolean(c&&focusedOn(camera,c.cell,focusOptions(m,lowerObstacles)));$('focus-cannon').title=$('focus-cannon').disabled?'Already focused':$('focus-cannon').getAttribute('aria-label');
  if(card.hidden||off){sourceLink.setAttribute('hidden','');positionQuantity();if(card.hidden)narrowPositionKey='';committedLayoutRevision=layoutRevision;return;}
  if(!motion.rotation)narrowQuarter=camera.quarter;
  let top=quantityReservation==='inline'?bounds.top+8:Math.max(m.top,bounds.top+8);
  if(landscapePlay&&c)top=bounds.top+8;
  if(narrow&&narrowQuarter&&!short&&at&&arcade.structureContexts?.()){
   top=Math.max(bounds.top+8,m.headerBottom+8,rules20?0:m.sound.bottom-m.headerHeight+8);
  }
  if(short&&!quantityReserved)top=Math.max(top,(rules20?m.headerBottom:m.cycles.bottom)+6);
  let x=bounds.left+W-cw-8,y=top,bottom=bounds.top+H-(short?8:72);
  if(short&&m.cycles.top>bounds.top+H/2)bottom=Math.min(bottom,m.cycles.top-4);
  if(context==='roster'){
   if(rules20){
    x=rosterLeft??paneLeft;
    y=Math.max(bounds.top+8,m.headerBottom+8);
   }else{
    const launcher=home.getBoundingClientRect();
    x=Math.max(bounds.left+8,Math.min(launcher.left,bounds.left+W-cw-8));
    y=Math.max(bounds.top+8,launcher.bottom+6);
   }
  }
  if(movement&&short){const strip=quantityStrip(m,bounds);if(strip)top=Math.max(top,strip.bottom+8);}
  if(!movement&&at){
   if(narrow){x=paneLeft;y=short?Math.max(top,Math.min(154,H-158)):Math.min(top+96,Math.max(top,H-360));
    // Keep the layout fixed during the quarter turn, then clear the new aim
    // orbit using the card. The selected tile and camera centre stay put.
    // Focus uses the current card as an obstacle. Keep its clearance stable
    // across that explicit camera movement, just as during ordinary panning.
    // Explicit Focus can clear the old source from the toolbar's lane.
    // Re-measure after it settles, before the player expands Fire.
    if(context==='inspect'&&!motion.active)narrowFocusGeneration=locateGeneration;
    const key=[c.id,c.cell,bounds.left,bounds.top,W,H,short,narrowQuarter,narrowFocusGeneration].join('/');
    if(key!==narrowPositionKey){narrowPositionKey=key;narrowY=y;narrowAimClearance=0;narrowAimTop=0;narrowAimBottom=Infinity;
     if(!short&&narrowQuarter&&at.sx+64>x&&at.sx-64<x+cw){
      const upper=at.sy-64,lower=at.sy+64;
      const hudBottom=Math.min(bottom,...[minimapArea(m.mini),m.buttons].filter(r=>r.width&&x+cw>r.left&&x<r.right).map(r=>r.top-8));
      if(upper-top>=hudBottom-lower&&upper-top>=m.headerHeight+96)narrowAimBottom=upper;
      else if(hudBottom-lower>=m.headerHeight+96)narrowAimTop=lower;
     }
     const above=camera.scale*.60+2,below=camera.scale*.17+2,half=camera.scale*.62+2;
     if(!short&&at.sy>=top&&at.sy<y+m.headerHeight&&at.sx+half>x&&at.sx-half<x+cw)narrowAimClearance=at.sy+below+8;
     if(!short&&motion.animation?.owner!=='focus'&&at.sx+half>x&&at.sx-half<x+cw&&at.sy+below+4>y&&at.sy-above-4<y+m.headerHeight){const bottom=Math.min(H-72,...lowerObstacles.filter(r=>r.width).map(r=>r.top-8));narrowY=Math.max(top,Math.min(at.sy+below+8,bottom-m.headerHeight-96));}
    }y=narrowY;
   }

  }
  const strip=quantityStrip(m,bounds);
  if(quantityReservation==='inline')y=top;
  else if(quantityReserved&&short){y=Math.max(strip?strip.bottom+8:top,Math.min(y,bottom-m.headerHeight-96));}
  for(const obstacle of(short||movement||!narrow?[]:lowerObstacles))if(obstacle.width&&x+cw>obstacle.left&&x<obstacle.right)bottom=Math.min(bottom,obstacle.top-8);
  let fireFrame=null;
  if(!movement&&narrow&&at&&!short){
   // The collapsed toolbar and its expanded actions share an anchor. The
   // quantity rail can shorten the scrollport without moving that anchor.
   const panelBottom=Math.min(bounds.top+H-72,...[minimapArea(m.mini),m.buttons].filter(r=>r.width&&x+cw>r.left&&x<r.right).map(r=>r.top-8));
   const unobstructedBottom=bottom;
   bottom=Math.min(bottom,narrowAimBottom);
   const clear=Math.min(Math.max(narrowAimClearance,narrowAimTop),bottom-m.headerHeight-96);
   y=Math.max(top,clear,Math.min(y,Math.min(panelBottom,narrowAimBottom)-m.headerHeight-240));
   const useful=Math.min(240,Math.max(0,m.desired-m.headerHeight));
   if(rules20&&quantityReservation==='rail'&&aim&&arcade.mode()==='ball'){
    // Reserve the normal payment pane before framing the Cannon. The old
    // orbit can otherwise consume the pane's scrollport; the HUD and quantity
    // rail retain their measured footprints below the pane.
    // The pane sits beside the rail, so only the actual header sets its top.
    const clearTop=Math.max(bounds.top+8,m.headerBottom+4);
    const naturalBottom=clearTop+m.desired,readingBottom=clearTop+m.headerHeight+useful;
    const rail=quantityRail(m,bounds),right=bounds.left+W-8;
    const obstacles=[m.mini,...compassRects(m),m.buttons,m.rail,rail].filter(Boolean);
    // Try the complete pane first. Only use the bounded reading height when
    // the natural body would leave no usable orbit. A horizontal editor can
    // leave more aiming space above it than beside it.
    for(const paneBottom of new Set([naturalBottom,readingBottom])){
     if(paneBottom>unobstructedBottom)continue;
     const frameTop=paneBottom+1;
     for(const left of [rail.right+4,paneLeft,bounds.left+8]){
      const frameBottom=Math.min(bounds.top+H-8,...obstacles
       .filter(r=>r.width&&r.right>left&&r.left<right&&r.bottom>frameTop)
       .map(r=>r.top));
      if(right-left>=120&&frameBottom-frameTop>=120){
       fireFrame={left,right,top:frameTop,bottom:frameBottom};
       y=clearTop;bottom=paneBottom;break;
      }
     }
     if(fireFrame)break;
    }
    if(!fireFrame&&readingBottom<=unobstructedBottom&&bottom-y-m.headerHeight<useful){
     y=clearTop;bottom=readingBottom;
    }
   }
  }else if(!movement&&quantityReserved&&!short&&narrow){
   const useful=Math.max(0,m.desired-m.headerHeight);
   y=Math.max(top,Math.min(y,bottom-m.headerHeight-useful));
  }
  if(heldLayout){
   positionQuantity();committedLayoutRevision=layoutRevision;return;
  }
  // Keep the Fire composition lane on narrow screens. Try the ordinary bounded
  // lanes first elsewhere, including both Move variants.
  // After a deliberate pan, move the panel if it covers the orbit.
  // Keep the nominal focus lane: moving a panel must not start a camera command.
  const orbitBlocked=narrow&&!short&&rules20&&fireContext()&&at?.visible&&
   at.sx+60>x&&at.sx-60<x+cw&&at.sy+60>y&&at.sy-60<Math.min(bottom,y+m.desired);
  const paneAimTarget=orbitBlocked&&!handle.hidden?handle.getBoundingClientRect():null;
  const paneCoversAim=paneAimTarget&&overlaps({left:x,right:x+cw,top:y,bottom:Math.min(bottom,y+m.desired)},paneAimTarget);
  const alternative=expanded&&narrow&&!movement&&(orbitBlocked||(!fireFrame&&bottom-y<m.desired));
  const placement=movement||(!narrow&&['inspect','action'].includes(context))||alternative
   ?placeAction(at,movement,bounds,cw,m,top,context,{x,y},reflow):null;
  // A full pane still wins. If its nominal portrait lane crosses the handle,
  // compare the clear lanes with shortening that pane above the exact target.
  const clearAbove=paneCoversAim?Math.floor(paneAimTarget.top-6)-y:0;
  const usePlacement=placement&&(!alternative||placement.visible===m.desired||
   (paneCoversAim&&placement.visible>=Math.max(m.headerHeight+96,clearAbove)));
  if(usePlacement){({x,y,bottom,width:cw}=placement);}
  else if(paneCoversAim&&clearAbove>=m.headerHeight+96)bottom=Math.min(bottom,y+clearAbove);
  if(reading){
   const right=x+cw;
   for(const r of [m.mini,...compassRects(m),m.buttons,m.rail].filter(Boolean)){
    if(r.right<=x||r.left>=right||r.bottom<=y)continue;
    if(r.top<y)y=r.bottom+6;
    else bottom=Math.min(bottom,r.top-6);
   }
  }
  // One scrollport, sized from content after the final placement has been chosen.
  // A reading pane can scroll within the space above the compass. Reserving
  // the wallet minimum here would put the last lines underneath its buttons.
  const minimum=usePlacement||movement?0:reading?44:quantityReserved?Math.min(96,Math.max(0,bottom-top-m.headerHeight)):96,room=Math.floor(Math.max(minimum,bottom-y-m.headerHeight)),bodyHeight=context==='inspect'?0:Math.min(room,Math.max(0,m.desired-m.headerHeight)),next=[Math.round(x),Math.round(y),Math.round(cw),Math.round(room),Math.ceil(bodyHeight)].join('/');
  if(next!==positionKey){audioMask=null;positionKey=next;card.style.left=`${Math.round(x)}px`;card.style.top=`${Math.round(y)}px`;card.style.width=`${cw}px`;card.style.maxHeight='none';card.style.setProperty('--body-space',`${Math.floor(room)}px`);card.style.setProperty('--body-height',`${Math.ceil(bodyHeight)}px`);}
  cardBounds={left:x,right:x+cw,top:y,bottom:y+m.headerHeight+bodyHeight,viewport:viewportKey,context};
  // Keep provenance legible when a neighbouring structure sits next to the
  // pane. The leader follows the selected source, including during Move.
  const subject=c&&camera.cellPoint(c.cell);
  const showSource=rules20&&expanded&&subject?.visible&&W>700&&H>=520;
  sourceLink.toggleAttribute('hidden',!showSource);
  if(showSource){
   const a=cardBounds,clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
   const shoulder=a.top+m.headerHeight,toolbarRight=Math.min(a.right,a.left+m.headerWidth);
   const edges=[[a.left,clamp(subject.sy,a.top+10,a.bottom-10)],
    [a.right,clamp(subject.sy,shoulder+10,a.bottom-10)],
    [clamp(subject.sx,a.left+10,toolbarRight-10),a.top],
    [clamp(subject.sx,a.left+10,a.right-10),a.bottom]];
   if(a.right-toolbarRight>=20&&a.bottom>shoulder)
    edges.push([clamp(subject.sx,toolbarRight+10,a.right-10),shoulder]);
   const target={x:subject.sx,y:subject.sy},radius=Math.max(12,camera.scale*.53);
   const neighbours=arcade.neighbouringMachines(c.cell).map(cell=>camera.cellPoint(cell))
    .filter(point=>point.visible).map(point=>({x:point.sx,y:point.sy-camera.scale*.18}));
   // A leader crossing another machine would reinforce the wrong association.
   const routes=edges.map(([x,y])=>{
    const from={x,y};
    const collisions=neighbours.filter(point=>segmentDistance(point,from,target)<radius).length;
    return {x,y,collisions,length:Math.hypot(x-target.x,y-target.y)};
   }).sort((a,b)=>a.collisions-b.collisions||a.length-b.length);
   const {x,y}=routes[0],d=`M${x} ${y}L${subject.sx} ${subject.sy}m-6 0a6 6 0 1 0 12 0a6 6 0 1 0-12 0`;
   for(const path of sourceLink.children)if(path.getAttribute('d')!==d)path.setAttribute('d',d);
  }
  focusLane=fireFrame?{context:fireContext(),viewport:quantityViewport(),rect:fireFrame}:null;
  const site=aim?.cannon.cell??arcade.moveSelection()?.cell??c?.cell,compose=[context,arcade.mode(),c?.id,c?.cell,site,W,H,short,locateGeneration,fireFrame?narrowQuarter:'',fireFrame?m.fontSize:''].join('/');
  if(compose!==compositionKey){compositionKey=compose;if(!movement&&narrow&&c&&expanded&&!pointers.size&&!arcade.structureContexts?.()){
   const intended=motion.animation?.owner==='focus'?Object.assign(Object.create(Object.getPrototypeOf(camera)),camera,motion.animation.to):camera;
   // The dock can sit where a keyboard-contracted shot used to frame the cannon.
   const interactive=!short&&Boolean(aim),fitInteractive=interactive&&W<=375&&site!==c.cell;
   const clearTop=Math.max(m.headerBottom+(fitInteractive?0:8),strip?strip.bottom+4:0);
   const target=previewComposition(intended,c.cell,site,{left:8,right:W-8,top:clearTop,bottom:y-(fitInteractive?0:6)},{interactive,fitInteractive});
   if(target){if(short){motion.cancel();Object.assign(camera,target);if(contractedCamera)contractedCamera.applied=cameraPose();}else motion.go(target,{owner:'composition'});}
  }else if(fireFrame&&!pointers.size){
   const focus=motion.animation?.owner==='focus';
   const intended=focus?Object.assign(Object.create(Object.getPrototypeOf(camera)),camera,motion.animation.to):camera;
   const target=previewComposition(intended,c.cell,site,fireFrame,{fitInteractive:true});
   if(target)motion.go(target,{owner:focus?'focus':'composition'});
  }}
  positionQuantity();committedLayoutRevision=layoutRevision;
 }
 listen(doc,'b2z-overlay',()=>{hideHelp();clearHelp();layoutDirty=true;position();});
 const layer=$('trajectory-guide'),template=layer.querySelector('g');
 const trajectories=trajectoryColors.map((color,slot)=>{
  const group=slot?template.cloneNode(true):template;
  if(slot)layer.append(group);
  const gradient=group.querySelector('linearGradient'),line=group.querySelector('line');
  group.style.color=color;gradient.id='trajectory-fade-'+slot;line.setAttribute('stroke','url(#'+gradient.id+')');
  const arrow=group.querySelector('.trajectory-heading'),wing=group.querySelector('.trajectory-wing');
  return {group,gradient,line,wing,arrow,key:''};
 });
 function drawTrajectory(){
  layer.toggleAttribute('hidden',!ballSlots.size);
  if(!ballSlots.size)return;
  const m=measure(),rects=[...m.guideObstacles,$('centre-cannon').getBoundingClientRect(),...compassRects(m),m.mini,m.cycles,m.buttons,m.sound,!card.hidden&&cardBounds,quantitySlot?.rect,!handle.hidden&&handle.getBoundingClientRect()].filter(r=>r&&r.right>r.left&&r.bottom>r.top);
  const bounds=visibleBounds(),ids=[];
  bounds.right=bounds.left+bounds.width;bounds.bottom=bounds.top+bounds.height;
  for(const [id,slot] of ballSlots)ids[slot]=id;
  for(const [slot,i] of trajectories.entries()){
   const id=ids[slot],velocity=lastView?.balls.get(id),ball=displayedBall(lastView,velocity,lastTime);
   const guide=trajectoryGuide(camera,ball,velocity,rects,lastView,bounds);
   // A clipped offscreen stroke can remain useful without a terminal wing.
   // An onscreen Ball always gets an arrowhead, including on a short friendly run.
   const heading=guide?.wings?null:attachedBallHeading(camera,ball,velocity,bounds,rects);
   i.group.toggleAttribute('hidden',!guide&&!heading);
   if(guide&&!heading){
    const {start,end,wings}=guide,key=['world',id,start.x,start.y,end.x,end.y,Boolean(wings)].join('/');
    if(i.key===key)continue;i.key=key;i.group.dataset.ballId=String(id);i.group.dataset.kind='world';
    for(const n of [i.line,i.gradient])for(const [k,v] of Object.entries({x1:start.x,y1:start.y,x2:end.x,y2:end.y}))n.setAttribute(k,v);
    i.wing.setAttribute('d',wings?`M${wings[0].x} ${wings[0].y}L${end.x} ${end.y}L${wings[1].x} ${wings[1].y}`:'');
   }else if(heading){
    const {x,y,angle,offset}=heading,key=['attached',id,x,y,angle,offset].join('/');
    if(i.key===key)continue;i.key=key;i.group.dataset.ballId=String(id);i.group.dataset.kind='attached';
    i.arrow.setAttribute('transform',`translate(${x} ${y}) rotate(${angle}) translate(${offset} 0)`);
   }
  }
 }
 const audioNodes=[doc.querySelector('.arena-chrome'),card,$('activity-dock'),$('minimap'),$('cycles-display'),doc.querySelector('.camera-controls'),rail,doc.querySelector('.audio-controls'),quantityWidget,$('motion-wait'),$('render-error'),$('locate-context')].filter(Boolean);
 let audioMask=null,audioMaskKey='';const dirtyAudio=()=>{audioMask=null;};const audioObserver=new ResizeObserver(dirtyAudio);for(const node of audioNodes)audioObserver.observe(node);
 const audioMutation=new MutationObserver(dirtyAudio);for(const node of audioNodes)audioMutation.observe(node,{attributes:true,attributeFilter:['hidden','style','class']});listen(doc,'b2z-audio-layout',dirtyAudio);listen(globalThis,'resize',dirtyAudio);listen(doc,'scroll',dirtyAudio,true);
 return{
  audioOccluders(canvasRect=canvas.getBoundingClientRect()){const key=[canvasRect.left,canvasRect.top,canvasRect.width,canvasRect.height].join('/')+'/'+audioNodes.map(n=>n.hidden).join('/')+'/'+cardBounds?.bottom;if(key===audioMaskKey&&audioMask)return audioMask;audioMaskKey=key;audioMask=[];for(const node of audioNodes){if(node.hidden||node.closest('[hidden]')||getComputedStyle(node).visibility==='hidden')continue;let r=node.getBoundingClientRect();if(node===card&&cardBounds)r={...r.toJSON(),left:Math.min(r.left,cardBounds.left),right:Math.max(r.right,cardBounds.right),top:Math.min(r.top,cardBounds.top),bottom:Math.max(r.bottom,cardBounds.bottom)};if(r.width&&r.height)audioMask.push({left:r.left-canvasRect.left,right:r.right-canvasRect.left,top:r.top-canvasRect.top,bottom:r.bottom-canvasRect.top});}return audioMask;},
  speechObstacles(canvasRect){const rows=[...this.audioOccluders(canvasRect)],qa=arcade.aim(),arrow=qa&&aimingArrow(camera,qa,guideRects())?.screen;if(arrow)for(let i=1;i<arrow.length;i++){const a=arrow[i-1],b=arrow[i];rows.push({left:Math.min(a.x,b.x)-12,right:Math.max(a.x,b.x)+12,top:Math.min(a.y,b.y)-12,bottom:Math.max(a.y,b.y)+12});}return rows;},
  resize:invalidateLayout,
  layoutState:()=>({quantity:quantitySlot&&{...quantitySlot},quantityDocked,quantityReserved,quantityReservation,quantitySize:{...quantitySize},quantityPointers:quantityPointers.size,quantityClickCancelled,dirty:layoutDirty,pendingFrame:layoutFrame!==null,revision:layoutRevision,committedRevision:committedLayoutRevision,desired:layout?.desired,positionKey,compositionKey,cardBounds:cardBounds&&{...cardBounds}}),
  guideObstacles:guideRects,hover:()=>hover,followedBall:()=>motion.following?.id??null,selectedBalls:()=>ballSlots,controller:motion,mapAnchor:()=>anchor,rebaseFollow(){if(motion.following)followRebase=true;},invalidateFollow(){cancelTap();clearBalls();anchorCache.reset();},overlays(){},
  advance(v,time,now=performance.now(),identity=lastIdentity,points=displayedBalls(v,time)){
   flushAim();
   if(disposed||doc.hidden)return;lastView=v;lastTime=time;lastPoints=points;lastIdentity=identity;updateOwnership();
   if(pendingTerritory){const p=pendingTerritory;if(!p.current()||now>p.until)pendingTerritory=null;else if(camera.width===p.world.width&&camera.height===p.world.height){pendingTerritory=null;const m=measure(),bottom=Math.min(camera.viewport.height-24,...[m.mini,m.cycles,m.buttons].filter(r=>r.width).map(r=>r.top-12));motion.territory(accountTerritoryFrame(p.world,p.account,camera.basis),{left:24,right:camera.viewport.width-24,top:m.headerBottom+24,bottom:Math.max(m.headerBottom+100,bottom)});}}
   for(const id of ballSlots.keys())if(!v.balls.has(id))ballSlots.delete(id);
   const following=motion.following;
   if(following&&(arcade.selectedCannon()!==null||arcade.selectedDeflector?.()!=null||!ballSlots.has(following.id)||following.identity!==identity))stopFollowing();
   if(pendingTap&&!pointers.size&&now>=pendingTap.due){const t=pendingTap;pendingTap=null;if(samePlacementContext(t.intent,{context:arcade.intentContext(),identity,sequence:gestureSequence})){
    if(t.intent.kind==='tile'&&arcade.tileSelectable(t.intent.cell))activate(t.intent);
    else if(t.intent.kind!=='tile'&&arcade.moveSelection())arcade.chooseCell(t.intent.cell);
   }}

   if(followRebase&&motion.following){const id=motion.following.id,p=points.find(b=>b.id===id);if(p)motion.follow(id,identity,p);followRebase=false;}
   motion.update(now,{point:points.find(b=>b.id===motion.following?.id),time,identity});syncCompass();zoomButtons();
   const announcement=ballSlots.size?`${motion.following?'Following':'Selected'} ball${ballSlots.size===1?'':'s'} ${[...ballSlots.keys()].join(', ')}. Press Escape to clear.`:'';if($('follow-announcement').textContent!==announcement){
    $('follow-announcement').textContent=announcement;
    $('ball-mode').hidden=!ballSlots.size;
    $('ball-mode-label').textContent=ballSlots.size?`${motion.following?'Following':'Selected'} ${ballSlots.size===1?'Ball':'Balls'} #${[...ballSlots.keys()].join(', #')} · Current heading`:'';
    $('ball-exit').textContent=motion.following?'Stop following':'Clear selection';
   }
  },
  update(v,surface){zoomButtons();if(v)lastView=v;if(surface)lastSurface=surface;if(lastView){anchor=anchorCache.resolve(lastView,lastSurface,arcade.account(),arcade.selectedCannon(),{x:camera.x,y:camera.y},{identity:lastIdentity});updateHover();position();map.draw(lastView,lastSurface,arcade.selectedCannon(),arcade.account(),lastPoints.find(b=>b.id===(motion.following?.id??lastSelectedBall())),arcade.moveSelection(),arcade.selectedDeflector?.());drawTrajectory();}},
  dispose(){cameraObserver.disconnect();audioObserver.disconnect();audioMutation.disconnect();quantityObserver.disconnect();quantityPointers.clear();disposed=true;motion.cancel({follow:true});map.dispose();observer.disconnect();contentObserver.disconnect();cancelAnimationFrame(layoutFrame);clearTimeout(saveTimer);clearHelp();clearTimeout(helpHide);if(!rail.hidden)moveChrome(false);doc.documentElement.classList.remove('cannon-context','quantity-constrained','quantity-rail','rules20-layout');for(const fn of cleanups)fn();pointers.clear();},open:()=>arcade.openAccount()
 };
}
