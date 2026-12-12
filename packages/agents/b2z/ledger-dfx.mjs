/** Restricted ICP route. Private keys stay inside dfx; never exported/read here. */
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {Actor,HttpAgent} from '@icp-sdk/core/agent';
import {accountHistoryActor} from '../../protocol/index-history.mjs';
import {accountIdentifier,canonicalAccount} from '../../../apps/b2z-observer/identity.mjs';
import {check,playerAliases} from './common.mjs';
import {memoCommand,structureAction} from './actions.mjs';
import {decodeReservoirLedgerMemo} from '../../protocol/reservoir.mjs';
import {isDeepStrictEqual} from 'node:util';
import {encodeV6Memo} from '../../protocol/memo-v6.mjs';
import {MAINNET} from './observer.mjs';
const exec=promisify(execFile),nat=s=>BigInt(String(s).replaceAll('_',''));
// Explicit trusted-launch acknowledgement is scoped to each dfx child, never inherited.
export function playerCommandEnvironment(base,root,alias,network,acknowledged=false){
 check(playerAliases.includes(alias),'PLAYER_IDENTITY_ONLY');
 const env={...base,DFX_CONFIG_ROOT:root,DFX_IDENTITY:alias};delete env.DFX_WARNING;delete env.DFX_IDENTITY_PASSPHRASE;
 if(network==='ic'&&acknowledged)env.DFX_WARNING='-mainnet_plaintext_identity';
 return env;
}
// Reconstruct the closed set of game calls from the immutable prepared plan.
export function gameTransfer(plan,policy){
 check(plan.destination===policy.recipient && plan.ledger===policy.ledger,'DESTINATION_BINDING');
 for(const n of [plan.amount_e8s,plan.fee_e8s,plan.created_at_time_ns])
  check(typeof n==='bigint' && n>=0n && n<1n<<64n,'TRANSFER_BOUNDS');
 const structure=structureAction(Object.keys(plan.action)[0]);
 if(structure){
  check(plan.memo_format==='icrc1-text' && policy.recipient===accountIdentifier(policy.canister_id),'TEXT_TRANSFER_BINDING');
  const bytes=Buffer.from(plan.text_memo,'utf8');
  check(bytes.length<=32 && bytes.toString('hex')===plan.memo_hex &&
    isDeepStrictEqual(decodeReservoirLedgerMemo(0n,bytes).command,memoCommand(plan.action)),'TEXT_MEMO_BINDING');
  const blob=Array.from(bytes,n=>n+' : nat8').join('; ');
  const arg=`(record { memo = opt vec { ${blob} }; amount = ${plan.amount_e8s} : nat; fee = opt (${plan.fee_e8s} : nat); from_subaccount = null; to = record { owner = principal "${policy.canister_id}"; subaccount = null }; created_at_time = opt (${plan.created_at_time_ns} : nat64) })`;
  return {arg,method:'icrc1_transfer',did:'icp-delegated-payments.did'};
 }
 check(plan.memo_format===undefined && /^[0-9a-f]{16}$/.test(plan.memo_hex),'MEMO_BOUNDS');
 check(Buffer.from(encodeV6Memo(memoCommand(plan.action))).toString('hex')===plan.memo_hex,'NUMERIC_MEMO_BINDING');
 const memo=BigInt('0x'+plan.memo_hex),to=Array.from(Buffer.from(plan.destination,'hex')).map(n=>n+' : nat8').join('; ');
  const arg=`(record { memo = ${memo} : nat64; amount = record { e8s = ${plan.amount_e8s} : nat64 }; fee = record { e8s = ${plan.fee_e8s} : nat64 }; from_subaccount = null; to = vec { ${to} }; created_at_time = opt record { timestamp_nanos = ${plan.created_at_time_ns} : nat64 } })`;
 return {arg,method:'transfer',did:'icp-game-transfer.did'};
}
export function matchesGameMemo(t,plan){
 if(plan.memo_format==='icrc1-text')
  return t.memo===0n && t.icrc1_memo.length===1 && Buffer.from(t.icrc1_memo[0]).toString('hex')===plan.memo_hex;
 return plan.memo_format===undefined && t.icrc1_memo.length===0 && t.memo===BigInt('0x'+plan.memo_hex);
}
export class DfxGameLedger{
 constructor({policy,players,identityRoot,allowMainnet=false,acknowledgePlaintextMainnet=false}){
  check(policy.network==='ic'||policy.network==='pocketic-local','LEDGER_NETWORK');
  if(policy.network==='ic')check(policy.canister_id===MAINNET.canister_id&&policy.recipient===accountIdentifier(MAINNET.canister_id)&&policy.ledger==='ryjl3-tyaaa-aaaaa-aaaba-cai'&&policy.index==='qhbym-qaaaa-aaaaa-aaafq-cai'&&policy.host==='https://icp-api.io','OFFICIAL_ICP_BINDING');
  else check(['localhost','127.0.0.1'].includes(new URL(policy.host).hostname),'LOCAL_GATEWAY_REQUIRED');
  check(typeof identityRoot==='string'&&identityRoot.startsWith('/home/'),'PRIVATE_PLAYER_STORAGE_REQUIRED');this.policy=Object.freeze({...policy});this.players=new Map(players.map(p=>[p.alias,Object.freeze({...p})]));this.identityRoot=identityRoot;this.liveEnabled=allowMainnet;this.plaintextAcknowledged=allowMainnet&&acknowledgePlaintextMainnet;
 }
 async queryActor(){if(this.agent)return this.agent;this.agent=await HttpAgent.create({host:this.policy.host,...(this.policy.rootKey?{rootKey:this.policy.rootKey}:{}),shouldFetchRootKey:false,shouldSyncTime:false,verifyQuerySignatures:true});return this.agent;}
 async fee(){const agent=await this.queryActor(),actor=Actor.createActor(({IDL})=>IDL.Service({transfer_fee:IDL.Func([IDL.Record({})],[IDL.Record({transfer_fee:IDL.Record({e8s:IDL.Nat64})})],['query'])}),{agent,canisterId:this.policy.ledger});return(await actor.transfer_fee({})).transfer_fee.e8s;}
 async balance(account){canonicalAccount(account);const agent=await this.queryActor(),actor=Actor.createActor(({IDL})=>IDL.Service({account_balance:IDL.Func([IDL.Record({account:IDL.Vec(IDL.Nat8)})],[IDL.Record({e8s:IDL.Nat64})],['query'])}),{agent,canisterId:this.policy.ledger});return(await actor.account_balance({account:Buffer.from(account,'hex')})).e8s;}
 async submit(plan,{canDispatch=()=>false}={}){
  check(this.policy.network!=='ic'||this.liveEnabled,'LIVE_SIGNER_NOT_ENABLED');
  const p=this.players.get(plan.player);check(p&&playerAliases.includes(p.alias),'PLAYER_IDENTITY_ONLY');check(accountIdentifier(p.principal)===plan.account&&p.account_identifier===plan.account,'PLAYER_ACCOUNT_BINDING');check(plan.ledger===this.policy.ledger&&plan.destination===this.policy.recipient,'DESTINATION_BINDING');const {method,arg,did}=gameTransfer(plan,this.policy);
  // The LLM supplies only plan IDs to the executor, never this call's fields.
  const env=playerCommandEnvironment(process.env,this.identityRoot,p.alias,this.policy.network,this.plaintextAcknowledged);
  const principal=(await exec('dfx',['--identity',p.alias,'identity','get-principal'],{env,timeout:15000,maxBuffer:65536})).stdout.trim();check(principal===p.principal,'SIGNER_PRINCIPAL_MISMATCH');
  if(!canDispatch())return{status:'rejected',error:'Cancelled before signing/dispatch'};
  try{const r=await exec('dfx',['--identity',p.alias,'canister','call',this.policy.ledger,method,arg,'--network',this.policy.network==='ic'?'ic':this.policy.host,'--output','json','--candid',fileURLToPath(new URL('../../../interfaces/'+did,import.meta.url))],{env,timeout:60000,maxBuffer:65536});const out=JSON.parse(r.stdout);
   if(out.Ok!==undefined)return{status:'accepted',block_index:nat(out.Ok)};
   const duplicate=out.Err?.TxDuplicate??out.Err?.Duplicate;
   if(duplicate)return{status:'accepted',block_index:nat(duplicate.duplicate_of),duplicate:true};
   if(out.Err)return{status:'rejected',error:out.Err};
   return{status:'ambiguous',reason:'Unexpected Ledger result'};
  }catch{return{status:'ambiguous',reason:'Signed Ledger call failed or timed out; reconcile the original transaction, never replace its timestamp.'};}
 }
 async find(plan){
  const actor=accountHistoryActor(await this.queryActor(),this.policy.index);
  let start=[],scanned=0;const matches=[];
  for(let page=0;page<4;page++){
   const reply=await actor.get_account_identifier_transactions({account_identifier:plan.account,start,max_results:64n});check(reply.Ok,'INDEX_QUERY_FAILED');const rows=reply.Ok.transactions;scanned+=rows.length;
   for(const row of rows){const t=row.transaction,v=t.operation.Transfer;if(v&&v.from===plan.account&&v.to===plan.destination&&v.amount.e8s===BigInt(plan.amount_e8s)&&v.fee.e8s===BigInt(plan.fee_e8s)&&!v.spender.length&&matchesGameMemo(t,plan)&&t.created_at_time[0]?.timestamp_nanos===BigInt(plan.created_at_time_ns))matches.push(row);}
   if(rows.length<64)break;const next=rows.at(-1).id;check(!start.length||next<start[0],'INDEX_PAGINATION');start=[next];
  }
  check(matches.length<=1,'AMBIGUOUS_DUPLICATE_LEDGER_RECORDS');return matches.length?{status:'found',block_index:matches[0].id,record:matches[0],scanned}:{status:'not_found_in_bounded_history',scanned};
 }
}
