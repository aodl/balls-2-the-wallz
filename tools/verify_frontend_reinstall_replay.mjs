/** Independently replay two authenticated, no-input European Rules20 publications. */
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {boundedObservationClient} from '../apps/b2z-observer/bounded-observation.mjs';
import {bindOperationalBurn} from '../apps/b2z-observer/operational-burn.mjs';
import {certifiedSource} from '../apps/b2z-observer/mainnet.mjs';
import {prepareDerivedSegment} from '../apps/b2z-observer/model.mjs';
import {B2zKernel} from '../packages/kernels/b2z/kernel.mjs';
import {certificateVerifier} from '@dtr/timeline-runtime/client/ic-certificate';
import {verifyCertificatePublication, verifyRetainedPredecessor, ArtifactAssembler} from '@dtr/timeline-runtime/client/verification';
import {decodeCanonical} from '@dtr/timeline-runtime/runtime/canonical';

const [output] = process.argv.slice(2);
assert(output,'provide an output JSON file');
const policy = {network:'ic',canister_id:'s5ir5-gqaaa-aaaas-amyna-cai',host:'https://icp-api.io'};
const client = await boundedObservationClient(policy);
const observed = await client.observation();
const verify = certificateVerifier(policy);
const head = await verifyCertificatePublication(observed.publication,observed.certificate,{
  ...policy,now_ns:BigInt(Date.now())*1000000n,max_age_ns:300000000000n,max_future_ns:30000000000n,
},async (certificate,deployment)=>(await bindOperationalBurn(observed.publication,
  observed.operationalBurn,await verify(certificate,deployment))).claim);
const source = await certifiedSource(policy,head);
const chain = [head];
for (let i=0;i<2;i++) {
  const current = chain.at(-1);
  const bytes = await client.publication(Number(current.publication.head.segment_id-1n));
  chain.push(await verifyRetainedPredecessor(bytes,current));
}
async function artifact(ticket,kind) {
  const index = ticket.publication.artifacts.findIndex(item=>item.kind===kind);
  const assembler = new ArtifactAssembler(ticket,kind);
  for (let part=0;part<assembler.descriptor.chunks.length;part++) {
    const segment = Number(ticket.publication.head.segment_id);
    try {
      await assembler.accept(part,await client.chunk(segment,ticket.root_hash,index,part));
    } catch (error) {
      if (ticket!==head) throw error;
      await assembler.accept(part,await client.currentChunk(ticket.root_hash,index,part));
    }
  }
  return Buffer.from(await assembler.finish());
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
let start = await artifact(chain.pop(),'state');
const rows = [];
for (const ticket of chain.reverse()) {
  const publication = ticket.publication;
  assert.equal(Number(publication.head.seal.input_count),0,'this bounded replay requires no-input publications');
  const [end,events,scores] = await Promise.all(['state','events','scores'].map(kind=>artifact(ticket,kind)));
  await prepareDerivedSegment(start,end,events,publication);
  const elapsed = decodeCanonical(events).events.at(-1)?.observed_ns;
  assert.equal(typeof elapsed,'bigint');
  const cursor = B2zKernel.begin(start,[],publication.head.seal);
  for (;;) if (cursor.step(113).complete) break;
  cursor.finalizeElapsed(elapsed);
  const actual = cursor.result();
  for (const [kind,expected] of Object.entries({state:end,events,scores})) {
    assert.deepEqual(Buffer.from(actual[kind]),expected,kind);
  }
  rows.push({segment:publication.head.segment_id,certified_root:ticket.root_hash,
    source_cursor:publication.head.source_to_exclusive,state_sha256:sha(end),
    events_sha256:sha(events),scores_sha256:sha(scores)});
  start = end;
}
await writeFile(output,JSON.stringify({status:'PASS',observed_at:new Date().toISOString(),backend:policy.canister_id,
  source:{network:source.network,index:source.index,ledger:source.ledger},rows},
(_,value)=>typeof value==='bigint'?String(value):value,2)+'\n');
