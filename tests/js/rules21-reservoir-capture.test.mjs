import test from 'node:test';
import assert from 'node:assert/strict';
import {gunzipSync} from 'node:zlib';
import {decodeDelegatedPayment, encodeDelegatedPayment} from '../../packages/protocol/delegation.mjs';
import {B2zKernel} from '../../packages/kernels/b2z/kernel.mjs';
import {readFileSync} from 'node:fs';
import {sha256} from '@dtr/timeline-runtime/runtime/seal';
import {decodeCanonical, encodeCanonical} from '@dtr/timeline-runtime/runtime/canonical';
import {CaptureJob} from '../../packages/kernels/b2z/capture-v6.mjs';
import {migrateDeflectorWorld} from '../../packages/kernels/b2z/deflectors-v12.mjs';
import {migrateReservoirs, prepareReservoir} from '../../packages/kernels/b2z/reservoirs.mjs';
import {migrateEconomy} from '../../packages/kernels/b2z/economy17.mjs';
import {decodeWorld, encodeWorld, migrateAuthorizationRows, migrateCompactReservoirs,
  migrateDelegation, playerAt, setOwner, migrateCompetitiveReservoirs, RULES20_IDENTITY, RULES21_IDENTITY, RULES21_CONFIG} from '../../packages/kernels/b2z/world.mjs';
import {MAX_COMPACT_RANGES, placeReservoir, removeCapturedReservoirs, reservoirOccupancy,
  reservoirSites, validateReservoirs} from '../../packages/protocol/reservoir.mjs';
import {quoteV6} from '../../apps/b2z-observer/action-quote-v6.mjs';
import {B2zView, snapshot} from '../../apps/b2z-observer/model.mjs';

const fixture = name => JSON.parse(readFileSync(new URL('../fixtures/' + name + '.json', import.meta.url)));
const recipient = decodeWorld(Buffer.from(fixture('b2z-delegation-v18').execution.state, 'hex')).authorization.recipient;
const {cases} = fixture('capture-v6');

for (const name of ['left', 'right', 'both', 'seam', 'unanchored', 'direct', 'fragment']) {
  test('committed Reservoir occupancy and playback across ' + name, () => {
    const {before_hex, target, ball} = cases[name === 'fragment' ? 'unanchored' : name];
    const previous = migrateReservoirs(migrateDeflectorWorld(decodeWorld(Buffer.from(before_hex, 'hex'))));
    const economy = migrateEconomy(previous, previous.playability.elapsed_ns, sha256(encodeWorld(previous)));
    const world = migrateAuthorizationRows(migrateCompactReservoirs(migrateDelegation(economy, recipient)));
    if (name === 'fragment') {
      setOwner(world, 1103, 0);
      setOwner(world, 999103, 3);
      world.cannons[1].cell = 999103;
      world.balls[1].cell = 999103;
      world.balls[1].y0 = 999n * 1024n + 512n;
      world.balls[0].cell = 101;
      world.balls[0].x0 = 103936n;
    }
    const cells = [];
    for (let cell = 0; cell < 3000; cell++) {
      if ((cell === target || playerAt(world, cell)) && !world.cannons.some(c => c.cell === cell)) {
        placeReservoir(world, cell);
        cells.push(cell);
      }
    }
    assert.ok(cells.includes(target));
    for (const version of [12, 13]) {
      const current = structuredClone({...world, version});
      const before = encodeWorld(current);
      const view = new B2zView(current);
      let job = CaptureJob.capture(current, target, ball);
      while (!job.step(current)) {
        assert.deepEqual(encodeWorld(current), before);
        job = CaptureJob.fromState(decodeCanonical(encodeCanonical(job.toState())));
      }
      const event = job.event();
      if (name === 'fragment') {
        assert.equal(event.kind, 'capture');
        for (let cell = 103; cell <= 106; cell++) assert.equal(playerAt(current, cell), 2);
      }
      const retained = cells.filter(cell => version === 12 || event.kind !== 'capture' ||
        !playerAt(world, cell) || !playerAt(current, cell) || playerAt(current, cell) === playerAt(world, cell));
      assert.deepEqual([...reservoirSites(reservoirOccupancy(current))], retained);
      view.apply({...event, time: current.time});
      assert.deepEqual([...view.reservoirs], retained);
      assert.equal(view.reservoirRevision, Number(retained.length !== cells.length));
    }
  });
}

