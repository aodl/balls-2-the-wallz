# Incremental certified frontend qualification

The embedded Floating Shout executable is the historical migration baseline and exceptional recovery.
The migration rehearsal and live serving module use the pinned DFINITY
certified-assets store at `beca5e90fb23eb2de017a82c86c669776027606b`.
The paid Rules20 backend is outside this operation.

## HTTP and release layout

The [review patch](../../tools/patches/dfinity-certified-assets-b2z.patch)
adds identity-first, bodyless HEAD certification to the stock tree for B2Z's
public asset routes, successful aliases and the branded wildcard 404. Each
HEAD leaf covers the method, applicable status, content length and response
headers. GET keeps the stock path, representation and range handling.
Unsupported methods return an empty 405 and a nonempty HEAD returns an
empty 400 before asset resolution. Those errors do not carry a GET witness.
Validate the signed contract through the gateway before accepting a build.

[Release planning](../../tools/frontend_stock_release.mjs) verifies every
input representation before constructing a release. Each content key binds
the MIME policy and the digests of its encoded representations. Immutable
release URLs alias those keys. Module-relative configuration and audio paths,
stylesheet-relative assets and the entry's local dependencies all use the
same release namespace. The root entry and active and previous manifest
addresses switch in the same stock governance batch. Unmodified assets
reuse existing content keys. Rollback switches aliases while retaining both
compatible releases.

Use `nextStockPublication` to plan any post-seed release or rollback.
Verify the target against the production inventory before rollback. The
withdrawn gameplay-composition application is ineligible for activation even
while it is the signed previous manifest. Preserve its cached-client lease.
[Production rollback record](../../evidence/B2Z/development-programme/RULES20_GAMEPLAY_COMPOSITION_PRODUCTION_2026-12-06.md)
Read the certified `/_b2z/retention.json`, active and previous manifests
together at the current certified state. Resolve each named manifest to its
exact reviewed release bytes. The first cutover may initialize retention
only from the verified legacy seed with no previous release. Use fresh
certified UTC for the publication time, and compare both the stock batch's
base and prospective digests to independently reconstructed state before
commit. After an interrupted operation or restart, fetch the state again.

The retention document is itself installed in the atomic governance batch.
The active version and up to two retired versioned clients can coexist with
the seven-day legacy URL window. A replaced version has at least 24 hours
of client retention. When a further publication would evict an unexpired
version, wait for a lease to expire. Rolling back retires the outgoing
version under the same policy. Remove content keys only when the plan's
remaining manifests release their last reference. This makes storage
reusable. Billed stable pages are measured separately.

Use controller-only preparation and approval. The rehearsal independently
reproduces the pinned stock state digest from the full input bytes and checks
both the base and prospective digests before committing. The intentionally
wrong digest, interrupted batch and stale session checks exercise stock
governance. Keep this check in any production publication path.

## Same-ID bootstrap qualification

Build from the verified upstream archive with
`python3 tools/build_stock_b2z_frontend.py ARCHIVE OUTPUT --seed FILE --seed-sha256 DIGEST`.
The pinned lock contains only the production crate graph. The build tool
checks the source archive, applies the reviewed patch, pins Rust 1.96.0 and
records both Wasm digests. It builds the deployment cdylib only so that the
bootstrap seed is never written to an unused library archive. Build in two independent output directories, compare
both raw executables, and remove only rebuildable target directories when
reclaiming disk. The `seed-layout` disposable profile imports the frozen
legacy inventory and records the independently calculated stock state hash.
Neither seed extraction nor the qualification harness accepts a production URL.

At the exact combined application input, use the observer build and
`python3 tools/prepare_stock_frontend_publication.py LEGACY OBSERVER OUTPUT`.
The preparation verifies the retained inventory and application pin.
It shares unchanged files and measures new representations separately.
For cached clients, test the exact cached entry against the later signed
same-ID host and verify its dependency bytes with browser Web Crypto.


1. Seed a disposable stock canister from the exact frozen Floating Shout
   inventory, including all audio. Verify every byte and encoding from the
   release inputs. Finish staging, remove the disposable governance principal
   and verify there are no extra authorised principals.
