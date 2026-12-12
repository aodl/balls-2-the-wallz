import test from 'node:test';
import assert from 'node:assert/strict';
import {activityRows, rememberActivity, activityTarget} from '../../apps/b2z-observer/arena-activity.mjs';
import {accountIdentifier} from '../../apps/b2z-observer/identity.mjs';

const recipient=accountIdentifier('aaaaa-aa'),account=accountIdentifier('2vxsx-fae');
const row=(id,text='FIRE 1 40.45 3|EDGE REVIEW')=>({id,transaction:{
  memo:0n,icrc1_memo:[new TextEncoder().encode(text)],
  operation:{Transfer:{from:account,to:recipient,amount:{e8s:10000n},fee:{e8s:10000n},spender:[]}},
  timestamp:[{timestamp_nanos:123n}],created_at_time:[],
}});
const reference=()=>({cursor:8n,receipts:new Map(),annotations:new Map()});
const project=(rows,context=reference())=>activityRows(rows,recipient,context);
test('bounded receiving-account rows ordered by exact Ledger position and deduplicated',()=>{
  const high=2n**60n;
  const rows=project([row(5n),row(high),row(5n),row(high+1n,'DROT 1 S')]);
  assert.deepEqual(rows.map(r=>r.position),[high+1n,high,5n]);
  assert.deepEqual(rows.map(r=>r.outcome),['Pending at verified head','Pending at verified head','Outcome unknown']);
  assert.equal(rows[0].action,'Turn Diverter #1 S');
  assert.equal(rows[1].shout,undefined);
  assert.throws(()=>project([row(2n),row(2n,'RESERVOIR 2')]),/Conflicting/);
  assert.throws(()=>project(Array(33).fill(row(3n))),/scope/);
});
test('exclude approvals, treasury outflow, self transfers, authorization, malformed memos and unrelated recipients',()=>{
  const outgoing=row(3n),self=row(4n),other=row(5n);
  outgoing.transaction.operation.Transfer.from=recipient;
  outgoing.transaction.operation.Transfer.to=account;
  self.transaction.operation.Transfer.from=recipient;
  other.transaction.operation.Transfer.to=account;
  const setup=row(6n);setup.transaction.icrc1_memo=[Uint8Array.of(0xb2,0xd1,0x80)];
  assert.deepEqual(project([outgoing,self,other,setup,row(7n,'RESERVOIR 7|bad'),row(8n,'not an action'),
    ...['Mint','Approve','Burn'].map(k=>({id:9n,transaction:{operation:{[k]:{}}}}))]),[]);
});
test('an exact receipt controls applied quantity and a matching annotation controls public text',()=>{
  const tx=row(3n),ref=reference(),entry=project([tx])[0];
  const receipt={...entry,status:'partially_applied',actual_quantity:2};
  ref.receipts.set('3',receipt);
  assert.equal(project([tx],ref)[0].shout,undefined);
  ref.annotations.set('3',{version:1,account,position:3n,cry:'EDGE REVIEW'});
  const [partial]=project([tx],ref);
  assert.equal(partial.quantity,2);
  assert.equal(partial.outcome,'Partially applied');
  assert.equal(partial.shout,'EDGE REVIEW');
  receipt.status='applied';
  assert.equal(project([tx],ref)[0].outcome,'Applied');
  receipt.status='rejected';
  const [failed]=project([tx],ref);
  assert.equal(failed.outcome,'Rejected');
  assert.equal(failed.quantity,undefined);
  assert.equal(failed.shout,undefined);
  receipt.transfer.memo='00';
  assert.throws(()=>project([tx],ref),/mismatch/);
});

test('launch and action annotations retire with their exact receipt positions',()=>{
  const session=reference(), launch={version:1,position:3n,account,cry:'First'},
    move={version:1,position:8n,account,cry:'Second'};
  session.receipts.set('3',{});
  session.receipts.set('8',{});
  rememberActivity(session,{events:[{launch_annotation:launch},{action_annotation:move}]});
  assert.deepEqual([...session.annotations.values()],[launch,move]);
  session.receipts.delete('3');
  rememberActivity(session,{events:[]});
  assert.deepEqual([...session.annotations.values()],[move]);
});

test('activity rejects changed source bindings before reaching the Index',async()=>{
  const {activityReader}=await import('../../apps/b2z-observer/mainnet.mjs');
  const p={network:'pocketic-local',canister_id:'backend',ledger:'ledger',index:'index'};
  const source={network:p.network,owner:p.canister_id,ledger:p.ledger,index:p.index};
  const read=activityReader(null,p);
  for(const field of Object.keys(source))
    await assert.rejects(read({...source,[field]:'other'}),/Activity source mismatch/);
});

test('activity navigation requires matching current and displayed ownership and cell',()=>{
 const cannon={account,id:7,cell:0},diverter={owner:1,id:4,cell:5};
 const world={cannons:[cannon],deflectors:[diverter],playability:{players:[{id:1,account}]}};
 const view={cannons:new Map([[7,{...cannon}]]),deflectors:new Map([[4,{...diverter}]]),
   playability:structuredClone(world.playability)};
 const find=fields=>activityTarget({account,status:'applied',...fields},world,view);
 assert.deepEqual(find({cannon:7}),{cell:0,label:'Cannon #7'});
 assert.equal(find({cannon:7,status:'rejected'}),null);
 assert.equal(find({cannon:7,account:recipient}),null);
 view.cannons.get(7).cell=22;
 assert.equal(find({cannon:7}),null);
 cannon.cell=22;
 assert.equal(find({cannon:7}).cell,22);
 world.cannons=[];
 assert.equal(find({cannon:7}),null);
 const build={structure:{id:4}};
 assert.deepEqual(find(build),{cell:5,label:'Diverter #4'});
 view.playability.players[0].account=recipient;
 assert.equal(find(build),null);
 view.playability=world.playability;
 world.deflectors=[];
 assert.equal(find(build),null);
});