test('a cut splits a range into dense occupancy and a later cut restores sparse encoding', () => {
  const world = {version:13, width:1000, height:1000, cannons:[], deflectors:[],
    reservoir_ranges:Array.from({length:MAX_COMPACT_RANGES}, (_,n) => [n*4,n*4+3])};
  removeCapturedReservoirs(world, [[1,2]]);
  assert.equal(world.reservoir_ranges, undefined);
  validateReservoirs(world);
  removeCapturedReservoirs(world, [[9,1000000],[2,6]]);
  assert.equal(world.version, 13);
  assert.deepEqual(world.reservoir_ranges, [[0,1],[6,7],[8,9]]);
  validateReservoirs(world);
});

test('Rules21 keeps the paid board and charges the new fixed price only after transition', () => {
  const history = gunzipSync(readFileSync(new URL('../fixtures/rules19-paid-world-17529-state.bin.gz', import.meta.url)));
  const old = migrateAuthorizationRows(migrateCompactReservoirs(decodeWorld(history)));
  const world = migrateCompetitiveReservoirs(old);
  assert.deepEqual({...world, version:12}, old);
  assert.equal([...reservoirSites(reservoirOccupancy(world))].length, 4);
  assert.throws(() => migrateCompetitiveReservoirs(world), /PREDECESSOR/);
  assert.throws(() => snapshot(encodeWorld(world), RULES20_IDENTITY), /identity/);
  assert.deepEqual(snapshot(encodeWorld(world), RULES21_IDENTITY), world);
  const account = world.playability.players[0].account;
  let site = 0;
  while (site < 20000 && prepareReservoir(old, account, 10000000n, site).kind !== 'reservoir') site++;
  assert.ok(site < 20000);
  const command = {kind:'reservoir', cell:site};
  const quote = quoteV6(world, RULES21_CONFIG, account, command);
  assert.equal(quote.amount, 10000n);
  assert.equal(quote.memo, 'RESERVOIR ' + site);
  assert.throws(() => quoteV6(world, {...RULES21_CONFIG, reservoir_price_e8s:1n}, account, command));
  const facts = decodeDelegatedPayment(fixture('b2z-delegation-v18').envelope);
  const elapsed = world.playability.elapsed_ns + 1000000000n;
  const inputs = [9999n,10000n,10000n].map((amount, i) => {
    const position = (world.authorization.last_position ?? 0n) + BigInt(i + 1);
    const payload = encodeDelegatedPayment({...facts, from:account, to:world.authorization.recipient,
      spender:null, position, ledger_time_ns:elapsed-100n+BigInt(i), memo:Buffer.from('RESERVOIR ' + site), amount});
    return {position, payload_hex:Buffer.from(payload).toString('hex')};
  });
  function execute(w, identity) {
    const seal = {...identity, logical_start:w.time[0], logical_end:w.time[0]+1n};
    let cursor = B2zKernel.begin(encodeWorld(w), inputs, seal);
    for (let step = 0; !cursor.step(127).complete; step++) {
      assert.ok(step < 20000);
      const image = cursor.snapshot();
      cursor = B2zKernel.restore(image, sha256(image));
    }
    cursor.finalizeElapsed(elapsed);
    return decodeCanonical(cursor.result().events).receipts;
  }
  assert.throws(() => execute(world, RULES20_IDENTITY), /identity/);
  assert.deepEqual(execute(old, RULES20_IDENTITY).map(r => r.reason), Array(3).fill('UNDERFUNDED'));
  const receipts = execute(world, RULES21_IDENTITY);
  assert.deepEqual(receipts.map(r => r.reason), ['UNDERFUNDED', 'ACCEPTED', 'SITE_OCCUPIED']);
  assert.equal(receipts[1].amount_used, 10000n);
  assert.equal(receipts[1].remainder, 0n);
});

test('Rules21 purchase receipts and final outputs match the shared replay vector', () => {
  const vector = fixture('rules21-reservoir');
  const prior = decodeWorld(Buffer.from(fixture('b2z-delegation-v18').execution.state, 'hex'));
  const world = migrateCompetitiveReservoirs(migrateAuthorizationRows(migrateCompactReservoirs(prior)));
  const inputs = vector.inputs.map(row => ({...row, position:BigInt(row.position)}));
  assert.deepEqual(vector.identity, RULES21_IDENTITY);
  const cursor = B2zKernel.begin(encodeWorld(world), inputs, {...vector.identity, logical_start:0n, logical_end:1n});
  for (let step = 0; !cursor.step(127).complete; step++) assert.ok(step < 20000);
  cursor.finalizeElapsed(BigInt(vector.elapsed));
  const output = cursor.result();
  assert.deepEqual(decodeCanonical(output.events).receipts.map(r => r.reason),
    ['UNDERFUNDED', 'ACCEPTED', 'SITE_OCCUPIED']);
  for (const kind of ['state', 'events', 'scores']) assert.equal(sha256(output[kind]), vector[kind]);
});
