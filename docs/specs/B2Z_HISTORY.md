# Permanent History and the public-launch gate

A reader must be able to choose a covered period, authenticate its starting
point, run the historical rules in a sandboxed browser and compare exact state,
events, scores, seals and manifests with authenticated commitments. Report
source reconciliation, archive coverage and deterministic agreement separately.
A valid replay of an incomplete input set can still agree with the publisher.

## Start of coverage

Permanent coverage begins at a separately approved public-launch genesis.
There is no pre-launch backfill requirement. Keep the experimental paid world,
financial records, outstanding obligations, unique development evidence and
qualification fixtures intact. This proposal authorizes no reset, reinstall,
payment replay, new infrastructure or dependency change.

The launch procedure must reconcile pending admissions, notifications, refunds
and other liabilities before establishing the cutoff. Identify the network,
deployment, canister and code, initial canonical world and scores, rules,
configuration, schema, adapters, epoch, clock units and logical and elapsed
origins. Bind them and the journal version in an authenticated genesis with
each Ledger identity, receiving account, reconciled prefix commitment, first
eligible absolute position and initial source anchor. Define how in-flight
payments straddling launch are settled. Reject gaps, overlapping ownership of
a payment and any admission below the new floor, including after restart.
Test the last old and first new records and delayed delivery. Retain the old
audit trail independently. An unresolved boundary blocks launch.

## Ownership

[Deterministic Timeline Runtime](https://github.com/aodl/dtr) owns reusable
ordered admission, lossless external-fact framing, journal encoding, interval
commitments, verification, reconstruction and seeking. Exercise the same
interfaces with competitive Life. Keep storage policy, blockchain clients,
scheduling and game semantics outside that core. Develop and qualify any
generic implementation separately in DTR with immutable release provenance.
Consume the reviewed Rust revision and reproducibly packaged JavaScript
artifact through the existing B2Z pins and locks. Never patch the vendor copy
or make a sibling override permanent.

B2Z owns ICP account interpretation, historical memo adapters, game-specific
clock and lifecycle facts, physics, pricing, scoring, migrations, canister
assembly, retention and the public History UI. Preserve runnable versioned
kernels, configurations, decoders, canonical vectors and build provenance.
Use existing DTR seals, epoch transitions and publications. Do not invent an
event feed as a second source of truth.

## Candidate representation to test

* Bind each bounded append-only chunk to its predecessor, genesis, format,
  covered segment range, starting and ending source positions and anchors,
  epoch, time bases, counts and payload digest. Commit the interval and its
  exact ending manifest through authenticated publication. Verify continuity
  and availability of chunk bytes independently. A hash alone cannot restore
  missing bytes. Commit pending inputs, partial chunk position and the game
  checkpoint atomically at existing persistence boundaries. Resume idempotently
  after a lost reply. Seal chunks in batches, with bounded memory and work per
  append. Avoid a second per-tick write or rewriting the archive prefix.
* For each advancing window try unsigned varints for segment ordinal delta and
  exclusive source cursor delta. Repeat the ordinal with delta zero for another
  window in that segment. Include segment count so leading, interior and
  trailing empty spans need no individual admissions. Compare account-row
  counts using an independently available ordered stream and absolute Ledger
  anchors at both ends. Count ignored rows too. Require canonical shortest
  encodings, bounds checks and exact stream exhaustion.
* In the current ICP adapter, each anchor hashes the BTZ-ICP-INDEX-ANCHOR-01
  domain, previous anchor bytes and ascending pairs of big-endian u64 position
  and SHA-256 of the historical Candid TransactionWithId. Every admitted
  window folds separately. Preserve the exact projection including optional
  fields, legacy memo, ICRC memo normalization and ignored records. Prove
  regeneration against original bytes for each adapter. Where impossible,
  retain the minimal missing representation or raw digest and any indispensable
  input fields, with explicit limits on independent verification. Neither a
  global Ledger position nor a final opaque anchor establishes completeness.
* For multiple ordered sources bind a versioned deterministic merge rule,
  stable source identities, tie breaks and per-stream frontiers. If these do
  not determine execution order, preserve the actual interleave, for example
  source runs and counts. Never substitute wall-clock observation order.
* Run-length encode ordinary logical lengths. Preserve zero-time checkpoints,
  pending admissions, migrations and other exceptional transitions explicitly.
  From an exact nanosecond base encode the first delta and signed differences
  of subsequent deltas losslessly. Specify resets and exceptional facts by
  version. Never derive elapsed facts from configured pace or round them.
* Keep compact authenticated commitments separate from larger restart images.
  Compare daily commitments with alternatives. Choose snapshot spacing by
  measured worst-case browser seek time, replay rate, archive availability,
  storage growth and write cost. Authenticate the snapshot and its cursor,
  epoch and pending work before replaying to the requested point. Verify
  through the next commitment and expose gaps. Keep historical trust material
  and plan for verifier and cryptographic migrations.

## Launch qualification

Permanent replay correctness is a release gate. Run shared canonical vectors
and reproducible generated histories in Rust and JavaScript. Retain seeds and
minimized failures. First exercise DTR independently with Life, then the B2Z
adapter and paid-game rules through the same interfaces.

1. Differentially compare uncompressed histories, compressed streams and
   restored replay from genesis and authenticated intermediate snapshots.
   Require exact public outputs and commitments at each boundary under
   arbitrary work partitions, interruption, atomic persistence, lost replies
   and restart. Include zero-time checkpoints, migrations and pending inputs.
2. Generate sparse, empty, large and multi-window batches, ignored records,
   historical memo variants, colliding source times and cross-source orders.
   Reconcile separately to independent Ledger records and the declared
   coverage limits. Test missing, duplicate, conflicting, reordered, truncated,
   noncanonical, overflowing and corrupted data or snapshots. Reject unsafe
   seeks and distinguish gaps from known empty intervals.
3. Test decades and centuries by boundary vectors and long append runs.
   Measure peak memory, incremental writes and growth as history length
   increases. Run sandboxed browser seeks across chunks and epochs, including
   cold startup and populated intervals. Publish exact versions, coverage,
   latency distributions and recovery results before launch.

The current Rust and JS world validators cap time at 1,000,000,000 ticks
(about 31.7 years at one tick/s, 3,169 years at 0.01). Next object IDs use
u32. Review exhaustion by creation rate, rational arithmetic, scores, chunk
lengths, storage capacity, stride-multiplied retention keys and exclusive
cursor addition. Unsigned Unix nanoseconds run out in 2554, signed in 2262.
Use exact integers across wire and browser boundaries, with wider checked
intermediates for differences. Plan authenticated version transitions before
limits are reached, preserving old encodings and avoiding ID reuse or wrap.

## Agent evidence

Keep unique decisions, information actually available to each agent, financial
reservations, transfers, receipts, unresolved liabilities, real browser
observations, defects and failed attempts. Only replace redundant holdings,
trajectories, state or combat events with stable deployment, epoch, manifest,
source range and artifact references after an independent restore proves
complete retained coverage and exact derivation. Never infer presentation or
financial settlement from simulation. Existing evidence remains preserved.

See the [initial measurements](B2Z_HISTORY_MEASUREMENTS.md) for scope and costs.
