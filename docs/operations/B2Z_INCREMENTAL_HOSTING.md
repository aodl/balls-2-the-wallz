# Incremental certified frontend qualification

The existing embedded Floating Shout executable is the production baseline.
This procedure describes a disposable experiment on the pinned DFINITY
certified-assets store at `beca5e90fb23eb2de017a82c86c669776027606b`.
The paid Rules20 backend is outside this operation.

## HTTP and release layout

The [review patch](../../tools/patches/dfinity-certified-assets-b2z.patch)
adds identity-first, bodyless HEAD certification to the stock tree for B2Z's
public asset routes, successful aliases and the branded wildcard 404. Each
HEAD leaf covers the method, applicable status, content length and response
headers. GET keeps the stock path, representation and range handling. Validate
the complete signed contract through the gateway before accepting a serving
build.

[Release planning](../../tools/frontend_stock_release.mjs) verifies every
input representation before constructing a release. Each content key binds
the MIME policy and the digests of its encoded representations. Immutable
release URLs alias those keys. Module-relative configuration and audio paths,
stylesheet-relative assets and the entry's local dependencies all use the
same release namespace. The root entry and active and previous manifest
addresses switch in the same stock governance batch. Unmodified assets
reuse existing content keys. Rollback switches aliases while retaining both
compatible releases.

Keep the legacy URLs for seven days from first cutover. Keep the immediate
previous version's URLs for at least 24 hours after replacement. If another
release is needed within that window, preserve the still-used URLs in the batch
until they expire. Remove a content key only when the active and retained
manifests and legacy aliases all exclude it. Reclamation makes storage
available for reuse. Observe billed pages separately.

Use controller-only preparation and approval. Independently reproduce the
expected prospective stock state digest and compare it to the proposal before
committing. The rehearsal's intentionally wrong digest, interrupted batch
and stale session checks exercise stock governance. An operational gate still
needs to bind an independently calculated digest to the complete layout and
metadata before any real publication.

## Same-ID bootstrap experiment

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
before taking further action. The normal recovery is an atomic alias rollback
to the immediate compatible stock release. The exact embedded Floating Shout
Wasm is the exceptional off-chain fallback. An ordinary restore of that Wasm
would leave the allocated stable pages billed. Any later clean frontend
reinstall needs separate approval, verification and a calibrated affordability
gate. Retain zero snapshots and clear only the staging owned by the operation.

[DFINITY stock source](https://github.com/dfinity/certified-assets/tree/beca5e90fb23eb2de017a82c86c669776027606b) ·
[Prior full-inventory stock evidence](../../evidence/B2Z/development-programme/RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md)
