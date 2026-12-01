import {signedConstruction} from '../manufacturing.mjs';
/** Optional signing controls gated by authenticated payment-source and epoch identities. */
import{paymentSession,DERIVATION_ORIGIN}from'./auth.mjs';import{signedLedger}from'./ledger.mjs';import{paymentJournal}from'./intents.mjs';import{explicitFunding,verifiedPaymentSource,verifiedGameAccess,verifiedPayment,assertIntentAuthority,paymentIntent,verifyGameReceipt}from'./context.mjs';import{ownerSetup,ownerRevocation}from'./setup.mjs';
import{parseSendingAccount}from'../identity.mjs';import{icpAccount}from'../../../packages/protocol/delegation.mjs';import{grantForAccount}from'../../../packages/kernels/b2z/delegation-v20.mjs';import{DELEGATED_IDENTITY,COMPACT_RESERVOIR_IDENTITY,RULES20_IDENTITY}from'../torus-identity.generated.mjs';
const icp=n=>{n=BigInt(n);return`${n/100000000n}.${String(n%100000000n).padStart(8,'0')}`.replace(/\.?0+$/,'')+' ICP';};
const amount=s=>{const m=/^(0|[1-9][0-9]{0,10})(?:\.([0-9]{1,8}))?$/.exec(s);if(!m)throw Error('Enter an exact ICP allowance');return BigInt(m[1])*100000000n+BigInt((m[2]??'').padEnd(8,'0'));};
const publicError=e=>{const k=String(e?.message??e);if(/FUNDING_OWNER|INTENT_ACCOUNT/.test(k))return 'Enter the funding principal or ICRC account';if(/FUNDING_SUBACCOUNT/.test(k))return 'Check the 32-byte funding subaccount';if(/expired|InsufficientAllowance|allowance/i.test(k))return 'Refresh the spending allowance before paying';if(/Funds/.test(k))return 'Funding account has insufficient ICP';if(/fee/i.test(k))return 'Transfer fee changed. Review it before paying.';if(/STORAGE|storage/i.test(k))return 'Payment storage unavailable. Wallet instructions still work.';if(/SIGN|session/i.test(k))return 'Sign in again before paying';if(/BUSY|PENDING|previous payment/i.test(k))return 'Resolve the previous payment before another one';if(/VERIF|BINDING|SOURCE|CONFIGURATION|ACCESS|UNAUTHORIZED/i.test(k))return 'Payment permissions need verification';if(/changed instructions|QUOTE_CHANGED|INTENT_AUTHORITY_CHANGED|PACKET_SCOPE/i.test(k))return 'Review changed instructions before paying';return 'In-game payment unavailable. Wallet instructions still work.';};
const gameResultText=status=>status==='rejected'?'Action not applied · payment retained':status==='partially_applied'?'Action partially applied':'Action completed';
const pending=s=>['Submitting','Outcome unknown','Ledger confirmed'].includes(s);
export function mountPayments(doc,{enabled=false,session,arcade,policy,storage,locks=globalThis.navigator?.locks,authFactory=paymentSession,ledgerFactory=signedLedger,localTest=false,retainedReceipts=null}={}){
 if(!enabled)return{update(){},stop(){}};
 if(storage===undefined)try{storage=globalThis.localStorage;}catch{storage=null;}
 let storageUsable=false;try{const key='B2Z-ICRC2-storage-probe',value=String(Date.now())+'-'+Math.random();storage.setItem(key,value);storageUsable=storage.getItem(key)===value;if(storage.getItem(key)===value)storage.removeItem(key);}catch{}
 const section=doc.createElement('details');section.className='payment-setup';section.innerHTML='<summary>Enable in-game payments</summary><p class="hint">Optional. Manual wallet payments still work.</p><div class="button-row"><button id="payment-sign-in">Sign in with Internet Identity</button><button id="payment-sign-out" hidden>Sign out</button></div><p id="payment-signer" class="address"></p><label>Funding account <input id="funding-account" autocomplete="off" spellcheck="false"></label><details><summary>Subaccount</summary><input id="funding-subaccount" aria-label="Funding subaccount" maxlength="64" autocomplete="off"></details><button id="funding-save">Use funding account</button><p id="game-access-status" class="hint"></p><p id="allowance-status" class="hint">Allowance not checked</p><button id="allowance-refresh">Refresh permissions</button><label>Spending allowance (ICP) <input id="allowance-amount" inputmode="decimal" value="1"></label><button id="owner-setup">Owner setup instructions</button><div class="button-row"><button id="owner-revoke-allowance">Revoke allowance instructions</button><button id="owner-revoke-game">Revoke game access instructions</button></div><details id="owner-instructions" hidden><summary>Owner instructions</summary><p class="hint">The funding owner performs these in their CLI. Each operation has a Ledger fee. Signing out revokes neither permission.</p><pre id="owner-command-text" tabindex="0"></pre></details><p id="payment-setup-note" role="status"></p>';
 doc.getElementById('account-view').append(section);
 const pay=doc.createElement('div');pay.className='direct-pay-controls';pay.innerHTML='<strong>Signed payment</strong><p>Pay submits a transfer from your funding account.</p><button id="direct-pay" aria-describedby="direct-fee payment-risk direct-pay-status" disabled>Pay</button><small id="direct-fee"></small><p id="direct-pay-status" role="status"></p>';
 doc.getElementById('prepared-card').append(pay);pay.hidden=true;
 const history=doc.createElement('section');history.innerHTML='<h2>In-game payments</h2><div id="signed-payment-history"></div><button id="recover-payment" hidden>Check pending payment</button><p id="payment-recovery-note" role="status"></p>';doc.getElementById('account-view').append(history);history.hidden=true;
 const $=id=>doc.getElementById(id),listeners=[],on=(n,t,f)=>{n.addEventListener(t,f);listeners.push(()=>n.removeEventListener(t,f));};
 let funding=null,client=null,permission=null,permissionAt=0,permissionMayHaveChanged=false,identity=null,spender=null,busy=false,reading=false,stopped=false,generation=0,queued=false,lastUpdate=-Infinity,root='',message='',lastJournal='',reconciling=false,preparingOwner=false,ownerRevision=0,ownerState=null;
 const journal=paymentJournal({storage,locks,localLedger:localTest?policy().ledger:null});
 const auth=authFactory({onChange(s){if(spender!==s.spender||!s.signedIn){clearOwner();generation++;client?.cancel();client=null;permission=null;funding=null;identity=null;spender=s.spender;}schedule();}});
 function signedPolicy(){const p=policy(),source=session()?.source;if(!p||!source||p.canister_id!==source.owner)throw Error('PAYMENT_SOURCE_POLICY');return{...p,ledger:source.ledger};}
 function canSignIn(){
  if(!localTest&&globalThis.location?.origin!==DERIVATION_ORIGIN)return false;
  try{verifiedPaymentSource(session(),{localTest,predecessor:true});return true;}catch{return false;}
 }
 function activated(){const s=session(),id=s?.sequence?.last?.publication?.identity;return canSignIn()&&id&&[DELEGATED_IDENTITY,COMPACT_RESERVOIR_IDENTITY,RULES20_IDENTITY].some(expected=>Object.keys(expected).every(k=>id[k]===expected[k]));}
 function note(s){if($('payment-setup-note').textContent!==s)$('payment-setup-note').textContent=s;}
 function text(id,value){if($(id).textContent!==value)$(id).textContent=value;}
 function clearOwner(){ownerRevision++;ownerState=null;text('owner-command-text','');$('owner-instructions').hidden=true;$('owner-instructions').open=false;}
 function ownerBinding(query=false){
  const s=session(),status=auth.status(),p=signedPolicy();if(!activated()||!funding||!spender||!status.signedIn||status.spender!==spender||p.network!==s.source.network||policy().ledger&&policy().ledger!==s.source.ledger)throw Error('OWNER_SETUP_CONTEXT');
  // Setup must also work before the first grant. Only that final grant check is
  // optional; certificate/configuration/source/destination checks remain intact.
  try{verifiedGameAccess(s,funding,spender,{localTest});}catch(e){if(e.message!=='GAME_ACCESS_EXPIRED_OR_UNAUTHORIZED')throw e;}
  const a=icpAccount(funding.owner,Uint8Array.from(funding.subaccount.match(/../g),h=>parseInt(h,16))),grant=grantForAccount(s.referenceWorld.authorization,a);
  if(query&&!permission)throw Error('OWNER_QUERY_REQUIRED');
  return JSON.stringify({funding,spender,network:p.network,host:p.host,backend:p.canister_id,ledger:p.ledger,policyLedger:policy().ledger,rootKey:p.root_key_hex,source:s.source,identity:s.sequence.last.publication.identity,grant,expired:grant?grant.expires_at_ns<=BigInt(Date.now())*1000000n:false,...(query?{fee:permission.fee,allowance:permission.allowance,expires:permission.expires_at,changed:permissionMayHaveChanged}: {})},(_k,v)=>typeof v==='bigint'?String(v):v);
 }
 function validateOwner(){if(!ownerState)return;try{if(ownerState.base!==ownerBinding()||ownerState.query!==null&&ownerState.query!==ownerBinding(true)||performance.now()-ownerState.at>60000)clearOwner();}catch{clearOwner();}}
 function options(){return{canPrepare:arcade.canPay(),localTest};}
 function packet(){return arcade.paymentInstructions();}
 function verified(q=packet()){if(!funding||!spender)throw Error('Enable both payment permissions first');return verifiedPayment(session(),funding,spender,q,options());}
 function records(){try{return journal.records().filter(r=>r.backend===session()?.source?.owner&&icpAccount(r.from.owner,Uint8Array.from(r.from.subaccount.match(/../g),h=>parseInt(h,16)))===arcade.account());}catch(e){storageUsable=false;note('Payment storage is unavailable. Wallet instructions still work.');return[];}}
 function schedule(){if(stopped||queued)return;queued=true;queueMicrotask(()=>{queued=false;if(!stopped)render();});}
 async function connection(){const g=generation,signed=await auth.identity();if(stopped||g!==generation)throw Error('Payment session changed');identity=signed.identity;spender=signed.spender;client?.cancel();client=ledgerFactory({policy:signedPolicy(),identity,spender,localTest,checkIntent:async intent=>{
  if(stopped||g!==generation)throw Error('Payment session changed');assertIntentAuthority(verified(),intent);
 }});return client;}
 async function refresh({keepOwner=false}={}){if(!keepOwner)clearOwner();if(reading||busy||!funding||!auth.status().signedIn)return null;reading=true;const g=generation;note('Checking permissions…');schedule();
  try{const c=await connection(),result=await c.read(funding);if(stopped||g!==generation)return null;permission=result;permissionAt=performance.now();permissionMayHaveChanged=false;note('Allowance queried. Game access is verified separately.');return result;}
  catch(e){if(!stopped&&g===generation){permission=null;note(publicError(e));}return null;}finally{reading=false;schedule();}}
 async function prepareOwner(kind){
  if(busy||reading||preparingOwner)return;clearOwner();const revision=ownerRevision,g=generation;preparingOwner=true;
  try{const base=ownerBinding();ownerState={base,query:null,at:performance.now()};const fresh=await refresh({keepOwner:true});if(stopped||g!==generation||revision!==ownerRevision)return;if(!fresh||ownerBinding()!==base)throw Error('OWNER_SETUP_CONTEXT');
   const now=BigInt(Date.now())*1000000n,args={backend:session().source.owner,funding,spender,fee:fresh.fee,currentAllowance:fresh.allowance,createdAtNs:now};
   const r=kind==='setup'?ownerSetup({...args,allowance:amount($('allowance-amount').value),expiresAtNs:now+604800000000000n}):ownerRevocation({...args,kind});
   const commands=kind==='setup'?`Approve spending allowance:\n${r.approve}\n\nGrant B2Z access (0 ICP plus fee):\n${r.grant}`:`Owner ${kind==='allowance'?'allowance':'game access'} revocation:\n${r.command}`;
   ownerState={base,query:ownerBinding(true),at:performance.now()};text('owner-command-text',`Funding owner: ${r.funding_owner}\nSpender: ${r.spender}\nPrepared: ${new Date(Number(now/1000000n)).toISOString()} · refresh instructions after one minute\nQueried allowance: ${icp(fresh.allowance)} · fee per operation: ${icp(fresh.fee)}\n\n${r.warning}\n\nVerify identity:\n${r.verify_owner}\n\n${commands}`);$('owner-instructions').hidden=false;$('owner-instructions').open=true;note('Owner instructions prepared. No on-chain permission was changed.');
  }catch(e){if(!stopped&&revision===ownerRevision){clearOwner();note(publicError(e));}}finally{preparingOwner=false;schedule();}
 }
 function usable(v){return permission&&permission.expires_at!==null&&permission.expires_at>BigInt(Date.now())*1000000n&&permission.allowance>=BigInt(v.amount)+permission.fee;}
 async function submit(){if(busy||reading)return;let q,v;try{q=packet();v=verified(q);if(!usable(v))throw Error('Refresh a finite allowance covering amount and fee');if(records().some(r=>pending(r.state)))throw Error('Resolve the previous payment before another one');}catch(e){message=publicError(e);schedule();return;}
  clearOwner();
  busy=true;message='Checking payment…';const g=generation,shownFee=permission.fee;schedule();
  try{const c=await connection(),fresh=await c.read(funding);if(stopped||g!==generation)throw Error('Payment session changed');permission=fresh;permissionAt=performance.now();permissionMayHaveChanged=false;const current=verified();if(current.quote!==v.quote||current.grant_position!==v.grant_position)throw Error('Review changed instructions before paying');if(fresh.fee!==shownFee)throw Error('Transfer fee changed. Review it before paying.');if(!usable(current))throw Error('Allowance expired or insufficient after fee');
   const intent=paymentIntent(current,fresh.fee,BigInt(Date.now())*1000000n,{localLedger:localTest?policy().ledger:null});
   message='Submitting payment. Do not repeat it.';schedule();const result=await journal.submit(intent,{verify:async()=>{assertIntentAuthority(verified(),intent);},send:()=>c.send(intent)});
   permissionMayHaveChanged=result.state!=='Ledger rejected';
   message=result.state==='Ledger confirmed'?'Payment recorded. Waiting for the game outcome.':result.state==='Outcome unknown'?'Payment status unknown. Check this payment before trying again.':`Payment rejected · ${publicError(result.error)}`;
  }catch(e){message=publicError(e);}finally{busy=false;schedule();}}
 async function reconcile(recover=false){if(reconciling||busy||stopped)return;reconciling=true;try{for(const item of records().filter(r=>pending(r.state))){
   const match=r=>{try{verifyGameReceipt(session(),{...item,index:String(r.position)},r);return true;}catch{return false;}};
   let found=[...(session()?.receipts?.values()??[])].filter(match);
   if(recover&&found.length===0&&retainedReceipts){
    try{found=(await retainedReceipts(item)).filter(match);}
    catch(e){text('payment-recovery-note','The verified receipt could not be retrieved. The payment status is unchanged.');}
   }
   if(found.length!==1){if(recover)text('payment-recovery-note','No exact receipt found. The payment status is unchanged.');continue;}const receipt=found[0];if(item.index!==null&&item.index!==String(receipt.position)){note('Payment history needs review');continue;}
   try{await journal.reconcile(item.id,receipt,(candidate,r)=>verifyGameReceipt(session(),candidate,r));message=gameResultText(receipt.status);if(recover)text('payment-recovery-note',message);}catch(e){if(e.message!=='PAYMENT_BUSY')note(publicError(e));}
  }}finally{reconciling=false;schedule();}}
 function render(){
  validateOwner();
  const active=activated(),signed=auth.status().signedIn,rows=records();$('payment-sign-in').disabled=!canSignIn()||busy||reading;$('payment-sign-in').hidden=signed;$('payment-sign-out').hidden=!signed;text('payment-signer',signed?`Signed in as ${spender??auth.status().spender}`:'');
  for(const id of['funding-save','allowance-refresh','owner-setup','owner-revoke-allowance','owner-revoke-game'])$(id).disabled=!active||!signed||busy||reading||preparingOwner;
  section.hidden=!active&&!canSignIn()&&!signed;
  text('allowance-status',permission?`${permissionMayHaveChanged||performance.now()-permissionAt>60000?'Last checked allowance':'Spending allowance'}: ${icp(permission.allowance)} · ${permission.expires_at===null?'finite expiry required':'expires '+new Date(Number(permission.expires_at/1000000n)).toLocaleString()}`:'Allowance not checked');
  let access=null,v=null;try{access=verifiedGameAccess(session(),funding,spender,{localTest});}catch{}try{v=verified();}catch{}text('game-access-status',access?'Game access verified':signed&&funding?'Game access needs verification':'');pay.hidden=!active||!signed||!funding||arcade.context()!=='action';text('direct-pay',v?`Pay ${icp(v.amount)}`:'Pay');$('direct-pay').disabled=!storageUsable||!locks?.request||!v||!usable(v)||busy||reading||rows.some(r=>pending(r.state));$('direct-pay').setAttribute('aria-busy',String(busy));text('direct-fee',permission?`Transfer fee ${icp(permission.fee)} extra`:'Refresh permissions to query the fee');text('direct-pay-status',!storageUsable?'Payment storage unavailable. Wallet instructions still work.':!locks?.request?'Browser payment locking unavailable. Wallet instructions still work.':message);
  const currentSession=session();
  if(arcade.constructionPayments){
   const plans=[];
   if([19,20].includes(currentSession?.config?.rules_version))for(const item of rows){
    const candidate=item.index===null?null:currentSession.receipts?.get(item.index);
    let receipt=null;
    if(candidate)try{verifyGameReceipt(currentSession,item,candidate);receipt=candidate;}catch{/* A saved intent alone cannot bind a birth. */}
    const plan=signedConstruction(item,arcade.account(),receipt);
    if(plan)plans.push(plan);
   }
   arcade.constructionPayments(plans.reverse());
  }
  const key=JSON.stringify(rows);history.hidden=!rows.length;$('recover-payment').hidden=!retainedReceipts||!rows.some(r=>pending(r.state));$('recover-payment').disabled=reconciling||busy;if(key!==lastJournal){lastJournal=key;const nodes=rows.slice().reverse().map(r=>{const n=doc.createElement('p');n.textContent=`${icp(r.amount)} · ${r.state==='Game outcome verified'?'Saved: '+gameResultText(r.game_result.status):r.state==='Ledger confirmed'?'Payment recorded. Waiting for the game outcome.':r.state==='Outcome unknown'||r.state==='Submitting'?'Payment status unknown. Check this payment before trying again.':r.state==='Ledger rejected'?'Payment rejected · '+publicError(r.error):r.state}`;return n;});$('signed-payment-history').replaceChildren(...nodes);}
 }
 on($('payment-sign-in'),'click',async()=>{if(!canSignIn()||busy||reading)return;
 try{const result=await auth.signIn();identity=result.identity;spender=result.spender;
  if(activated())note('Signed in. Confirm the separate funding account.');
  else{const signer=await connection();await signer.verifySigner();note('Internet Identity and signed Ledger query verified.');}
 }catch(e){note(publicError(e));}schedule();});
 on($('payment-sign-out'),'click',async()=>{clearOwner();generation++;client?.cancel();permission=null;funding=null;identity=null;try{await auth.signOut();message='Signed out. On-chain permissions are unchanged.';}catch(e){note(publicError(e));}schedule();});
 on($('funding-save'),'click',()=>{clearOwner();generation++;client?.cancel();client=null;permission=null;funding=null;try{const d=parseSendingAccount($('funding-account').value,$('funding-subaccount').value);funding=explicitFunding({owner:d.principal,subaccount:d.subaccount||'00'.repeat(32)});note('Funding account selected. It must match your sending account for action preparation.');void refresh();}catch(e){note(publicError(e));}schedule();});
 for(const id of['funding-account','funding-subaccount'])on($(id),'input',()=>{clearOwner();generation++;client?.cancel();client=null;permission=null;funding=null;note('Confirm the funding account before preparing new instructions.');schedule();});
 on($('allowance-amount'),'input',()=>clearOwner());
 on($('allowance-refresh'),'click',()=>void refresh());
 on($('owner-setup'),'click',()=>void prepareOwner('setup'));on($('owner-revoke-allowance'),'click',()=>void prepareOwner('allowance'));on($('owner-revoke-game'),'click',()=>void prepareOwner('game'));
 on($('recover-payment'),'click',()=>void reconcile(true));on($('direct-pay'),'click',()=>void submit());on(doc,'b2z-overlay',schedule);on(doc,'input',e=>{if(['angle-degrees','ball-quantity','move-cell','new-cell'].includes(e.target.id))schedule();});
 render();return{update(){if(stopped)return;validateOwner();const next=session()?.root??'';if(next!==root){root=next;void reconcile();}const now=performance.now();if(now-lastUpdate>=1000){lastUpdate=now;schedule();}},stop(){if(stopped)return;arcade.constructionPayments?.([]);clearOwner();stopped=true;generation++;client?.cancel();auth.stop();for(const remove of listeners)remove();section.remove();pay.remove();history.remove();}};
}
