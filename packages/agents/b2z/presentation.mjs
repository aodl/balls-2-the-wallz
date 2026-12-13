import {isDeepStrictEqual} from 'node:util';
import {contextSites} from '../../../apps/b2z-observer/context-sites.mjs';
import {ownedReservoirs} from '../../../apps/b2z-observer/owned-reservoirs.mjs';

// A newly verified head deliberately starts with no operational sample.
// Ask the observer for its bounded status reading before timing playback.
// This controls the wait for an already applied receipt only.
export async function presentationWindow(observer) {
  const status = await observer.operational();
  const pace = status?.run?.pace?.nominal_milli;
  const waitMs = pace > 0 ? Math.min(480000, Math.max(180000, 4000000 / pace)) : 180000;
  return {nominal_milli: pace ?? null, waitMs};
}

// Only navigate to a structure still owned at the independently verified head.
// A successful historical receipt need not describe the current board.
export function presentationTarget(snapshot, account, receipt) {
  if (!receipt || receipt.account !== account || receipt.reason !== 'ACCEPTED' ||
      !['applied', 'partially_applied'].includes(receipt.status)) return null;
  const {world, configuration} = snapshot;
  if (['purchase_completed', 'cannon_moved'].includes(receipt.kind)) {
    const c = world.cannons.find(c => c.id === receipt.cannon && c.account === account);
    if (!c || (receipt.kind === 'cannon_moved' && c.cell !== receipt.after)) return null;
    return {kind:'cannons', entry:c.id, cell:c.cell};
  }
  const sites = contextSites(world, configuration);
  const owner = sites.owner(account);
  if (owner === undefined) return null;
  if (['deflector_built', 'deflector_moved', 'deflector_reoriented'].includes(receipt.kind)) {
    const expected = receipt.structure;
    const d = world.deflectors.find(d => d.id === expected?.id && d.owner === owner);
    if (!d || d.cell !== expected.cell || d.orientation !== expected.orientation) return null;
    return {kind:'diverters', entry:d.id, cell:d.cell, orientation:d.orientation};
  }
  if (receipt.kind === 'reservoir_built' && sites.owns(account, receipt.cell)) {
    const groups = ownedReservoirs(world, tile => sites.owns(account, tile), {});
    const group = groups.find(g => g.tiles.includes(receipt.cell));
    if (group) return {kind:'reservoirs', entry:group.near, cell:receipt.cell,
                       owned:group.owned, total:group.tiles.length};
  }
  return null;
}

// A receipt is historical. Follow only a continuous, verified history while
// waiting for the browser to render that exact receipt and its owned target.
export function presentationBoundary(history,report,account){
  const anchor=report.reference;
  const start=history.findIndex(s=>s.reference.root===anchor.root);
  if(start<0 || report.receipt.account!==account ||
     !history[start].events.receipts?.some(r=>isDeepStrictEqual(r,report.receipt)))return null;
  let head=anchor.head,logical=anchor.logical_time;
  const fields=['network','canister','source_id','epoch','rules_hash','config_hash','schema_hash'];
  let target=null;
  for(const s of history.slice(start)){
    const r=s.reference;
    if(r.head!==head || r.logical_time<logical || r.source_cursor<=report.receipt.position ||
       fields.some(k=>r[k]!==anchor[k]) || (target && s.gaps?.length))return null;
    if(!target && r.logical_time!==logical)return null;
    const next=presentationTarget(s,account,report.receipt);
    if(!next || (target && (target.kind!==next.kind || target.entry!==next.entry ||
       target.cell!==next.cell)))return null;
    target=next;
    logical=r.logical_time;
    head++;
  }
  return {reference:history.at(-1).reference,target};
}

const deploymentFields=['network','canister','epoch','source_id','config_hash'];
export function matchedObservation(sample,plan,reference){
 return sample.plan_id===plan.id && sample.account===plan.account &&
  sample.head===String(reference.head) && sample.root===reference.root &&
  deploymentFields.every(k=>sample[k]===reference[k]);
}

// These records can only explain why an unsigned plan must expire.
// Neither a later frame nor a stale diagnostic can authorize dispatch.
export function unsignedWitnessInterruption(plan,status,current,published,now){
  const prior=plan.identity;
  if(!status || status.plan_id!==plan.id || !Number.isSafeInteger(status.at_ms) ||
     status.at_ms<published || status.at_ms>now ||
     !deploymentFields.every(k=>current[k]===prior[k]))return null;
  if(status.sample && current.head>prior.head && current.root!==prior.root &&
     matchedObservation({...status.sample,plan_id:status.plan_id},plan,current))
    return 'proposal_overtaken';
  const d=status.diagnostic;
  if(status.sample===null && current.head===prior.head && current.root===prior.root &&
     d?.at_ms===status.at_ms && d.visible===true && d.connected===true && d.ready===true &&
     d.kind==='stale' && d.can_prepare===false && d.head===String(prior.head) &&
     d.root===prior.root && d.sequence_root===prior.root && d.freshness_root===prior.root)
    return 'browser_authority_unavailable';
  return null;
}

export function matchedReceiptFrame(proof,plan,requested){
  const request=requested.get(proof.root);
  return !!request && matchedObservation(proof,plan,request.reference) &&
    isDeepStrictEqual(proof.target,request.target);
}
