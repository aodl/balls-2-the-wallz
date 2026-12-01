import assert from 'node:assert/strict';
import { IDL } from '@icp-sdk/core/candid';
import { Actor, HttpAgent, CanisterStatus, Certificate, Cbor, lookup_path, lookupResultToBuffer, reconstruct } from '@icp-sdk/core/agent';
import { Principal } from '@icp-sdk/core/principal';
const cmc='rkp4c-7iaaa-aaaaa-aaaca-cai';
const agent=await HttpAgent.create({host:'https://icp-api.io',shouldFetchRootKey:false,verifyQuerySignatures:true,shouldSyncTime:false,retryTimes:1});
const rate=IDL.Record({timestamp_seconds:IDL.Nat64,xdr_permyriad_per_icp:IDL.Nat64});
const actor=Actor.createActor(({IDL})=>IDL.Service({get_icp_xdr_conversion_rate:IDL.Func([],[IDL.Record({data:rate,hash_tree:IDL.Vec(IDL.Nat8),certificate:IDL.Vec(IDL.Nat8)})],['query'])}),{agent,canisterId:cmc});
const reply=await actor.get_icp_xdr_conversion_rate();
const id=Principal.fromText(cmc);
const certificate=await Certificate.create({certificate:reply.certificate,rootKey:agent.rootKey,canisterId:id});
const entry=lookupResultToBuffer(certificate.lookup_path(['canister',id.toUint8Array(),'certified_data']));
const tree=Cbor.decode(reply.hash_tree);
assert.deepEqual(Buffer.from(entry),Buffer.from(await reconstruct(tree)));
const leaf=lookupResultToBuffer(lookup_path(['ICP_XDR_CONVERSION_RATE'],tree));
const [decoded]=IDL.decode([rate],Uint8Array.from(leaf));
assert.deepEqual(reply.data,decoded);
const ledger='ryjl3-tyaaa-aaaaa-aaaba-cai';
const feeActor=Actor.createActor(({IDL})=>IDL.Service({icrc1_fee:IDL.Func([],[IDL.Nat],['query'])}),
 {agent,canisterId:ledger});
const fee=await feeActor.icrc1_fee();
const targets=['s2jxj-liaaa-aaaas-amynq-cai','s5ir5-gqaaa-aaaas-amyna-cai'];
const subnets=await Promise.all(targets.map(async canister=>{
 const subnet=(await CanisterStatus.request({agent,canisterId:canister,paths:['subnet']})).get('subnet');
 return {canister,id:subnet.subnetId,certified_node_keys:subnet.nodeKeys?.size};
}));
console.log(JSON.stringify({observed_at:new Date().toISOString(),cmc,verified:true,
 market_timestamp:new Date(Number(decoded.timestamp_seconds)*1000).toISOString(),
 xdr_permyriad_per_icp:decoded.xdr_permyriad_per_icp,
 cycles_per_icp:decoded.xdr_permyriad_per_icp*100000000n,
 subnets,ledger,ledger_fee_e8s:fee,
 certificate:Buffer.from(reply.certificate).toString('base64'),hash_tree:Buffer.from(reply.hash_tree).toString('base64')
},(_,v)=>typeof v==='bigint'?String(v):v,2));
