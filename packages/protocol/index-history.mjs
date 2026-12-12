/** Query-only projection shared with the restricted executor's reconciliation. */
import {Actor} from '@icp-sdk/core/agent';
import {IDL} from '@icp-sdk/core/candid';

export function accountHistoryActor(agent, canisterId) {
  const tokens = IDL.Record({e8s:IDL.Nat64});
  const stamp = IDL.Record({timestamp_nanos:IDL.Nat64});
  const operation = IDL.Variant({
    Transfer:IDL.Record({to:IDL.Text,from:IDL.Text,amount:tokens,fee:tokens,spender:IDL.Opt(IDL.Text)}),
    Mint:IDL.Reserved, Burn:IDL.Reserved, Approve:IDL.Reserved,
  });
  const transaction = IDL.Record({
    memo:IDL.Nat64, icrc1_memo:IDL.Opt(IDL.Vec(IDL.Nat8)), operation,
    created_at_time:IDL.Opt(stamp), timestamp:IDL.Opt(stamp),
  });
  const request = IDL.Record({account_identifier:IDL.Text,start:IDL.Opt(IDL.Nat64),max_results:IDL.Nat64});
  const history = IDL.Record({balance:IDL.Nat64,oldest_tx_id:IDL.Opt(IDL.Nat64),
    transactions:IDL.Vec(IDL.Record({id:IDL.Nat64,transaction}))});
  return Actor.createActor(()=>IDL.Service({
    get_account_identifier_transactions:IDL.Func([request],
      [IDL.Variant({Ok:history,Err:IDL.Record({message:IDL.Text})})],['query']),
  }),{agent,canisterId});
}