2. Export only that disposable canister's stable image. Record the seed digest,
   upstream source, exact locks and release inputs. The one-use `b2z-seed`
   build embeds the image. Its upgrade hook requires empty stable allocation,
   copies the seed, and invokes the normal stock post-upgrade rebuild. The
   replica commits this as a single upgrade.
3. Rehearse from the exact embedded Floating Shout executable with zero stable
   bytes. Verify the legacy site immediately after the migration and before
   the new application is approved. Verify the same canister ID and settings,
   signed HTTP behaviour, account and local history continuity, and the
   exact Rules20 binding. Measure total balance, install-time withdrawals,
   settled debit and memory.
4. Publish the panel correction through stock governance, validate both
   legacy and versioned browser dependencies, then perform another CSS update
   and rollback. Upgrade to the small normal serving module to remove the
   seed from the installed executable. Confirm stable storage and manifest
   continuity. Measure this final state separately from the temporary
   bootstrap allocation.

If the bootstrap is rejected, reconcile the module, storage and serving root
before taking further action. Verify the three observations agree before
clearing only the failed operation’s staging. The normal recovery is an atomic alias rollback
to the immediate compatible stock release. The exact embedded Floating Shout
Wasm is the exceptional off-chain fallback. An ordinary restore of that Wasm
would leave the allocated stable pages billed. Any later clean frontend
reinstall needs separate approval, verification and a calibrated affordability
gate. Retain zero snapshots and clear only the staging owned by the operation.

## Resource gate before any future authorised migration

Calculate phase peaks using the
[offline migration calculator](../../tools/frontend_stock_migration_budget.py)
and the exact completed constrained trial. Compare authenticated settled
cycles against the remaining chain and the compatible recovery requirement
before staging. Recheck the staged installation call and expected install
reservation against authenticated chunk inventory and freezing. Include
observed live-minus-rehearsal drift and the bounded acceptance interval.
Reconcile the installed module, storage and certified serving state after
each installer response before proceeding. Repeat these checks for the
normal serving module and any exceptional restore.

The unchanged Rules20 backend must actually be running capped Trickle with
admission open for normal migration. Eligible tier projections are not
driver observations. If reserve protection is active, use the exact Rules20
callback trial to budget its automatic re-entry separately. Subtract no
temporary execution reservation twice from settled liquid cycles. Backend
recovery and temporary Full Speed budgets apply to their own operations.

[DFINITY stock source](https://github.com/dfinity/certified-assets/tree/beca5e90fb23eb2de017a82c86c669776027606b) ·
[Prior full-inventory stock evidence](../../evidence/B2Z/development-programme/RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md)

## Routine publication on the European stock host

1. Hold the maintenance lock. Confirm the exact installed serving module,
   available balance, backend binding, current governance approver, empty
   staging and signed active, previous and retention documents. Validate the
   exact bytes named by each retained manifest.
2. Reproduce the reviewed application and build the next stock plan from the
   certified current state. Compare the current canonical stock digest.
   Verify every release reference. Upload only changed content keys and
   keep unchanged audio and unexpired clients. If both retired slots are
   occupied, wait for a lease to expire. Account for the bounded staging
   interval so a lease cannot expire less than its required period after
   the actual commit.
3. Use `start_sync` and `upload_chunks` for changed representations. Use
   `execute_operations` in the same session to stage the exact
   versioned entry graph, and active, previous and retention aliases.
   Compare the independently reconstructed base and prospective digests
   with the staged response before approval. Have only the configured
   existing governance approver invoke `commit_proposed_state` for that digest. Acknowledge and
   reconcile a failed or ambiguous response before any further write.
4. Verify the installed stock digest, signed delivery, payment-authority
   binding, cached dependencies, and absence of a pending publication.
   For media and other multichunk GETs, verify the exact gateway-assembled
   body and each direct certified 206 response under its own status and
   range. Verify HEAD with its method-bound bodyless witness. Record actual
   credit, settlement, artifact identity, cutover time and retention end.
5. For ordinary application recovery, plan another atomic alias batch back
   to the compatible previous release. Keep the outgoing release under
   the same versioned retention rule. Verify both staged hashes and the
   restored signed entry after commit. Restore the embedded module only
   for a separately reconciled exceptional serving or storage failure.
