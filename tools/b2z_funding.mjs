// Trusted programme operator only. Never register these with a player RPC.
// The caller holds the runner lock through reconciliation. Only a NEW durable
// reservation reaches the signer. Recovery uses the journal's evidence methods.
import {check} from '../packages/agents/b2z/common.mjs';

async function transferOnce(operator,plan,memo){
  const block=await operator.transfer({
    to:Buffer.from(plan.to,'hex'),amount:{e8s:plan.amount},fee:{e8s:plan.fee},memo,
    from_subaccount:[],created_at_time:[{timestamp_nanos:plan.created_at_time_ns}]
  });
  check(typeof block==='bigint'&&block>=0n,'FUNDING_TRANSFER_UNCONFIRMED');
  const row=await operator.indexed(plan.to,block);
  check(row?.id===block,'FUNDING_BLOCK_MISMATCH');
  return row;
}

export async function allocatePlayer(executor,operator,player,existing,amount,fee){
  check(operator.account===executor.campaign.distribution_account,'DISTRIBUTION_SOURCE');
  const {id,plan}=executor.reserveAllocation(player,existing,amount,fee);
  if(!plan.amount)return null;
  const row=await transferOnce(operator,plan,BigInt('0x'+id.slice(0,16)));
  executor.confirmAllocation(id,row);
  return row.id;
}

export async function fundCanister(journal,operator,preflight){
  check(operator.account===journal.account,'OPERATING_SOURCE');
  const {id,plan}=journal.reserve(preflight);
  const row=await transferOnce(operator,plan,plan.memo);
  journal.recordTransfer(id,row);
  const creditedCycles=await operator.notifyTopUp(journal.beginNotification(id));
  check(typeof creditedCycles==='bigint'&&creditedCycles>0n,'CMC_NOTIFICATION_UNCONFIRMED');
  const evidence=await operator.reconcileCredit(plan,row.id);
  journal.settle(id,{...evidence,creditedCycles});
  return {id,block:row.id,creditedCycles};
}
