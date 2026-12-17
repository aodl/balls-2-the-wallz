/** Replay one already authenticated retained link. No migrations or Ledger inputs. */
import assert from 'node:assert/strict';
import {decodeCanonical} from '@dtr/timeline-runtime/runtime/canonical';
import {prepareCheckpoint,prepareDerivedSegment} from '../../apps/b2z-observer/model.mjs';
import {B2zKernel} from '../../packages/kernels/b2z/kernel.mjs';
import {expireV6} from '../../packages/kernels/b2z/lifecycle-v6.mjs';
import {decodeWorld} from '../../packages/kernels/b2z/world.mjs';

export async function replayNoInput(prior,publication,start,artifacts){
  const {state,events}=artifacts;
  const {seal}=publication.head;
  let actual;
  if(seal===null){
    assert.equal(publication.version,9,'expected a lifecycle checkpoint');
    assert.equal(publication.head.source_to_exclusive,prior.head.source_to_exclusive,'checkpoint source changed');
    await prepareCheckpoint(start,artifacts,publication,prior);
    const {context}=decodeCanonical(events).events[0];
    const checkpoint=expireV6(decodeWorld(start),context.observed_ns,context.fences);
    assert(checkpoint,'no lifecycle work due');
    actual=checkpoint.output;
  }else{
    assert.equal(Number(seal.input_count),0,'this bounded replay requires no-input publications');
    await prepareDerivedSegment(start,state,events,publication);
    const elapsed=decodeCanonical(events).events.at(-1)?.observed_ns;
    assert.equal(typeof elapsed,'bigint');
    const cursor=B2zKernel.begin(start,[],seal);
    while(!cursor.step(113).complete){}
    cursor.finalizeElapsed(elapsed);
    actual=cursor.result();
  }
  for(const kind of ['state','events','scores']){
    assert.deepEqual(Buffer.from(actual[kind]),Buffer.from(artifacts[kind]),kind);
  }
}
