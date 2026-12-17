// Trusted programme operator only. Never register these with a player RPC.
// The caller holds the runner lock through reconciliation. Only a NEW durable
// reservation reaches the signer. Recovery uses the journal's evidence methods.
import {check} from '../packages/agents/b2z/common.mjs';

// Use the trusted launcher's authenticated Ledger and Index. A fresh read
// precedes the synchronous reservation and handoff. Never retry a transfer.
async function sharedFunds(operator,limit){
  const started=performance.now();
  const [balance,fee,page]=await Promise.all([
    operator.ledger.balance(operator.account),operator.ledger.fee(),
    operator.index.get_account_identifier_transactions({
      account_identifier:operator.account,start:[],max_results:limit})
  ]);
  check(performance.now()-started<15000,'STALE_FUNDING_BALANCE');
  check(typeof balance==='bigint'&&balance>=0n&&balance===page.Ok?.balance,'FUNDING_BALANCE');
  const rows=page.Ok.transactions;
  check(typeof rows[0]?.id==='bigint','FUNDING_HISTORY');
  return {balance,fee,rows};
}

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

export async function allocatePlayer(executor,operator,player,existing,amount,fee,preflight){
  check(operator.account===executor.campaign.distribution_account,'DISTRIBUTION_SOURCE');
  const recipient=executor.campaign.players.find(p=>p.alias===player);
  check(recipient,'ALLOCATION_FIELDS');
  const started=performance.now();
  const [opening,cash]=await Promise.all([
    operator.ledger.balance(recipient.account_identifier),
    (amount>0n||preflight)?sharedFunds(operator,1n):null
  ]);
  check(performance.now()-started<15000&&opening===existing,'ALLOCATION_BALANCE');
  if(amount>0n){
    check(cash.fee===fee,'FUNDING_FEE');
    const remaining=BigInt(executor.campaign.total_max_e8s)-executor.totals().earmarked_e8s;
    check(cash.balance>=remaining-existing&&cash.balance>=amount+fee,'DISTRIBUTION_SOLVENCY');
  }
  const {id,plan}=executor.reserveAllocation(player,existing,amount,fee,cash && {
    ...preflight,walletBalance:cash.balance,walletHead:cash.rows[0].id
  });
  if(!plan.amount)return null;
  const row=await transferOnce(operator,plan,BigInt('0x'+id.slice(0,16)));
  executor.confirmAllocation(id,row);
  return row.id;
}

export async function fundCanister(journal,operator,preflight){
  check(operator.account===journal.account,'OPERATING_SOURCE');
  const cash=await sharedFunds(operator,1n);
  check(cash.fee===preflight.fee,'FUNDING_FEE');
  const {id,plan}=journal.reserve({...preflight,walletBalance:cash.balance,walletHead:cash.rows[0].id});
  const row=await transferOnce(operator,plan,plan.memo);
  journal.recordTransfer(id,row);
  const creditedCycles=await operator.notifyTopUp(journal.beginNotification(id));
  check(typeof creditedCycles==='bigint'&&creditedCycles>0n,'CMC_NOTIFICATION_UNCONFIRMED');
  const evidence=await operator.reconcileCredit(plan,row.id);
  const after=await sharedFunds(operator,100n);
  journal.settle(id,{...evidence,creditedCycles,walletAfter:after.balance,walletHistory:after.rows});
  return {id,block:row.id,creditedCycles};
}
