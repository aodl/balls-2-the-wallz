import {accountProgress} from './territory-entry.mjs';
import {actionTopics,fieldGuide} from './field-guide.mjs';
import {constructionPresentation} from './manufacturing.mjs';
import {economyAt} from '../../packages/kernels/b2z/economy17.mjs';
import {DAY_NS} from '../../packages/protocol/economy17.generated.mjs';
import {fitShout} from '../../packages/protocol/shout.mjs';
import {competitiveReservoirs,contextSupported,shoutSupported,spacingSupported,reservoirSupported,economySupported} from './context-policy.mjs';
import {contextReason,contextSites,firstContextDestination,siteOccupant} from './context-sites.mjs';
import {SCREEN_ORIENTATIONS,screenDirection} from '../../packages/protocol/context-structures.mjs';
import{deflectorSupported,snappedDeflectorDegrees,orientationFromDegrees,deflectorDegrees,reorientEntryDegrees}from'./deflector-policy.mjs';
import{deflectorSites}from'./deflector-sites.mjs';
import {paneAccent} from './theme.mjs';
import {fitCry,validateCry}from'../../packages/protocol/war-cry.mjs';
import {clearanceActive}from'../../packages/protocol/territory-clearance.mjs';
import {warCrySupported}from'./war-cry-policy.mjs';
import {shortRecipient,paymentCopyValue} from './payment-presentation.mjs';
import {MAX_QUANTITY} from '../../packages/protocol/memo-v6.mjs';
import {nearestDestination,destinationLegality,moveLegalityIdentity} from './destination-search.mjs';
import {cellDistance} from '../../packages/protocol/territory-clearance.mjs';
/** UX-01..10/13. Local declaration and composer; no payment or game update client. */
import {describeTextMemo} from '../../packages/protocol/memo.mjs';
import {parseSendingAccount,paymentDestination,identityStore,accountColor} from './identity.mjs';
import {cannonReference} from './play-reference.mjs';
import {reservoirStandings} from '../../packages/protocol/reservoir.mjs';
import {islandAt,quoteV6,prepareQuoteV6,legalMoveDestination,legalAdjacentSites} from './action-quote-v6.mjs';
import {createHandoffs,instructionKey,receiptSummary} from './handoff.mjs';
import {encodedHeading,displayHeading,worldToScreen,storedHeadingForMemo} from './headings.mjs';
import {ownedReservoirs} from './owned-reservoirs.mjs';
import {experienceStatus} from './experience-status.mjs';
export function formatIcp(e8s){if(typeof e8s!=='bigint'||e8s<0n)throw Error('exact nonnegative e8s required');const d=(e8s%100000000n).toString().padStart(8,'0').replace(/0+$/,'');return `${e8s/100000000n}${d?'.'+d:''} ICP`;}
export const transferMemo=degrees=>describeTextMemo('angle',degrees);
/** UX-08/10: describe the current proposal. */
export function paymentWarning(q){return Number.isSafeInteger(q?.cell)&&q.cell>=0&&['move','start','deflect','deflector_move','reservoir'].includes(q.action)?'If another player claims your chosen tile before your action is processed, the action fails and your ICP remains spent.':'Payments and unused ICP are kept; no automatic refunds.';}
export function createArcade(doc,{paymentCurrent=()=>true}={}){
 const construction=constructionPresentation();
 const $=id=>doc.getElementById(id),text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
 let cry='',composing=false,cryProblem='',cryBudget=null,copyVersion=0,copyTimer=null;
 let pricedAt=null,pricingRate=null;
 let aboutTopic=null,aboutIntent=null;
 let intentVersion=0,entryGeneration=0,entryPending=null,observationReady=null;
 let deflectWorld=null,deflectConfig=null,deflectKey=null,deflectSearch=null,deflectLegality=null,deflectReady=false,defaultDeflect=null;
 let moveWorld=null,moveConfig=null,moveFingerprint=null,moveKey=null,moveSearch=null,moveLegality=null,moveReady=false,defaultMove=null;
 let sitesWorld=null,sitesConfig=null,sitesAccount=null,sitesRevision=null,eligibleSites=[];
 let declaration=null,context=null,store=null,storage,history,world,config,source,destination,revision='',refs=[],id=null,mode='inspect',view=null,degrees='0',worldAngle='225',quantity=1,siteKey='',cell=null,quote=null,manual=null,busy=false,pending=null,status={canPrepare:false,label:'Verifying game'},receipts=[],preferences={},cameraState=null,opener=null,planningBehind=false,activityKey='',rosterKey='',announcedStatus=null;
 try{storage=globalThis.localStorage;}catch{}
 const selected=()=>refs.find(c=>c.id===id),mine=()=>refs.filter(c=>c.account===declaration?.account);
 let tileSelection=null,deflectorId=null,preferredBuild=null,ballIds=new Set();
 const strictPlacement=()=>economySupported(config);
 const structureContexts=()=>contextSupported(config);
 const rules20Layout=()=>(world?.version===12&&config?.rules_version===20)||(world?.version===13&&competitiveReservoirs(config));
 const pickedDeflector=()=>world?.deflectors?.find(d=>d.id===deflectorId);
 const tileOwn=()=>tileSelection!==null&&contextSites(world,config).owns(declaration?.account,tileSelection);
 const deflectorOwn=()=>{const d=pickedDeflector();return Boolean(d&&d.owner===contextSites(world,config).owner(declaration?.account));};
 const orientationMode=()=>['deflect','deflector_reorient'].includes(mode);
 const currentDirection=()=>mode==='deflector_reorient'?pickedDeflector()?.orientation:null;
 const validDirection=value=>value!==currentDirection();
 const proposedDirection=()=>worldAngle===null&&mode==='deflector_reorient'?null:orientationFromDegrees(worldAngle??encodedHeading(degrees));
 const qtyActive=()=>view==='action'&&world?.version>=6&&(mode==='ball'&&selected()?.account===declaration?.account||mode==='start'&&structureContexts()&&tileOwn());
 const title=()=>pickedDeflector()?`Diverter #${deflectorId}`:tileSelection!==null?'Owned tile':selected()?`Cannon #${id}`:'New cannon';
 const focusTarget=()=>pickedDeflector()??(tileSelection!==null?{cell:tileSelection}:selected());
 let accountReturn=null;
 let overlayKey='';const drafts=new Map();const draftKey=value=>`${context}/${config?.rules_version}/${declaration?.account}/${id}/${deflectorId}/${tileSelection}/${value}`;
 const launchers={cannons:'centre-cannon',diverters:'diverter-launcher',reservoirs:'reservoir-launcher'};
 let rosterKind='cannons',reservoirTile=null,explicitReorient=false;
 const reservoirCache={};
 const emit=()=>{
  for(const [kind,launcher] of Object.entries(launchers)){
   $(launcher).setAttribute('aria-controls','roster-view');
   $(launcher).setAttribute('aria-expanded',String(view==='roster'&&kind===rosterKind&&!workspace.hidden));
  }
  $('aiming-mode').hidden=!(view==='action'&&mode==='ball');
  const key=[view,rosterKind,mode,id,deflectorId,tileSelection,cell,$('workspace').hidden,Boolean(manual)].join('/');if(key!==overlayKey){overlayKey=key;doc.dispatchEvent(new CustomEvent('b2z-overlay'));}};
 function rememberDraft(){if(view==='action')drafts.set(draftKey(mode),{cell,degrees,worldAngle,quantity,cry,explicitSite:cell!==null,explicitFacing:mode==='deflector_reorient'?explicitReorient:worldAngle!==null});}
 function chooseDeflectorOrientation(value){
  if(!orientationMode()||!deflectorSupported(config)||!['NE','SE','SW','NW'].includes(value)||!validDirection(value))return false;
  if(mode==='deflector_reorient')explicitReorient=true;
  worldAngle=deflectorDegrees(value);degrees=displayHeading(worldAngle);
  return true;
 }
 const accountLayer=$('account-layer'),workspace=$('workspace'),workspaceParent=workspace.parentElement;
 function leaveAccount(){
  if(workspace.parentElement!==accountLayer)return;
  accountLayer.close();
  workspaceParent.append(workspace);
 }
 function show(name,title){
  if(name!=='account')leaveAccount();
  if(name!=='account')accountReturn=null;
  if(name!=='action'){rememberDraft();clearHandoff();}if(!$('workspace').contains(doc.activeElement))opener=doc.activeElement;if(view!==name)doc.querySelector('.panel-scroll').scrollTop=0;view=name;$('workspace').hidden=false;
  for(const n of doc.querySelectorAll('.panel-view'))n.hidden=n.id!==name+'-view';
  text('panel-title',name==='account'&&!declaration?'Your game account':title);
  if(name==='account'&&!accountLayer.open){
   accountLayer.append(workspace);
   accountLayer.showModal();
  }
  refresh();
 }
 function persist(){if(!declaration||!$('remember-account').checked)return;if(id!==null)declaration={...declaration,cannon:id};const saved=store?.write({...declaration,cannon:id??declaration.cannon,camera:cameraState});text('storage-note',saved?'':'Using this visit only; device storage is unavailable.');}
 function identityLabel(){paneAccent(doc,declaration?.account,declaration?accountColor(declaration.account):null);$('identity-color').style.background=declaration?accountColor(declaration.account):'transparent';text('account-name',declaration?.display??declaration?.principal??declaration?.account??'');$('identity-form').hidden=Boolean(declaration);$('account-summary').hidden=!declaration;}
 let progressWorld=null,progressAccount=null,progressBehind=false;
 let rankedWorld=null,rankedRows=[],tableRows=null,tableAccount=null,standingView=null;
 const legacyGoal=$('welcome-goal').textContent,legacyStrategy=$('welcome-strategy').textContent;
 function renderStandings(current){
  const competitive=world?.version===13&&competitiveReservoirs(config);
  const account=declaration?.account;
  const open=$('standings').open;
  if(standingView&&standingView.world===world&&standingView.account===account&&standingView.open===open&&
     standingView.competitive===competitive&&standingView.current===current&&standingView.behind===progressBehind)return;
  standingView={world,account,open,competitive,current,behind:progressBehind};
  $('standings').hidden=$('competitive-reservoir').hidden=!competitive;
  $('legacy-reservoir').hidden=competitive;
  text('welcome-goal',competitive?'Hold the most Reservoir tiles.':legacyGoal);
  text('welcome-strategy',competitive?'Launch Balls to claim territory. Build Reservoirs on your land and defend them. Capturing an enemy Reservoir destroys it.':legacyStrategy);
  if(competitive&&current&&rankedWorld!==world){
   rankedRows=reservoirStandings(world,islandAt);
   rankedWorld=world;
  }
  const mine=competitive&&current&&account&&rankedRows.find(r=>r.account===account);
  $('standing-chip').hidden=!mine;
  if(mine){
   text('standing-count',String(mine.holdings));
   text('standing-rank','#'+mine.rank);
   $('identify-button').setAttribute('aria-label','Menu · '+mine.holdings+' Reservoir tiles · Rank '+mine.rank);
  }else $('identify-button').removeAttribute('aria-label');
  if(!competitive)return;
  text('standing-status',!current?'Waiting for fresh verification.':progressBehind?'Latest verified standings. Arena playback is behind.':'Latest verified standings.');
  $('standing-table').hidden=!current;
  if(!current||!$('standings').open||tableRows===rankedRows&&tableAccount===account)return;
  const ids=new Map(world.playability.players.map(p=>[p.account,p.id]));
  $('standing-rows').replaceChildren(...rankedRows.map(row=>{
   const tr=doc.createElement('tr');
   const own=row.account===account;
   if(own)tr.setAttribute('aria-current','true');
   tr.style.setProperty('--player',accountColor(row.account));
   tr.insertCell().textContent='#'+row.rank;
   const identity=tr.insertCell(),label=doc.createElement('b');
   label.textContent='Player #'+ids.get(row.account)+(own?' · You':'');
   identity.append(label,row.account.slice(0,6)+'…'+row.account.slice(-6));
   identity.title=row.account;
   identity.setAttribute('aria-label',label.textContent+' · '+row.account);
   tr.insertCell().textContent=String(row.holdings);
   return tr;
  }));
  tableRows=rankedRows;tableAccount=account;
 }
 $('standings').addEventListener('toggle',renderProgress);
 function renderProgress(){
  const current=world?.version>=6&&observationReady===true&&!['stale','delivery','verification-error','connecting'].includes(status.kind);
  renderStandings(current);
  if(view!=='account'||!declaration||!$('territory-progress').open)return;
  $('territory-facts').hidden=!current;
  text('territory-frontier',!current?'Waiting for a fresh verified territory summary.':progressBehind?'Latest verified state. Arena playback is behind.':'Latest verified state.');
  if(!current||world===progressWorld&&progressAccount===declaration.account)return;
  const row=accountProgress(world,declaration.account);
  text('territory-area',row.activeArea+' / '+row.area);text('territory-pieces',row.balls+' / '+row.cannons);
  text('territory-score',row.score+' area-time units');
  text('territory-score-exact',row.exactScore);
  progressWorld=world;progressAccount=declaration.account;
 }
 $('territory-progress').addEventListener('toggle',renderProgress);
 function clearCopyFeedback(){
  clearTimeout(copyTimer);copyVersion++;
  for(const b of copyControls)delete b.dataset.copied;
  text('copy-feedback','');
 }
 function clearHandoff(){
  clearCopyFeedback();$('transfer-review').open=false;
  manual=null;$('manual-copy').hidden=true;$('manual-value').value='';
 }
 function clearDraft(){text('roster-note','');clearHandoff();}
 function cancelEntryNavigation(){entryGeneration++;entryPending=null;doc.dispatchEvent(new Event('b2z-entry-cancel'));}
 function enter(){cancelEntryNavigation();entryPending={generation:entryGeneration,account:declaration?.account??null};pending=null;mode='inspect';cell=null;if(!declaration){api.openAccount();return;}show('account','Checking territory');resolveEntry();}
 function resolveEntry(){
  if(!entryPending||entryPending.generation!==entryGeneration||!declaration)return;
  if(!world||observationReady===false||['connecting','verification-error','render-error'].includes(status.kind)){text('entry-note','Checking your territory ...');$('entry-note').hidden=false;return;}
  if(entryPending.account!==declaration.account)return;
  entryPending=null;$('entry-note').hidden=true;
  if(mine().length){const account=declaration.account,w=world;api.cancel({entry:false});const token=entryGeneration;doc.dispatchEvent(new CustomEvent('b2z-return-territory',{detail:{world:w,account,current:()=>entryGeneration===token&&declaration?.account===account}}));}
  else action('start');
 }
 const shoutActive=()=>!['inspect','reservoir'].includes(mode)&&(shoutSupported(config)||warCrySupported(config)&&['ball','start'].includes(mode));
 function candidate(){
  if(!world||!config||!destination)return {reason:'Waiting for verified payment instructions.'};
  if(!declaration)return {reason:'Choose your sending account.'};
  if(mode==='inspect')return null;
  const c=selected(),successor=structureContexts(),rotating=mode==='deflector_reorient',movingDeflector=mode==='deflector_move';
  if((rotating||movingDeflector)&&!deflectorOwn())return {reason:'This Diverter is no longer available to your account.'};
  if(successor&&['move','deflector_move'].includes(mode)&&cell===null)return {reason:'Choose a destination.'};
  if(rotating&&proposedDirection()===null)return {reason:`Choose a facing. Current facing: ${screenDirection(currentDirection())}.`};
  if(rotating&&!validDirection(proposedDirection()))return {reason:'The proposed facing now matches the current facing. Choose a different direction.'};
  if(!rotating&&!movingDeflector&&!(successor&&['deflect','reservoir'].includes(mode)&&tileOwn())&&mode!=='start'&&c?.account!==declaration.account)return {reason:'This cannon is no longer available to your account.'};
  try{
   if(mode==='move'&&cell===c?.cell)throw Error('DIFFERENT_TILE');
   const m=mode==='move'||mode==='reservoir'||movingDeflector?null:transferMemo(worldAngle===null?encodedHeading(degrees):worldAngle);const angle=m?.text.slice(6)??null;
   if(mode==='start'&&mine().length&&cell===null)return {reason:successor?'Choose an owned tile.':buildSites().length?'Choose an empty neighbouring tile.':buildReason()};
   const requested=mode==='ball'||successor&&mode==='start'&&tileOwn()?quantity:1;
   let q;
   if(world.version>=6)q=prepareQuoteV6(world,config,declaration.account,{kind:{start:'new',ball:'fire',move:'move',deflect:'deflect',deflector_move:mode,deflector_reorient:mode,reservoir:mode}[mode],cannon:id,deflector:deflectorId,angle,quantity:requested,cell,priced_at_ns:pricedAt??world.playability?.elapsed_ns});
   else{if(mode==='start'&&mine().length)throw Error('ACCOUNT_ALREADY_HAS_CANNON');if(mode==='move'&&!c.owns(cell))throw Error('ILLEGAL_MOVE');const memo=mode==='move'?describeTextMemo('move',String(cell)):m;q={amount:mode==='start'?config.join_e8s:mode==='move'?config.move_e8s:c.next_ball_e8s,memo:memo.text,memo_bytes:new TextEncoder().encode(memo.text)};if(q.amount===null)throw Error('BALL_CAPACITY');}
   let annotation={};if(shoutActive()){
    if(composing||cryProblem)return{reason:cryProblem||'Finish Shout composition before copying.'};
    const fitted=(shoutSupported(config)?fitShout:fitCry)(q.memo,cry);cryBudget=fitted.available;if(fitted.shortened){cry=fitted.cry;text('war-cry-note','Shortened to fit memo');}q={...q,memo:fitted.memo,memo_bytes:new TextEncoder().encode(fitted.memo)};
    annotation={cry,capability:shoutSupported(config)?'btz-successful-action-shout-1':'btz-war-cry-1',capability_config:config.rules_version};
   }
   return {...annotation,account:declaration.account,payer:declaration.display??declaration.principal??declaration.account,network:source.network,backend:source.owner,action:mode,cannon:mode==='start'?null:id,...(successor?{structure:deflectorId}:{}),angle:mode==='move'||mode==='reservoir'||movingDeflector?null:angle,cell,requested:q.requested??requested,maximum_fill:q.maximum_fill??1,amount:q.amount,memo:q.memo,hex:Array.from(q.memo_bytes,b=>b.toString(16).padStart(2,'0')).join(''),owner:destination.primary,subaccount:String(source.subaccount),recipient:destination.legacy,rules:config.rules_version??world.version,snapshot:revision};
  }catch(error){const reasons={ENEMY_TERRITORY_TOO_CLOSE:'Too close to enemy territory.',DIFFERENT_TILE:'Choose a different tile.',BALL_CAPACITY:'Ball capacity reached.',ILLEGAL_MOVE:'Choose a legal highlighted destination.',DEFLECTOR_TOO_CLOSE:'Leave one clear tile between Diverters.',ILLEGAL_DEFLECTOR_SITE:'Choose a legal owned tile for the Diverter.',UNSUPPORTED_DEFLECTOR:'Diverters are unavailable under the active verified rules.',NOT_OWNER:'Choose one of your cannons.',NO_ADJACENT_SITE:'No adjacent site is currently available.',NO_ELIGIBLE_SPAWN:'No first site is currently available.',PLAYER_CANNON_CAPACITY:'Your cannon capacity is reached.',CANNON_CAPACITY:'Cannon capacity is reached.',QUANTITY_BOUNDS:'Choose between 1 and 64 balls.',CELL_BOUNDS:'Choose a destination cell.',ILLEGAL_ADJACENT_SITE:'That site is no longer eligible. Choose another.',ACCOUNTING_CAPACITY:'Player capacity reached.',HEADING_BOUNDS:'Heading must be between 0 and 359.99°.'};return {reason:(successor?(error.message==='SITE_OCCUPIED'?occupancyIssue(cell):contextReason(error.message)):undefined)??reasons[error.message]??(mode==='move'?'Choose a legal destination.':'Enter a heading from 0 to 359.99° and a valid quantity.')};}
 }
 function renderPacket(q){
  if(!q||q.reason){
   for(const field of ['amount-detail','transfer-amount','payment-owner','full-recipient','text-memo','paying-account','full-payer','payment-risk'])text(field,'');
   $('amount-detail').hidden=true;
   return;
  }
  text('transfer-amount',formatIcp(BigInt(q.amount)));text('payment-owner',shortRecipient(q.owner));text('full-recipient',q.owner);text('text-memo',q.memo);text('paying-account',shortRecipient(q.payer??q.account));text('full-payer',q.payer??q.account);
  text('payment-risk',paymentWarning(q));
  const balls=`${q.requested} ${q.requested===1?'ball':'balls'}`;
  const detail=strictPlacement()&&q.action==='start'?'1 cannon + '+balls:
    strictPlacement()&&q.action==='deflect'?'1 diverter':strictPlacement()&&q.action==='reservoir'?'1 reservoir':
    q.action==='ball'||q.action==='start'&&mine().length>0?balls:'';
  $('amount-detail').hidden=!detail;text('amount-detail',detail);
 }
 const copyControls=[...doc.querySelectorAll('[data-copy]')];
 function paymentReadiness(){
  const controls=$('transfer-controls');
  const prepared=view==='action'&&quote&&!quote.reason
   &&!(shoutActive()&&(composing||Boolean(cryProblem)));
  const waiting=Boolean(prepared&&!status.canPrepare);
  const disabled=!prepared||waiting;
  const keepTabOrder=waiting&&status.kind==='stale';
  const nativeDisabled=disabled&&!keepTabOrder;
  // A native selection can outlive focus in the manual textarea. Retire the
  // fallback when payment authority is lost, including its selected value.
  if(disabled&&controls.dataset.paymentReady==='true')clearHandoff();
  renderAboutTransfer(!disabled);
  const ready=String(!disabled);
  if(controls.dataset.paymentReady!==ready)controls.dataset.paymentReady=ready;
  if(waiting){
   const paused=['protection','refuelling','stopped','transition'].includes(status.kind);
   text('transfer-unavailable',paused?status.label:'Waiting for verification');
  }
  $('transfer-unavailable').hidden=!waiting;
  for(const button of copyControls){
   // Keep the native tab order for a visible, temporarily unavailable packet.
   // Button clicks and native Copy still go through mayHandoff().
   if(button.disabled!==nativeDisabled)button.disabled=nativeDisabled;
   if(!nativeDisabled&&(keepTabOrder||busy)){
    if(button.getAttribute('aria-disabled')!=='true')button.setAttribute('aria-disabled','true');
   }else button.removeAttribute('aria-disabled');
   if(keepTabOrder){
    if(button.getAttribute('aria-describedby')!=='transfer-unavailable')button.setAttribute('aria-describedby','transfer-unavailable');
   }else button.removeAttribute('aria-describedby');
  }
  const manualDisabled=disabled||busy||!manual;
  for(const control of [$('manual-value'),$('manual-handoff')])if(control.disabled!==manualDisabled)control.disabled=manualDisabled;
  return !disabled&&!busy;
 }
 function renderAboutTransfer(ready){
  const transfer=$('transfer-review');
  if(!aboutTopic)return;
  const current=view==='action'&&aboutIntent===api.intentContext()&&aboutTopic===$('about-action').dataset.topic;
  const valid=current&&ready&&paymentCurrent();
  if(!valid)transfer.open=false;
  transfer.hidden=!valid;
  const contextual=current&&quote&&!quote.reason;
  $('payment-risk').hidden=!contextual;
  $('clearance-risk').hidden=!(contextual&&clearanceActive(config)&&['move','start','deflect','deflector_move','reservoir'].includes(quote.action)&&Number.isSafeInteger(quote.cell));
  text('action-about-subject',current?$('panel-title').textContent:'');
  if(!valid)return;
  text('review-payer',paymentCopyValue(quote,'payer'));
  text('review-account',quote.account);
  text('review-recipient',paymentCopyValue(quote,'owner'));
  text('review-amount',paymentCopyValue(quote,'amount')+' ICP');
  text('review-memo',paymentCopyValue(quote,'text'));
  text('review-network',quote.network==='ic'?'Internet Computer (IC mainnet)':quote.network);
 }
 function setCopyBusy(value){
  busy=value;
  paymentReadiness();
 }
 const mayHandoff=()=>paymentReadiness()&&paymentCurrent();
 function refreshAction(){
  if(view==='action'){
   const first=mode==='start'&&!mine().length,revive=mode==='ball'&&selected()?.dormant;
   const topic=first?'join':revive?'revive':({ball:'fire',start:'cannon',deflect:'diverter',reservoir:'reservoir',move:'moveCannon',deflector_move:'moveDiverter',deflector_reorient:'reorient'})[mode];
   const info=$('about-action');
   if(info.dataset.topic!==topic)info.dataset.topic=topic;
   const name=actionTopics[topic].name;
   if(info.getAttribute('aria-label')!==name){info.setAttribute('aria-label',name);info.title=name;}
   text('panel-title',first?'':tileSelection!==null?'Tile '+tileSelection:title());
   text('action-prompt',mode==='reservoir'?'Build Reservoir':mode==='deflector_reorient'?`Current ${screenDirection(currentDirection())} · Proposed ${screenDirection(proposedDirection())}`:mode==='deflect'?(strictPlacement()?'Build Diverter':'Pay to Build & Divert'):['move','deflector_move'].includes(mode)?'Pay to Move':mode==='start'?(mine().length?(strictPlacement()?'Build Cannon':'Pay to Build & Fire'):'Pay to Join'):'Pay to Fire');
   const next=candidate();
   if(instructionKey(next)!==instructionKey(quote))clearHandoff();
   quote=next;
   $('war-cry').disabled=cryBudget===0||!globalThis.Intl?.Segmenter;
   $('war-cry').title=$('war-cry').disabled?(cryBudget===0?'No space remains in this memo':'Shout requires grapheme support in this browser'):'Public on-chain text';
   if(!composing&&!cryProblem&&$('war-cry').value!==cry)$('war-cry').value=cry;
   $('prepared-card').hidden=!quote||Boolean(quote.reason);
   renderPacket(quote);
   paymentReadiness();
   text('preparation-note',quote?.reason??'');
   text('placement-note',planningBehind?'Preview uses the latest verified position.':'');
  }
 }
 function renderEconomy(){
  if(!(world?.version>=9)||view!=='status')return;
  const now=pricedAt??world.playability.elapsed_ns;
  const daily=economyAt(world.economy,now);
  text('daily-current','Current multiplier ×'+daily.current);
  const bases=daily.next?[config.join_e8s,config.deflector_price_e8s,config.ball_base_e8s]
    .map(n=>formatIcp(n*BigInt(daily.next.multiplier))):null;
  text('daily-next',daily.next?'Next multiplier ×'+daily.next.multiplier+' · Cannon '+bases[0]+' · Diverter '+bases[1]+' · Ball '+bases[2]:'Next multiplier has not been published.');
  const midnight=daily.next?.effective_ns??(now/DAY_NS+1n)*DAY_NS;
  const seconds=Math.max(0,Math.ceil(Number(midnight/1000000n)/1000-Date.now()/1000));
  const countdown=[Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
  text('daily-countdown',daily.next?'Next pricing transition in '+countdown+' · 00:00 UTC':'Next UTC midnight in '+countdown);
  $('daily-grace').hidden=daily.previous===null;
  if(daily.previous!==null)text('daily-grace',"Yesterday’s tariff remains eligible for payments recorded before 01:00 UTC.");
 }
 function refresh(){
  renderEconomy();renderProgress();
  const heading=$('panel-title'),slot=view==='action'?$('task-heading'):doc.querySelector('.panel-header');
  if(heading.parentElement!==slot){
   if(view==='action')slot.append(heading);else slot.prepend(heading);
  }
  const label=view==='action'?'action-prompt panel-title':'panel-title';
  if($('workspace').getAttribute('aria-labelledby')!==label)$('workspace').setAttribute('aria-labelledby',label);
  paymentReadiness();
  const c=selected(),own=Boolean(c&&declaration&&c.account===declaration.account),successor=structureContexts();
  const tile=successor&&tileOwn(),reservoir=tile&&reservoirSupported(config),d=pickedDeflector(),ownDeflector=successor&&deflectorOwn();
  const contextual=['inspect','action'].includes(view)&&(c||d||tile);
  $('entry-note').hidden=!entryPending||!declaration;
  $('join-action').hidden=Boolean(world&&declaration&&mine().length);$('centre-cannon').hidden=rules20Layout()?!world:!mine().length;const home=$('centre-cannon'),homeName=mine().length===1?'My cannon':'My cannons';
  if(home.title!==homeName){home.title=homeName;home.setAttribute('aria-label',homeName);home.dataset.hint=homeName;}
  const mayBuild=successor?tile:own&&world?.version>=6;
  const buildIssue=successor&&tile?tileBuildIssue('new'):mayBuild&&!buildSites().length?buildReason():'';
  const deflectorIssue=successor&&tile?tileBuildIssue('deflect'):'';
  // Keep tile restrictions reachable by keyboard. Older non-tile actions
  // retain native disabled behaviour. contextAction rechecks the live site.
  function restrict(button,unavailable){
   button.disabled=!tile&&unavailable;
   if(tile&&unavailable)button.setAttribute('aria-disabled','true');else button.removeAttribute('aria-disabled');
  }
  $('build-action').hidden=!mayBuild;restrict($('build-action'),Boolean(buildIssue));
  $('build-action').setAttribute('aria-label',successor?'Build Cannon':'Build');
  $('build-action').title=buildIssue||(successor?'Build Cannon':'Build');
  $('build-action').setAttribute('aria-description',buildIssue||'Build another cannon');
  const oldDeflector=own&&!successor&&deflectorSupported(config);
  const deflect=oldDeflector?deflectorDestination():null;
  $('deflect-action').hidden=!(oldDeflector||tile);
  restrict($('deflect-action'),successor?Boolean(deflectorIssue):!oldDeflector||!deflectReady||deflect===null);
  $('deflect-action').title=successor?deflectorIssue||'Build Diverter':!deflectReady?'Checking legal Diverter destinations':deflect===null?'No legal Diverter destination':'Build Diverter';
  $('deflect-action').setAttribute('aria-description',$('deflect-action').title);
  $('fire-action').hidden=!own;
  $('fire-action').setAttribute('aria-label',c?.dormant?'Revive':successor?'Fire / Aim':'Fire');$('fire-action').title=$('fire-action').getAttribute('aria-label');$('fire-action').dataset.revive=String(Boolean(c?.dormant));
  $('fire-action').disabled=Boolean(own&&c.next_ball_e8s===null);$('fire-action').setAttribute('aria-describedby','inspect-note');
  const move=own||ownDeflector?moveDestination():null;
  $('move-action').hidden=!(own||ownDeflector);$('move-action').disabled=!(own||ownDeflector)||!moveReady||move===null;
  $('move-action').setAttribute('aria-describedby','inspect-note');
  $('move-action').title=c?.dormant?'Revive the island before moving.':!moveReady?'Checking legal destinations':move===null?(spacingSupported(config)?'No owned destination clears other structures and enemy territory.':successor?'No legal tile near another friendly structure.':'No legal move destination'):'Move';
  $('move-action').setAttribute('aria-description',$('move-action').title);
  $('reorient-action').hidden=!ownDeflector;$('move-action').setAttribute('aria-label',ownDeflector?'Move Diverter':'Move');
  const focusSubject=successor&&d?'Diverter':successor&&tile?'tile':'cannon';
  $('focus-cannon').setAttribute('aria-label','Focus '+focusSubject);
  text('locate-context','Locate '+focusSubject);
  $('focus-cannon').title=$('focus-cannon').getAttribute('aria-label');
  text('cannon-life',c?`${own?'Your cannon':declaration?'Opponent cannon':'Player cannon'} #${c.id} · ${c.dormant?'Dormant':`Connected Balls ${c.balls} · ${c.owned_count} tiles`}`:d?`Diverter #${d.id} · ${screenDirection(d.orientation)}`:'Owned territory');
  const reservoirIssue=reservoir?tileBuildIssue('reservoir'):'';
  const hint=tile?[...new Set([buildIssue,deflectorIssue,reservoirIssue].filter(Boolean))].join(' '):(own||ownDeflector)&&(!moveReady||move===null)?$('move-action').title:own&&c.next_ball_e8s===null?'Ball capacity reached.':own&&c?.dormant?'Revive before moving or its on-chain expiry.':'';
  // A selected Move has its own current legality feedback. The background
  // search for the next Move must not insert a row above its pressed controls.
  const selectedMove=view==='action'&&['move','deflector_move'].includes(mode)&&cell!==null;
  text('inspect-note',hint);$('inspect-note').hidden=!contextual||!hint||view==='action'&&tile||selectedMove;
  $('workspace').dataset.surface=contextual?'context':'global';$('workspace').dataset.expanded=view==='action'?'true':'false';
  $('workspace').style.setProperty('--tool-count',successor&&contextual&&(own||tile||ownDeflector)?(reservoir?5:4):own?(world?.version>=6?(deflectorSupported(config)?6:5):4):2);
  $('context-actions').hidden=!contextual||!(own||tile||ownDeflector);
  for(const [name,value]of [['fire-action','ball'],['move-action',ownDeflector?'deflector_move':'move'],['build-action','start'],['deflect-action','deflect'],['reservoir-action','reservoir'],['reorient-action','deflector_reorient']]){
   const active=view==='action'&&mode===value;$(name).setAttribute('aria-pressed',String(active));$(name).setAttribute('aria-expanded',String(active));
  }
  const reservoirButton=$('reservoir-action');
  reservoirButton.hidden=!reservoir;
  restrict(reservoirButton,Boolean(strictPlacement()&&reservoirIssue));
  reservoirButton.title=strictPlacement()&&reservoirIssue?reservoirIssue:'Build Reservoir';
  reservoirButton.setAttribute('aria-description',reservoirIssue||'Build a reservoir on this tile');
  $('deflector-directions').hidden=!(view==='action'&&orientationMode()&&deflectorSupported(config));
  setDirections();
  const cryActive=view==='action'&&shoutActive();$('war-cry-editor').hidden=!cryActive;const cryInput=$('war-cry');if(!composing&&!cryProblem&&cryInput.value!==cry)cryInput.value=cry;
  text('quantity-count',String(quantity));text('quantity-description',`${quantity>1?'Up to':'Request'} ${quantity} ball${quantity===1?'':'s'}; capacity may limit fulfilment.`);$('quantity-minus').disabled=quantity<=1;$('quantity-plus').disabled=quantity>=MAX_QUANTITY;$('quantity-controls').dataset.active=String(qtyActive());$('join-direction').hidden=mode!=='start'||Boolean(mine().length);for(const b of doc.querySelectorAll('[data-heading]'))b.setAttribute('aria-pressed',String(Number(degrees)===Number(b.dataset.heading)));
  refreshAction();
  emit();
 }
 function navigateCannon(n){
  if(!mine().some(c=>c.id===n)){api.openRoster({shortcut:false});text('roster-note','This Cannon is no longer available.');return;}
  api.selectCannon(n);doc.dispatchEvent(new Event('b2z-locate'));
 }
 function reservoirDescription(row){
  return row.owned===row.tiles.length? `${row.owned} owned tile${row.owned===1?'':'s'}`:
   `You own ${row.owned} of ${row.tiles.length} tiles`;
 }
 function reservoirRows(){
  if(!declaration||!world||!reservoirSupported(config))return [];
  const sites=contextSites(world,config);
  return ownedReservoirs(world,tile=>sites.owns(declaration.account,tile),reservoirCache);
 }
 function navigateReservoir(near){
  const row=reservoirRows().find(group=>group.tiles.includes(near));
  if(!row){api.openRoster({kind:'reservoirs'});return;}
  cancelEntryNavigation();intentVersion++;rememberDraft();id=tileSelection=deflectorId=null;mode='inspect';cell=null;
  reservoirTile=near;
  show('reservoir-inspect',`Reservoir near tile ${row.near}`);updateRoster();
  doc.dispatchEvent(new CustomEvent('b2z-reservoir-focus',{detail:{tiles:row.tiles,width:world.width,height:world.height}}));
 }
 function updateRoster(){
  if(view==='reservoir-inspect'){
   const row=reservoirRows().find(group=>group.tiles.includes(reservoirTile));
   text('reservoir-inspection',row?reservoirDescription(row):'Your account no longer owns tiles in this Reservoir.');
   return;
  }
  if(!['account','roster'].includes(view))return;
  const owner=declaration&&world&&structureContexts()?contextSites(world,config).owner(declaration.account):undefined;
  const divers=owner===undefined?[]:(world.deflectors??[]).filter(d=>d.owner===owner);
  const groups=reservoirRows();
  const data={
   cannons:mine().map(c=>[`Cannon #${c.id}`,c.dormant?'Dormant':`Connected Balls ${c.balls}`,c.id]),
   diverters:divers.map(d=>[`Diverter #${d.id}`,`Facing ${screenDirection(d.orientation)}`,d.id]),
   reservoirs:groups.map(r=>[`Reservoir near tile ${r.near}`,reservoirDescription(r),r.near])
  };
  const key=JSON.stringify([declaration?.account,data]);if(key===rosterKey)return;rosterKey=key;
  const go={cannons:navigateCannon,diverters:n=>{if(api.selectDeflector(n))doc.dispatchEvent(new Event('b2z-locate'));},reservoirs:navigateReservoir};
  for(const [kind,rows] of Object.entries(data)){
   for(const prefix of ['own-','account-']){
    const list=$(prefix+kind),focused=list.contains(doc.activeElement)?doc.activeElement.dataset.entry:null;
    const nodes=rows.map(([name,state,id])=>{
     const button=doc.createElement('button'),label=doc.createElement('strong'),detail=doc.createElement('span');
     button.className='cannon-row';button.dataset.entry=id;button.setAttribute('aria-label',name+' · '+state);
     label.textContent=kind==='cannons'?'#'+id:name;detail.textContent=state;
     button.append($(launchers[kind]).querySelector('svg').cloneNode(true),label,detail);
     button.onclick=()=>go[kind](id);return button;
    });
    if(!nodes.length){const note=doc.createElement('p');note.className='hint';note.textContent=declaration?`No owned ${kind} found.`:'Declare a sending account to find your structures.';nodes.push(note);}
    list.replaceChildren(...nodes);
    if(focused!==null)(nodes.find(node=>node.dataset.entry===focused)??list.closest('.panel')?.querySelector('#close-panel'))?.focus({preventScroll:true});
   }
  }
 }
 function activity(){
  if(!history)return;const key=JSON.stringify([declaration?.account,history.records(),history.cachedReceipts(),receipts],(_,v)=>typeof v==='bigint'?String(v):v);if(key===activityKey)return;activityKey=key;const saved=[];
  for(const r of history.records().filter(r=>r.account===declaration?.account)){
   const entry=doc.createElement('article'),label=doc.createElement('p');label.textContent=`${r.memo} · ${formatIcp(BigInt(r.amount))}${r.state==='unknown'?' · outcome unknown':''}`;entry.append(label);
   if(r.backend===source.owner&&r.network===source.network&&r.owner&&r.recipient&&r.hex){
    const details=doc.createElement('details'),summary=doc.createElement('summary');
    summary.textContent='View saved instructions';
    details.append(summary);
    for(const [name,value] of [['From',r.payer??r.account],['To',r.owner],['Amount',formatIcp(BigInt(r.amount))],['Memo',r.memo]]){
     const row=doc.createElement('p');row.className='address';row.textContent=name+' '+value;details.append(row);
    }
    entry.append(details);
   }
   if([19,20,21].includes(config?.rules_version)&&construction.hasPlan(r)){
    const dismiss=doc.createElement('button');dismiss.type='button';dismiss.textContent='Hide construction preview';
    dismiss.onclick=()=>{construction.dismiss('manual/'+r.id);dismiss.remove();};
    entry.append(dismiss);
   }
   saved.push(entry);
  }
  if(!saved.length){const p=doc.createElement('p');p.textContent='No saved instructions.';saved.push(p);}$('saved-list').replaceChildren(...saved);
  const outcomes=new Map(history.cachedReceipts().map(r=>[String(r.position),{...r,cached:true}]));for(const r of receipts)outcomes.set(String(r.position),r);
  const entries=[...outcomes.values()].filter(r=>r.account===declaration?.account).slice(-64).reverse().map(r=>{const e=doc.createElement('article');e.textContent=`${receiptSummary(r)}${r.cached?' · cached history':' · verified'}`;const d=doc.createElement('details'),s=doc.createElement('summary'),p=doc.createElement('p');s.textContent='Record';p.textContent=`Ledger ${r.position} · ${formatIcp(BigInt(r.amount))}${r.cached?' · not newly verified':''}`;d.append(s,p);e.append(d);return e;});
  if(!entries.length){const p=doc.createElement('p');p.textContent='No retained outcomes for this account. Missing history does not prove failure.';entries.push(p);}$('receipt-list').replaceChildren(...entries);
 }
 function setDirections(){
  const buttons=[...doc.querySelectorAll('[data-deflector-orientation]')],successor=structureContexts();
  const orders=successor?Object.entries(SCREEN_ORIENTATIONS):[['NE','NE'],['SE','SE'],['SW','SW'],['NW','NW']];
  const names={N:'Canonical North',E:'Canonical East',S:'Canonical South',W:'Canonical West',NE:'Northeast',SE:'Southeast',SW:'Southwest',NW:'Northwest'};
  const current=orientationMode()?proposedDirection():null;
  buttons.forEach((button,i)=>{
   const [label,value]=orders[i];
   if(button.dataset.deflectorOrientation!==value||button.textContent!==label){
    button.dataset.deflectorOrientation=value;button.textContent=label;
    button.setAttribute('aria-label',`${names[label]} (${label})`);button.title=names[label];
   }
   button.disabled=!validDirection(value);
   button.setAttribute('aria-pressed',String(value===current));
  });
 }
 const buildKind=value=>value==='start'?'new':value;
 function occupancyIssue(target){return siteOccupant(contextSites(world,config),target)??contextReason('SITE_OCCUPIED');}
 function constructionMode(target,preferred){
  const options=['start','reservoir','deflect'];
  if(options.includes(preferred)){options.splice(options.indexOf(preferred),1);options.unshift(preferred);}
  return options.find(value=>(value!=='reservoir'||reservoirSupported(config))&&!tileBuildIssue(buildKind(value),target));
 }
 let tileQuotesWorld,tileQuotesConfig,tileQuotesAccount;const tileQuotes=new Map();
 function tileBuildIssue(kind,target=tileSelection){
  if(!world||!config||!declaration)return 'Waiting for verified placement.';
  if(tileQuotesWorld!==world||tileQuotesConfig!==config||tileQuotesAccount!==declaration.account){
   tileQuotes.clear();tileQuotesWorld=world;tileQuotesConfig=config;tileQuotesAccount=declaration.account;
  }
  const key=kind+'/'+target;
  if(tileQuotes.has(key))return tileQuotes.get(key);
  let issue='';
  try{quoteV6(world,config,declaration.account,{kind,angle:'225',quantity:1,cell:target});}
  catch(error){issue=(error.message==='SITE_OCCUPIED'?occupancyIssue(target):contextReason(error.message))??'That tile is unavailable for construction.';}
  if(tileQuotes.size===2048)tileQuotes.delete(tileQuotes.keys().next().value);
  tileQuotes.set(key,issue);return issue;

 }
 function buildReason(){try{quoteV6(world,config,declaration.account,{kind:'new',angle:'0',quantity:1,cell:null});return 'Choose an empty neighbouring tile.';}catch(e){return ({PLAYER_CANNON_CAPACITY:'Your cannon capacity is reached.',CANNON_CAPACITY:'Cannon capacity is reached.',BALL_CAPACITY:'Ball capacity reached.'})[e.message]??(mine().every(c=>c.dormant)?'Revive an island before building.':'No empty eligible neighbour is available.');}}
 function buildSites(){if(!(world?.version>=6)||!declaration)return[];if(sitesWorld===world&&sitesConfig===config&&sitesAccount===declaration.account&&sitesRevision===revision)return eligibleSites;sitesWorld=world;sitesConfig=config;sitesAccount=declaration.account;sitesRevision=revision;eligibleSites=legalAdjacentSites(world,declaration.account,config).filter(site=>{try{quoteV6(world,config,declaration.account,{kind:'new',angle:'0',quantity:1,cell:site});return true;}catch{return false;}});return eligibleSites;}
 function moveDestination(){
  const cannon=selected(),deflector=pickedDeflector(),c=deflector??cannon,successor=structureContexts();
  const key=[context,revision,declaration?.account,id,deflectorId].join('/');
  if(key===moveKey&&moveWorld===world&&moveConfig===config)return defaultMove;
  const sites=successor&&world?contextSites(world,config):null,moving={kind:deflector?'deflector':'cannon',id:c?.id};
  const facts=world?moveLegalityIdentity(world,config,declaration?.account,id,Boolean(c?.dormant)):null;
  const fingerprint=sites?[facts,deflectorId,sites.occupiedKey,sites.activeKey,world.deflectors.map(d=>[d.id,d.cell,d.owner].join(':')).join(',')].join('/'):facts;
  if(fingerprint!==null&&fingerprint===moveFingerprint&&moveWorld?.reservoirs===world?.reservoirs&&moveWorld?.reservoir_ranges===world?.reservoir_ranges){moveWorld=world;moveConfig=config;moveKey=key;return defaultMove;}
  moveFingerprint=fingerprint;
  moveSearch?.cancel();moveSearch=null;moveLegality=null;moveWorld=world;moveConfig=config;moveKey=key;moveReady=false;defaultMove=null;
  if(!c||c.dormant||!declaration||!world){moveReady=true;return null;}
  if(sites){
   const account=declaration.account,w=world,cfg=config;
   const legal=n=>deflector?!sites.reason(account,n,{moving,deflector:true}):legalMoveDestination(w,account,c.id,n,cfg);
   moveLegality={test:n=>Number.isSafeInteger(n)&&n>=0&&n<w.width*w.height&&legal(n)};
   const job=moveSearch=spacingSupported(cfg)
    ?nearestDestination({width:w.width,height:w.height,source:c.cell,legal:moveLegality.test})
    :firstContextDestination(sites.candidates(account,moving,c.cell),moveLegality.test);
   job.promise.then(cell=>{if(moveSearch!==job||moveFingerprint!==fingerprint)return;defaultMove=cell;moveReady=true;refresh();});
   return null;
  }
  const w=world,cfg=config,account=declaration.account,cannonId=c.id;
  moveLegality=destinationLegality(w.width,w.height,cell=>w.version>=6?legalMoveDestination(w,account,cannonId,cell,cfg):cell!==c.cell&&c.owns(cell));
  const job=moveSearch=nearestDestination({width:w.width,height:w.height,source:c.cell,legal:moveLegality.test});
  job.promise.then(cell=>{if(moveSearch!==job||moveFingerprint!==fingerprint)return;defaultMove=cell;moveReady=true;refresh();});return null;
 }
 function deflectorDestination(){
  const c=selected(),key=[context,revision,declaration?.account,id].join('/');if(deflectWorld===world&&deflectConfig===config&&deflectKey===key)return defaultDeflect;
  deflectSearch?.cancel();deflectSearch=null;deflectLegality=null;deflectWorld=world;deflectConfig=config;deflectKey=key;deflectReady=false;defaultDeflect=null;
  if(!world||!c||!declaration||!deflectorSupported(config)){deflectReady=true;return null;}
  const sites=deflectorSites(world,config,declaration.account);if(!sites.available){deflectReady=true;return null;}
  deflectLegality=destinationLegality(world.width,world.height,sites.test);const job=deflectSearch=nearestDestination({width:world.width,height:world.height,source:c.cell,legal:deflectLegality.test});
  job.promise.then(cell=>{if(deflectSearch!==job)return;defaultDeflect=cell;deflectReady=true;refresh();});return null;
 }
 function defaultBuild(){const c=selected(),sites=buildSites();if(!c)return sites[0]??null;const near=cell=>cellDistance(c.cell,cell,world.width,world.height)===1&&(c.cell%world.width===cell%world.width||Math.floor(c.cell/world.width)===Math.floor(cell/world.width));return [...sites].sort((a,b)=>Number(near(b))-Number(near(a))||cellDistance(c.cell,a,world.width,world.height)-cellDistance(c.cell,b,world.width,world.height)||a-b)[0]??null;}
 function action(value){
  if(structureContexts()&&(pickedDeflector()||tileOwn()||selected()?.account===declaration?.account&&['ball','move'].includes(value))){
   if(strictPlacement()&&tileOwn()&&['start','deflect','reservoir'].includes(value)&&!tileBuildIssue(buildKind(value)))preferredBuild={account:declaration.account,value};
   return contextAction(value);
  }
  if(structureContexts()&&(value==='deflect'||value==='start'&&mine().length))return;
  if(value==='deflect'&&!deflectorSupported(config))return;
  cancelEntryNavigation();intentVersion++;
  if(!declaration){pending=value;api.openAccount();return;}
  if(value!=='start'&&selected()?.account!==declaration.account){if(mine().length===1)id=mine()[0].id;else{api.openRoster();return;}}
  if(value==='deflect'&&(deflectorDestination()===null||!deflectReady)){refresh();return;}
  if(value==='move'&&(moveDestination()===null||!moveReady)||value==='start'&&mine().length&&!buildSites().length){refresh();return;}
  if(view==='action'&&mode===value){rememberDraft();show('inspect',`Cannon #${id}`);refresh();return;}
  rememberDraft();const previousMode=mode;clearDraft();mode=value;siteKey='';
  const saved=drafts.get(draftKey(value));
  if(saved){({cell,degrees,worldAngle}=saved);quantity=Number(saved.quantity);cry=saved.cry??'';cryProblem='';}
  else{cry='';cryProblem='';cell=null;if(value!=='move'&&previousMode!==value){worldAngle=storedHeadingForMemo(value==='start'&&!mine().length?40960:selected()?.heading??40960);degrees=displayHeading(worldAngle);}if(value==='start'){quantity=1;}}

  if(value==='move'&&(cell===null||!legalMoveDestination(world,declaration.account,id,cell,config)))cell=defaultMove;
  if(value==='start'&&mine().length&&(cell===null||!buildSites().includes(cell)))cell=defaultBuild();
  if(value==='deflect'){worldAngle=snappedDeflectorDegrees(worldAngle??encodedHeading(degrees));degrees=displayHeading(worldAngle);if(cell===null||!deflectorSites(world,config,declaration.account).test(cell))cell=defaultDeflect;}
  show('action',id===null?'New cannon':`Cannon #${id}`);refresh();
 }
 function contextAction(value,{selectedSite=false}={}){
  const d=pickedDeflector(),tile=tileOwn(),c=selected(),moving=['move','deflector_move'].includes(value);
  if(d&&(!deflectorOwn()||!['deflector_move','deflector_reorient'].includes(value)))return;
  if(value==='reservoir'&&!reservoirSupported(config))return;
  if(tile&&(!['start','deflect','reservoir'].includes(value)||(!selectedSite&&(value!=='reservoir'||strictPlacement())&&tileBuildIssue(buildKind(value)))))return;
  if(!tile&&!d&&(!c||c.account!==declaration?.account||!['ball','move'].includes(value)))return;
  if(moving&&(moveDestination()===null||!moveReady)){refresh();return;}
  if(tile&&view==='action'&&mode===value)return;
  cancelEntryNavigation();intentVersion++;
  if(view==='action'&&mode===value&&value!=='ball'){if(value!=='deflector_reorient')show('inspect',title());return;}
  rememberDraft();clearDraft();mode=value;siteKey='';
  const saved=drafts.get(draftKey(value));
  quantity=saved?.quantity??1;cry=saved?.cry??'';cryProblem='';composing=false;
  cell=tile?tileSelection:value==='deflector_reorient'?d.cell:null;
  // The search proposes on entry only. Later publications revalidate this cell.
  if(moving)cell=saved?.explicitSite&&moveLegality.test(saved.cell)?saved.cell:defaultMove;
  const rotating=value==='deflector_reorient';
  explicitReorient=rotating&&Boolean(saved?.explicitFacing&&orientationFromDegrees(saved.worldAngle)!==d.orientation);
  worldAngle=rotating?reorientEntryDegrees(d.orientation,saved?.explicitFacing?saved.worldAngle:null):saved?saved.worldAngle:d?deflectorDegrees(d.orientation):value==='deflect'?deflectorDegrees('NW'):storedHeadingForMemo(c?.heading??40960);
  degrees=worldAngle===null?(rotating?displayHeading(deflectorDegrees(d.orientation)):saved?.degrees??'0'):displayHeading(worldAngle);
  show('action',title());
 }
 $('identity-form').addEventListener('submit',event=>{event.preventDefault();try{const returning=Boolean(entryPending),next=parseSendingAccount($('sending-account').value,$('identity-subaccount').value);if(next.account!==declaration?.account){cancelEntryNavigation();intentVersion++;clearHandoff();id=null;tileSelection=deflectorId=null;mode='inspect';}if(next.account!==declaration?.account){cry='';cryProblem='';composing=false;}declaration=next;persist();if(!$('remember-account').checked)store?.forget();identityLabel();updateRoster();activity();text('identity-note','');if(returning){entryPending={generation:entryGeneration,account:next.account};show('account','Checking territory');resolveEntry();}else if(pending){const p=pending;pending=null;action(p);}else{show('account','Account');refresh();}}catch(error){text('identity-note',error.message);}});
 $('change-account').onclick=$('payer-change').onclick=()=>{show('account','Sending account');$('identity-form').hidden=false;$('account-summary').hidden=true;$('sending-account').value=declaration?.display??declaration?.principal??declaration?.account??'';$('identity-subaccount').value='';$('sending-account').focus();};
 $('identity-forget').onclick=()=>{
  cancelEntryNavigation();store?.forget();declaration=null;id=null;tileSelection=deflectorId=null;clearHandoff();pending=null;mode='inspect';
  // Restore declaration-entry defaults, including the form's Remember preference.
  const form=$('identity-form');form.reset();form.querySelector('details').open=false;
  text('identity-note','');text('storage-note','');text('entry-note','');$('entry-note').hidden=true;
  identityLabel();activity();refresh();$('sending-account').focus();
 };
 $('cycles-display').onclick=()=>api.openStatus();
 $('join-action').onclick=enter;$('fire-action').onclick=()=>action('ball');$('move-action').onclick=()=>action(pickedDeflector()?'deflector_move':'move');$('reorient-action').onclick=()=>action('deflector_reorient');$('build-action').onclick=()=>action('start');$('deflect-action').onclick=()=>action('deflect');$('reservoir-action').onclick=()=>action('reservoir');
 for(const b of doc.querySelectorAll('[data-deflector-orientation]'))b.onclick=()=>api.setDeflectorOrientation(b.dataset.deflectorOrientation);
 for(const b of doc.querySelectorAll('[data-heading]'))b.onclick=()=>api.setHeading(Number(b.dataset.heading));
 $('join-direction').addEventListener('keydown',e=>{const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];if(n){api.adjustAngle(n*(e.altKey?.01:e.shiftKey?5:1));e.preventDefault();e.stopPropagation();}});
 function editCry(){
  if(composing)return;const value=$('war-cry').value;
  try{if(value.length>4096)throw Error('Shout is too long');if(value)fitCry('FIRE 1 0 1',value);cry=value;cryProblem='';clearDraft();refresh();}
  catch(e){cryProblem=String(e.message).replaceAll('War Cry','Shout');text('war-cry-note',cryProblem);paymentReadiness();}
 }
 // Validate raw paste before the single-line input can silently replace newlines.
 $('war-cry').addEventListener('paste',e=>{const raw=e.clipboardData?.getData('text/plain');if(!raw)return;try{if(raw.length>4096)throw Error('Shout is too long');validateCry(raw);}catch(error){e.preventDefault();cryProblem=error.message.replaceAll('War Cry','Shout');text('war-cry-note',cryProblem);paymentReadiness();}});
 $('war-cry').addEventListener('input',editCry);
 $('war-cry').addEventListener('compositionstart',()=>{composing=true;paymentReadiness();});
 $('war-cry').addEventListener('compositionend',()=>{composing=false;editCry();});
 $('war-cry').addEventListener('keydown',e=>{e.stopPropagation();if(e.isComposing)return;if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();$('war-cry').blur();}});
 for(const [name,step]of [['quantity-minus',-1],['quantity-plus',1]])$(name).onclick=()=>api.setQuantity(quantity+step);
 $('quantity-controls').addEventListener('keydown',e=>{if(e.key==='Escape'||e.key==='Tab')return;e.stopPropagation();const step={ArrowUp:1,ArrowRight:1,'+':1,ArrowDown:-1,ArrowLeft:-1,'-':-1}[e.key];if(step){e.preventDefault();api.setQuantity(quantity+step);}});


 function saveInstructions(q,h){
  if(instructionKey(h.records()[0])!==instructionKey(q))h.freeze(q);
  if(h===history)construction.manual(h.records());
  activity();
 }
 function savedNote(h){return h.persisted()?'Instructions saved; no payment sent.':'Instructions kept for this visit only; device storage is unavailable. No payment sent.';}
 for(const b of copyControls)b.addEventListener('click',async()=>{
  refresh();if(!mayHandoff())return;
  const q=quote,h=history,value=paymentCopyValue(q,b.dataset.copy),version=copyVersion;
  const current=()=>view==='action'&&copyVersion===version;
  let fallback=null;
  setCopyBusy(true);
  try{
   await navigator.clipboard.writeText(value);
   saveInstructions(q,h);
   if(current()){
    if(!status.canPrepare||!paymentCurrent())return;
    clearTimeout(copyTimer);
    for(const button of copyControls)delete button.dataset.copied;
    const field={amount:'Amount',owner:'Recipient',text:'Memo'}[b.dataset.copy];
    b.dataset.confirmation=field+' copied · no payment sent';
    b.dataset.copied='true';
    text('copy-feedback',field+' copied. '+savedNote(h));
    copyTimer=setTimeout(()=>{if(current())delete b.dataset.copied;},2200);
   }
  }catch{
   if(!current()||!paymentCurrent())return;
   manual=fallback={q,h,value};$('manual-copy').hidden=false;$('manual-value').value=value;
   text('copy-feedback','Clipboard unavailable. Copy the exact value below.');
  }finally{
   setCopyBusy(false);refresh();
   if(fallback&&manual===fallback&&doc.activeElement===b&&mayHandoff()){$('manual-value').focus();$('manual-value').select();}
  }
 });
 // Full values in About use native selection. A partial selection does not
 // create a saved instruction, and a stale or replaced packet cannot escape.
 doc.addEventListener('copy',event=>{
  if(!aboutTopic)return;
  const transfer=$('transfer-review'),selection=doc.getSelection();
  if(!selection?.rangeCount||selection.isCollapsed||!selection.getRangeAt(0).intersectsNode(transfer.querySelector('dl')))return;
  if(!mayHandoff()||transfer.hidden||!transfer.open)event.preventDefault();
 },true);
 // UX-08: native Copy bypasses clipboard.writeText (including the fallback).
 // Freeze conservatively on the event, without claiming that the OS write worked.
 // Keep the selected DOM intact so the browser's default copy can still complete.
 doc.addEventListener('copy',event=>{
  const active=doc.activeElement,selection=doc.getSelection(),range=selection?.rangeCount?selection.getRangeAt(0):null;
  const keys=[['owner','payment-owner'],['amount','transfer-amount'],['text','text-memo'],['payer','paying-account']],hits=keys.filter(([,name])=>range&&!selection.isCollapsed&&range.intersectsNode($(name))).map(([key])=>key);
  const fallback=manual&&active===$('manual-value'),full=active===$('full-recipient')||range&&!selection.isCollapsed&&range.intersectsNode($('full-recipient')),payer=active===$('full-payer')||range&&!selection.isCollapsed&&range.intersectsNode($('full-payer'));
  if(!fallback&&!full&&!payer&&!hits.length)return;
  const q=fallback?manual.q:quote,h=fallback?manual.h:history;
  if(!mayHandoff()||!q||q.reason||!h){event.preventDefault();event.clipboardData?.setData('text/plain','');text('copy-feedback','Payment instructions temporarily unavailable.');return;}
  const value=fallback?manual.value:full?paymentCopyValue(q,'owner'):payer?paymentCopyValue(q,'payer'):hits.length===1?paymentCopyValue(q,hits[0]):`To ${q.owner}\n${formatIcp(BigInt(q.amount))}\nMemo ${q.memo}\nFrom ${q.payer??q.account}`;
  if(!event.clipboardData)return;event.preventDefault();event.clipboardData.setData('text/plain',value);saveInstructions(q,h);text('copy-feedback',savedNote(h));refresh();
 });
 $('manual-handoff').onclick=()=>{if(!manual||instructionKey(manual.q)!==instructionKey(quote)||!mayHandoff())return;const h=manual.h;saveInstructions(manual.q,h);clearHandoff();text('copy-feedback',savedNote(h));refresh();};
 $('close-panel').onclick=()=>api.cancel();
 accountLayer.addEventListener('cancel',e=>{e.preventDefault();api.cancel();});
 accountLayer.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.key==='Escape'){e.preventDefault();api.cancel();}
 });
 let neighbourWorld=null,neighbourSite=null,neighbourCells=[];
 function neighbouringMachines(site){
  if(world===neighbourWorld&&site===neighbourSite)return neighbourCells;
  neighbourWorld=world;neighbourSite=site;
  const distance=(a,b,size)=>{const d=Math.abs(a-b);return Math.min(d,size-d);};
  const x=site%world.width,y=Math.floor(site/world.width);
  neighbourCells=[...world.cannons,...(world.deflectors??[])].filter(v=>v.cell!==site)
   .map(v=>({cell:v.cell,d:Math.max(distance(x,v.cell%world.width,world.width),
    distance(y,Math.floor(v.cell/world.width),world.height))}))
   .sort((a,b)=>a.d-b.d||a.cell-b.cell).slice(0,4).map(v=>v.cell);
  return neighbourCells;
 }
 const api={
  neighbouringMachines,
  constructionPayments:sites=>construction.signed(sites),
  manufacturing:view=>[19,20,21].includes(config?.rules_version)?construction.sites(view,declaration?.account,source.owner):[],
  render(w,c,s,root=''){
   const nextContext=`${s.network}:${s.owner}`;
   if(context!==nextContext){const firstContext=context===null;context=nextContext;if(!firstContext){cancelEntryNavigation();leaveAccount();view=null;$('workspace').hidden=true;}store=identityStore(s.network,s.owner,storage);declaration=(firstContext&&declaration)||store.read();history=createHandoffs(storage,`B2Z-activity-v1:${context}`);construction.manual(history.records());construction.signed([]);clearHandoff();id=null;tileSelection=deflectorId=null;mode='inspect';try{const raw=storage?.getItem(`B2Z-view-v1:${context}`);preferences=raw&&raw.length<4096?JSON.parse(raw):{};}catch{preferences={};}cameraState=declaration?.camera?.projection==='isometric-1'?declaration.camera:null;// Remembered navigation preference is not an explicit session selection.
 id=null;identityLabel();}
   const spacingChanged=world&&spacingSupported(config)!==spacingSupported(c);
   const reservoirChanged=world&&(reservoirSupported(config)!==reservoirSupported(c)||competitiveReservoirs(config)!==competitiveReservoirs(c));
   const economyChanged=world&&economySupported(config)!==economySupported(c);
   const contextChanged=world&&(structureContexts()!==contextSupported(c)||spacingChanged||reservoirChanged||economyChanged);
   if(contextChanged&&['action','inspect'].includes(view)){
    rememberDraft();view=null;mode='inspect';id=null;cell=tileSelection=deflectorId=null;$('workspace').hidden=true;
   }
   if(spacingChanged||reservoirChanged||economyChanged){
    // A copied predecessor instruction remains in Account history. It cannot
    // become a current packet just because the successor uses the same memo bytes.
    clearHandoff();
   }
   if(world!==w)ballIds=new Set(w.balls.map(b=>b.id));
   world=w;config=c;source=s;
   if(deflectorId!==null&&!pickedDeflector()||tileSelection!==null&&!tileOwn()){
    view=null;mode='inspect';id=null;cell=tileSelection=deflectorId=null;$('workspace').hidden=true;
   }
   revision=root;try{destination=paymentDestination(s);}catch(error){destination=null;status={canPrepare:false,label:'Unable to verify destination'};}
   pricedAt=w.version>=9?w.playability.elapsed_ns:null;
   pricingRate=w.version>=9?economyAt(w.economy,pricedAt).current:null;
   refs=cannonReference(w,c,pricedAt);
   $('daily-economy').hidden=!economySupported(c);
   if(id!==null&&!refs.some(c=>c.id===id)){id=null;mode='inspect';clearHandoff();if(view==='action'||view==='inspect'){api.openRoster({shortcut:false});text('roster-note','The selected cannon is no longer present. Choose another.');}}
   updateRoster();activity();refresh();resolveEntry();
  },
  status(input){
   if(typeof input.worldReady==='boolean')observationReady=input.worldReady;
   if(typeof input.presentationLagSeconds==='number')progressBehind=input.presentationLagSeconds>0;
   status=input.resolved??experienceStatus({...input,world});
   if(world?.version>=9){
    const base=world.playability.elapsed_ns;
    const certificate=input.certifiedPricingTime;
    if(typeof certificate==='bigint'&&certificate>=base)pricedAt=certificate;
    const daily=economyAt(world.economy,pricedAt??base);
    if(pricingRate!==daily.current){
     pricingRate=daily.current;
     refs=cannonReference(world,config,pricedAt);
     refresh();
    }
    if(view==='status')renderEconomy();
   }
   if(!destination)status={...status,canPrepare:false};
   $('motion-wait').hidden=!status.centralWaiting;
   text('arena-note',status.kind==='slow'&&status.label==='Trickle'?'Slow prelaunch':status.label);
   const indicator=$('status-button');
   if(indicator.dataset.kind!==status.kind)indicator.dataset.kind=status.kind;
   const statusName='Game status: '+status.label;
   if(indicator.title!==statusName){indicator.title=statusName;indicator.setAttribute('aria-label',statusName);}
   const attention=['delivery','stale','operational','stopped','transition','source-error','protection','verification-error','render-error'].includes(status.kind);
   if(attention&&announcedStatus!==status.kind){announcedStatus=status.kind;text('status-announcement',status.label);}
   if(!attention&&announcedStatus!==null){announcedStatus=null;text('status-announcement','');}
   const slow=status.kind==='slow'&&status.label==='Trickle';
   text('status-explanation',slow?'The world is advancing at its controlled prelaunch pace. Camera and sound settings do not change that pace. '+(status.detail||''):status.detail||status.label);
   renderProgress();paymentReadiness();resolveEntry();
   return{available:status.canPrepare,label:status.label};
  },
  action,structureContexts,
  selectCannon(n){
   const c=refs.find(c=>c.id===n);if(!c)return false;
   intentVersion++;rememberDraft();id=n;tileSelection=deflectorId=null;mode='inspect';cell=null;clearDraft();persist();
   if(structureContexts()&&c.account===declaration?.account)contextAction('ball');else show('inspect',`Cannon #${n}`);
   return true;
  },
  selectDeflector(n){
   if(!structureContexts()||!world?.deflectors.some(d=>d.id===n))return false;
   if(n===deflectorId&&view==='action'&&mode==='deflector_reorient')return true;
   intentVersion++;rememberDraft();id=tileSelection=null;deflectorId=n;cell=null;mode='inspect';clearDraft();
   if(deflectorOwn())contextAction('deflector_reorient');else show('inspect',title());
   return true;
  },
  selectTile(n,build='start'){
   if(!api.tileSelectable(n))return false;
   if(strictPlacement())build=constructionMode(n,preferredBuild?.account===declaration?.account?preferredBuild.value:null);
   intentVersion++;rememberDraft();id=deflectorId=null;tileSelection=n;cell=null;mode='inspect';clearDraft();
   if(spacingSupported(config))contextAction(build,{selectedSite:true});else show('inspect',title());
   return true;
  },
  tileSelectable(n){
   if(!structureContexts()||!Number.isSafeInteger(n)||!world)return false;
   const sites=contextSites(world,config);
   return sites.owns(declaration?.account,n)&&!sites.hasStructure(n)&&(!strictPlacement()||Boolean(constructionMode(n)));
  },
  selectedTile:()=>tileSelection,selectedDeflector:()=>deflectorId,
  cancel({entry=true}={}){
   leaveAccount();
   if(view==='account'&&accountReturn){
    const prior=accountReturn;accountReturn=null;
    if(prior.intent===api.intentContext()&&focusTarget()?.cell===prior.cell){
     show(prior.view,title());$('identify-button').focus({preventScroll:true});return;
    }
   }
   if(entry)cancelEntryNavigation();intentVersion++;rememberDraft();if(['inspect','action'].includes(view))id=null;tileSelection=deflectorId=null;view=null;mode='inspect';cell=null;pending=null;$('workspace').hidden=true;clearHandoff();paymentReadiness();emit();(opener?.isConnected&&opener!==doc.body&&opener.getClientRects().length?opener:$('board')).focus({preventScroll:true});},
  presentation(v){const c=selected(),displayed=v?.cannons.get(id),behind=Boolean(c&&(!displayed||displayed.cell!==c.cell));if(behind!==planningBehind){planningBehind=behind;refresh();}},
  quantity:()=>({count:quantity,maximum:MAX_QUANTITY,active:qtyActive()}),setQuantity(n){if(!Number.isSafeInteger(n)||n<1||n>MAX_QUANTITY)return false;if(n===quantity)return true;quantity=n;clearDraft();refresh();return true;},
  enter,cancelEntryNavigation,entryState:()=>({generation:entryGeneration,pending:Boolean(entryPending),account:entryPending?.account??null}),
  paymentInstructions:()=>mayHandoff()?{...quote}:null,
  hasBall:n=>ballIds.has(n),hasCannon:n=>refs.some(c=>c.id===n),selectedCannon:()=>id,account:()=>declaration?.account??null,mode:()=>mode,canPay:()=>status.canPrepare,active:()=>view!==null,selected,angle:()=>degrees,context:()=>view,anchor:()=>view==='action'&&mode==='start'&&!mine().length?null:focusTarget(),
  movementPanel:()=>view==='action'&&['move','deflector_move'].includes(mode)?{source:focusTarget()?.cell,destination:cell}:null,
  intentContext:()=>[context,world?.version,declaration?.account,id,deflectorId,tileSelection,focusTarget()?.cell,mode,intentVersion].join('/'),revision:()=>revision,
  rules20Layout,

  aimAt(dx,dy){
   if(orientationMode()){
    const value=orientationFromDegrees(Math.atan2(dy,dx)*180/Math.PI),previous=worldAngle;
    if(!chooseDeflectorOrientation(value)||worldAngle===previous)return;
    for(const button of doc.querySelectorAll('[data-deflector-orientation]'))button.setAttribute('aria-pressed',String(button.dataset.deflectorOrientation===value));
   }else{
    if(mode!=='ball'&&mode!=='start')return;
    const next=String(Math.round(worldToScreen(Math.atan2(dy,dx)*180/Math.PI)*100)/100%360);
    if(next===degrees&&worldAngle===null)return;
    degrees=next;worldAngle=null;
   }
   if(view==='action'&&mode==='start'&&!mine().length)for(const button of doc.querySelectorAll('[data-heading]'))button.setAttribute('aria-pressed',String(Number(degrees)===Number(button.dataset.heading)));
   clearDraft();refreshAction();emit();
  },
  setDeflectorOrientation(value){if(!chooseDeflectorOrientation(value))return false;clearDraft();refresh();return true;},
  setHeading(value){if(!Number.isFinite(value))return;if(orientationMode()){api.setDeflectorOrientation(orientationFromDegrees(snappedDeflectorDegrees(encodedHeading(String((value%360+360)%360)))));return;}degrees=String((value%360+360)%360);worldAngle=null;clearDraft();refresh();},
  destinationState:()=>({ready:moveReady,cell:defaultMove,key:moveKey,stats:moveSearch?.stats,cacheBytes:moveLegality?.bytes,cacheInspections:moveLegality?.inspected?.()}),
  proposedAction:()=>Object.freeze({mode,cell,degrees,worldAngle,quantity,...(warCrySupported(config)?{cry}:{} )}),
  launchEditor(){
   const first=mode==='start'&&!mine().length,kind=orientationMode()?'orientation':!['ball','start'].includes(mode)?'action':'launch';
   return {active:view==='action'&&(shoutActive()||orientationMode()&&deflectorSupported(config)||['ball','start'].includes(mode)&&(mode==='ball'||warCrySupported(config))),
    kind,cryActive:view==='action'&&shoutActive(),first};
  },
  adjustAngle(delta){if(orientationMode()){
   const turn=Math.sign(delta)*90,from=Number(worldAngle??encodedHeading(degrees)),next=orientationFromDegrees(snappedDeflectorDegrees(from+turn));
   api.setDeflectorOrientation(validDirection(next)?next:orientationFromDegrees(snappedDeflectorDegrees(from+turn*2)));return;
  }degrees=((Number(degrees)+delta+360)%360).toFixed(2);worldAngle=null;clearDraft();refresh();},
  aim(){
   if(mode==='deflector_reorient'&&proposedDirection()===null)return null;
   if(view!=='action'||!['ball','start','deflect','deflector_reorient'].includes(mode)||mode==='start'&&!mine().length)return null;
   const target=cell!==null&&['start','deflect','deflector_reorient'].includes(mode)?{id:null,cell}:selected();
   if(!target||mode==='start'&&mine().length&&(structureContexts()?tileBuildIssue('new',cell):!buildSites().includes(cell)))return null;
   if(mode==='deflect'&&(!deflectorSupported(config)||cell===null||(structureContexts()?tileBuildIssue('deflect',cell):!deflectorSites(world,config,declaration.account).test(cell))))return null;
   try{
    const m=transferMemo(worldAngle===null?encodedHeading(degrees):worldAngle),orientation=orientationMode()?orientationFromDegrees(worldAngle??encodedHeading(degrees)):null;
    return {cannon:target,angle:m.command.value*360/65536,heading:m.command.value,...(orientation?{kind:'deflect',orientation,direction:structureContexts()?screenDirection(orientation):orientation}:{})};
   }catch{return null;}
  },
  moveSelection(){
   if(view!=='action'||!world)return null;
   const c=selected(),d=pickedDeflector(),dimension={width:world.width,height:world.height},legal=n=>moveLegality?.test(n)??false;
   if(structureContexts()&&['start','deflect','reservoir'].includes(mode)&&tileOwn()){
    const kind=mode==='start'?'new':mode;
    return {...dimension,kind,key:revision+'/'+mode+'/tile',legal:n=>!tileBuildIssue(kind,n),alternate:strictPlacement()?api.tileSelectable:null,cells:[],cell,anchor:tileSelection};
   }
   if(mode==='deflector_move'&&d)return {...dimension,kind:'deflector_move',key:revision+'/deflector/'+d.id,deflector:d,legal,cells:[],cell};
   if(mode==='deflect'&&deflectorSupported(config))return {...dimension,kind:'deflect',key:revision+'/deflect/'+siteKey,legal:n=>deflectLegality?.test(n)??false,cells:[],cell,anchor:c?.cell};
   if(world?.version>=6&&mode==='start'&&mine().length)return {...dimension,kind:'new',key:revision+'/'+siteKey,cells:buildSites(),cell,anchor:c?.cell};
   return mode==='move'&&c?{...dimension,key:revision+'/'+id,id,cells:[],legal,cell,reference:world}:null;
  },
  chooseCell(n){
   const selection=api.moveSelection();
   if(!selection)return false;
   if(spacingSupported(config)&&tileOwn()&&['start','deflect','reservoir'].includes(mode)&&api.tileSelectable(n))return n===cell||api.selectTile(n,mode);
   const legal=n===null||(selection.legal?selection.legal(n):selection.cells.includes(n));
   if(strictPlacement()&&(!legal||n===null))return false;
   cell=n;clearDraft();refresh();return legal;
  },
  selectBall(){cancelEntryNavigation();intentVersion++;rememberDraft();id=null;tileSelection=deflectorId=null;view=null;mode='inspect';cell=null;pending=null;$('workspace').hidden=true;clearHandoff();paymentReadiness();emit();},
  openAccount(){identityLabel();activity();updateRoster();show('account','Account');updateRoster();if(!declaration)$('sending-account').focus();},
  openRoster({focusChoice=false,kind='cannons',shortcut=true}={}){
   if(shortcut&&kind==='cannons'&&mine().length===1){navigateCannon(mine()[0].id);return;}
   rosterKind=kind;
   for(const name of Object.keys(launchers))$('own-'+name).hidden=name!==kind;
   const titles={cannons:'My cannons',diverters:'My Diverters',reservoirs:'My Reservoirs'};
   if(view==='roster')$('workspace').querySelector('.panel-scroll').scrollTop=0;
   show('roster',titles[kind]);opener=$(launchers[kind]);updateRoster();
   if(focusChoice)($('own-'+kind).querySelector('button')??$('close-panel')).focus({preventScroll:true});
  },
  openActivity(){api.openAccount();$('saved-list').scrollIntoView({block:'nearest'});},
  openStatus(){show('status','Game status');},openHelp(){reader.open();},openOwnership(){show('ownership','Inspect ownership');},
  receipts(value){receipts=value;history?.rememberReceipts(value,revision);if(view==='account')activity();},
  preferences(value){if(value){preferences={...preferences,...value};delete preferences.paused;try{storage?.setItem(`B2Z-view-v1:${context}`,JSON.stringify(preferences));}catch{}}return preferences;},
  camera(value){if(value){cameraState=value;persist();}return cameraState;},locate:()=>null
 };
 const reader=fieldGuide(doc,{refresh,lookup:()=>{api.openAccount();if(!declaration)text('panel-title','Find my Cannons');},showTransfer:topic=>{
  if(topic&&!aboutIntent)aboutIntent=api.intentContext();
  aboutTopic=topic;
  if(!$('reading-layer').open){aboutIntent=null;$('transfer-review').open=false;}
  paymentReadiness();
 },account:()=>{
  if(['inspect','action'].includes(view))accountReturn={view,intent:api.intentContext(),cell:focusTarget()?.cell};
  api.openAccount();
 },inspect:()=>doc.dispatchEvent(new Event('b2z-inspect-ownership'))});
 $('account-help').onclick=()=>reader.accountHelp();
 api.firstVisit=()=>reader.firstVisit(storage);
 return api;
}
