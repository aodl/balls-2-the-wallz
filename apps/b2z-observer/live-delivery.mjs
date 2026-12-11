/** Diagnostics only: certificate verification and PublicationSequence own trust. */
import {AgentError,UnknownError,UnexpectedErrorCode,HttpErrorCode,HttpFetchErrorCode,CertificateTimeErrorCode,CertificateOutdatedErrorCode,CertifiedRejectErrorCode,UncertifiedRejectErrorCode,ReplicaRejectCode} from '@icp-sdk/core/agent';
/** A delivery label cannot turn an authentication error into availability. */
export function observationFailure(error){
 if(error instanceof AgentError){
  if(error.hasCode(HttpErrorCode)){const n=error.code.status;return n===408||n===429||n>=500&&n<=599?'delivery':'verification';}
  if(error.hasCode(HttpFetchErrorCode))return observationFailure(error.code.error);
  // The SDK can wrap an actual browser cancellation outside its HTTP transport code.
  if(error instanceof UnknownError&&error.hasCode(UnexpectedErrorCode)){
   const cause=error.code.error;
   if(cause instanceof DOMException&&['AbortError','TimeoutError'].includes(cause.name))return 'delivery';
  }
  if(error.hasCode(CertifiedRejectErrorCode)||error.hasCode(UncertifiedRejectErrorCode))return error.code.rejectCode===ReplicaRejectCode.SysTransient?'delivery':'verification';
  if(error.hasCode(CertificateTimeErrorCode))return error.code.ageType==='past'?'delivery':'verification';
  if(error.hasCode(CertificateOutdatedErrorCode))return 'delivery';
  return 'verification'; // Unrecognised SDK trust/protocol errors fail closed.
 }
 const message=String(error?.message??error);
 if(['AbortError','TimeoutError'].includes(error?.name)||/Certificate is signed more than \d+ minutes in the past\.|Certificate is stale \(over \d+ minutes\)/.test(message))return 'delivery';
 if(/certificate|signature|fingerprint|integrity|mismatch|conflict|rollback|not bound|deployment|delegation/i.test(message))return 'verification';
 return ['AbortError','TimeoutError'].includes(error?.name)||/timeout|timed out|failed to fetch|fetch failed|networkerror|network error|temporarily unavailable|replica.*unavailable|download HTTP (?:408|429|5\d\d)|HTTP (?:408|429|5\d\d)/i.test(message)?'delivery':'verification';
}
export function liveDeliveryDiagnostics(){return {failures:0,recoveries:0,evicted:0,active:null,blocking:null,history:[],acceptedHeads:[],acceptedEvicted:0};}
function observation(ticket){
 if(!ticket)return null;
 const p=ticket.publication;
 return {mode:ticket.mode,network:ticket.network,canister:ticket.canister_id,version:p.version,identity:{...p.identity},epoch:p.epoch?.transition_hash??null,format:p.render_format,
  head:p.head.segment_id===null?null:String(p.head.segment_id),root:ticket.root_hash,certificate_time_ns:ticket.certificate_time_ns===undefined?null:String(ticket.certificate_time_ns)};
}
function sameContext(a,b){
 return a&&b&&a.mode===b.mode&&a.network===b.network&&a.canister===b.canister&&a.version===b.version&&a.epoch===b.epoch&&a.format===b.format
  &&Object.keys(a.identity).length===Object.keys(b.identity).length&&Object.keys(a.identity).every(k=>a.identity[k]===b.identity[k]);
}
export function rememberLiveAcceptance(s,ticket){
 const d=s.deliveryDiagnostics??=liveDeliveryDiagnostics(),row=observation(ticket);if(!row)return;
 if(d.acceptedHeads.at(-1)?.root!==row.root)d.acceptedHeads.push(row);
 if(d.acceptedHeads.length>64){d.acceptedHeads.shift();d.acceptedEvicted++;}
}
const sameDeployment=(a,b)=>a&&b&&a.mode===b.mode&&a.network===b.network&&a.canister===b.canister&&a.identity.source_id===b.identity.source_id;
const known=(d,row)=>d.acceptedHeads.some(old=>old.root===row.root&&old.head===row.head&&sameContext(old,row));
export function liveDeliveryFailure(s,error,current,accepted,now){
 const d=s.deliveryDiagnostics??=liveDeliveryDiagnostics(),message=String(error?.message??error).slice(0,160),rejected=observation(current),floor=observation(accepted);
 // Called only after the original verifier/sequence guard throws. Classification
 // neither accepts the ticket nor catches/weakens any authentication invariant.
 const ordinary=message==='observation rollback'&&sameContext(rejected,floor);
 // Across an epoch, recognise only an EXACT head this session already accepted.
 // Unknown identities/chains and same-height conflicts remain blocking errors.
 const olderEpoch=['observation epoch identity','observation epoch changed','observation epoch rollback'].includes(message)&&sameDeployment(rejected,floor)&&known(d,rejected);
 const stale=(ordinary||olderEpoch)&&rejected.mode==='certificate-verifier'&&rejected.head!==null&&floor.head!==null&&BigInt(rejected.head)<BigInt(floor.head);
 const unavailable=message==='publication unavailable: snapshot resync required'&&sameContext(rejected,floor)&&rejected.mode==='certificate-verifier'&&rejected.head!==null&&floor.head!==null&&BigInt(rejected.head)>BigInt(floor.head);
 const network=!stale&&!unavailable&&observationFailure(error)==='delivery';
 const event={id:++d.failures,at_ms:now,message,kind:stale?'stale-certified-observation':unavailable?'retained-publication-unavailable':network?'delivery-unavailable':'delivery-or-verification-error',rejected,accepted:floor,resynchronisations:s.resyncs??0,recovered_at_ms:null};
 if(!stale&&!unavailable&&!network)d.blocking??=event;
 d.active=event;d.history.push(event);if(d.history.length>64){d.history.shift();d.evicted++;}
 s.deliveryError=message;s.deliveryFailureSince??=now;s.retryFailures++;
 return !stale&&!unavailable&&!network; // Integrity fails closed immediately; availability never poisons a session.
}
export function liveDeliverySuccess(s,verifiedAccepted,now){
 s.retryFailures=0;
 const d=s.deliveryDiagnostics,event=d?.active,ticket=observation(verifiedAccepted);
 // Explicit transport outages recover only from a fresh verified accepted head
 // in this deployment. Existing certificate/conflict/rollback blockers remain.
 const context=event?.rejected??event?.accepted;
 const networkContext=(!context&&ticket)||sameContext(ticket,context)||(ticket&&event?.accepted&&known(d,event.accepted)&&sameDeployment(ticket,event.accepted));
 if(!s.error&&event?.kind==='delivery-unavailable'&&networkContext&&s.sequence?.last?.root_hash===ticket?.root&&known(d,ticket)&&(!event.rejected||event.rejected.head===null||ticket.head!==null&&BigInt(ticket.head)>=BigInt(event.rejected.head))){
  event.recovered_at_ms=now;d.recoveries++;if(d.blocking===event)d.blocking=null;d.active=d.blocking;s.deliveryError=d.blocking?.message??null;if(!s.deliveryError)s.deliveryFailureSince=null;return;
 }

 // Availability is recovered only after the existing artifact verification and
 // authenticated snapshot-resync path completes. An unchanged head, ordinary
 // retry success, invalid certificate or conflicting chain cannot clear it.
 if(!s.error&&event?.kind==='retained-publication-unavailable'&&sameContext(ticket,event.rejected)&&ticket.head!==null&&BigInt(ticket.head)>=BigInt(event.rejected.head)&&(s.resyncs??0)>event.resynchronisations&&s.sequence?.last?.root_hash===ticket.root&&known(d,ticket)){
  event.recovered_at_ms=now;d.recoveries++;d.active=d.blocking;s.deliveryError=d.blocking?.message??null;if(!s.deliveryError)s.deliveryFailureSince=null;return;
 }
 const forwardEpoch=ticket&&sameDeployment(ticket,event?.accepted)&&known(d,event.accepted)&&s.sequence?.last?.root_hash===ticket.root;
 if(s.error||event?.kind!=='stale-certified-observation'||!(sameContext(ticket,event.accepted)||forwardEpoch)||ticket.head===null)return;
 const head=BigInt(ticket.head),floor=BigInt(event.accepted.head);
 if(head<floor||head===floor&&ticket.root!==event.accepted.root)return;
 event.recovered_at_ms=now;d.recoveries++;d.active=d.blocking;s.deliveryError=d.blocking?.message??null;if(!s.deliveryError)s.deliveryFailureSince=null;
 // Keep the original event/context in bounded history, including after recovery.
}

/** Bounded read-only retry, including long outages. Hidden scheduling remains external. */
export function deliveryRetryMs(failures,random=Math.random){return Math.min(30000,500*2**Math.min(6,Math.max(0,failures-1)))*(.8+.2*random());}


/** Pace only unchanged-head reads. Keep certificate refresh below the 30s
 * authority window even at Trickle, and keep fast producers near 500ms. */
export function unchangedObservationMs(status){
 const run=status?.run,pace=run?.pace;
 const ticks=Number(run?.publication_ticks??run?.segment_ticks);
 const milli=Number(pace?.supported_milli??pace?.nominal_milli);
 if(!Number.isFinite(ticks)||ticks<=0||!Number.isFinite(milli))return 500;
 if(!run.running||milli<=0)return 4000;
 return Math.max(500,Math.min(4000,Math.ceil(ticks*50000/milli)));
}
export function sustainedDelivery(s,now){
 return Boolean(s?.deliveryError&&s.retryFailures>=2&&now-(s.deliveryFailureSince??now)>=2500);
}
