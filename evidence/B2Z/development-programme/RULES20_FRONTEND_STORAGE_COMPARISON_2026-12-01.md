# European frontend delivery and storage comparison

**1 December 2026.** This study compares the frozen Compact Actions raw
upgrade, a clean same-ID Compact Actions reinstall and two disposable
incremental hosting prototypes. Compact Actions remains integrated and
qualified for the existing delivery model. The previous failed production
attempt and reserve hold remain historical records. Production observations
were read-only. [Machine-readable measurements](frontend-storage-comparison-2026-12-01.json) [Peak study and original failure records](RULES20_FRONTEND_DEPLOYMENT_ECONOMICS_2026-12-01.md) · [Published audit, PR #43](https://github.com/aodl/balls-2-the-wallz/pull/43) · [Exact frozen release](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01)

## Stable-memory provenance

The 20 November production migration went from the DFX asset canister to
the embedded frontend by **upgrade**. The published DFX 0.31.0
`assetstorage.wasm.gz` is 465,172 bytes and its compressed SHA-256 equals
the historical installed hash
`04e565b3425fe7510ee16b02adcfe3f01abc9a2725c82a21cb08969241debd62`.
Its pre-upgrade hook serializes the legacy assets and administration data
to stable memory. The embedded module's initializer and post-upgrade hook
build the HTTP certification tree from the compiled public directory.
Its Candid service exposes HTTP only. The old website and permission data
therefore have no application consumer under the installed frontend. The
historical snapshot record hashes the old Wasm and heap. This investigation
did not download or interpret production stable memory.
[Migration record](../rules13-context-structures/embedded-frontend/production/REPORT.md) ·
[DFX exact delivery bytes](https://github.com/dfinity/sdk/blob/0.31.0/src/distributed/assetstorage.wasm.gz) ·
[DFX upgrade hook](https://github.com/dfinity/sdk/blob/0.31.0/src/canisters/frontend/ic-frontend-canister/src/lib.rs) ·
[DFX stable serialization](https://github.com/dfinity/sdk/blob/0.31.0/src/canisters/frontend/ic-frontend-canister/src/state.rs) ·
[Embedded frontend source](../../../canisters/frontend/src/lib.rs)

A disposable run installed the exact historical DFX Wasm, populated it
with 76,448,876 bytes of the frozen Field Guide follow-up inventory, and
verified that its stable allocation was zero while serving those assets.
Upgrading to the exact embedded Field Guide follow-up produced
**76,546,048 stable bytes**, with the same local ID and exact index bytes.
The seed was the current frozen public content, so the result reproduces
the serialization mechanism rather than reconstructing the historical
payload. Together with the production migration record, the evidence
attributes the live allocation to the retired asset store.

The separate disposable fixture wrote a sentinel at the end of exactly
**1,158 pages (75,890,688 bytes)** in its legacy pre-upgrade hook. The
exact installed Field Guide follow-up Wasm inherited all pages. An upgrade
that zeroed the sentinel retained all pages. A clean same-ID reinstall
of the exact Compact Actions Wasm dropped the allocation to zero. The
immediate raw Field Guide recovery also kept stable memory at zero.
Controller and tested management settings were equal before and after.
A deliberately trapping reinstall left the previous Wasm, stable
allocation, settings and exact current index bytes intact. Both real
reinstall and raw recovery passed the direct payload, CSP and routing
sweeps of 92 assets, 99 GET representations, 92 HEAD checks and 28
routes. The local signature adapter did not obtain a usable
certified-data leaf from this fixture, including from the frozen
previous Wasm, so this run does not qualify the signed gateway path.
The billed allocation is a page count. Removing the logical references
or zeroing all stored data cannot shrink it with the available stable
memory interface. [IC stable memory specification](https://docs.internetcomputer.org/references/ic-interface-spec/#system-api-stable-memory)

| Same-ID path | Stable bytes | End memory | Idle cycles/day | Estimated 30-day freezing |
| --- | ---: | ---: | ---: | ---: |
| Embedded Field Guide follow-up with legacy allocation | 75,890,688 | 232,107,909 B | 6.794B | 203.817B |
| Exact Compact Actions after clean reinstall | 0 | 156,221,125 B | 4.855B | 145.654B |
| Exact immediate Field Guide recovery after reinstall | 0 | 156,217,605 B | 4.855B | 145.652B |

Removing the allocation saves **1.939B cycles/day** and **58.166B** of
estimated freezing at the current tariff. It does not refund prior usage
or yield cycles to the liquid balance. Both canister principals, the
permanent player origin and the backend binding are external to the
legacy asset store. The production reset remains a separate authorization
decision. Disposable tests prove the listed settings and HTTP checks.
Production owner Internet Identity authentication remains unobserved.

## Embedded frontend peak and enforceable preflight

The approved raw/raw pair admitted at **920.423B** in the matched
disposable. The 300.012B observed install-call withdrawal includes
approximately 300B of temporary instruction prepayment and ingress.
Candidate installation used 15.047B net after that withdrawal. The
full candidate and recovery legs consumed **185.686B** and **181.314B**
including staging and cleanup. The starting balance must cover remaining
recovery peak after the first debit. It does not represent the sum of
two simultaneous execution reservations.

Two 43,592,672-cycle observed calibration margins and a **0.123B**
26-minute frontend idle allowance raise the modeled requirement to
**920.633B**. Rounding to **921B** leaves about **0.367B** of spare margin
above that estimate. A longer window, changed subnet tariff, retained
snapshots or different stable memory requires a new calculation. The
450B allowance above freezing continues as a separate floor. The
operator procedure now requires the offline executable gate before
upload and again against the authenticated exact staged chunk inventory
before install. The operations runbook continues to require zero
on-chain snapshots and zero residual staging chunks, with the exact
off-chain executables retained. [Operator procedure](../../../docs/operations/S14_OPERATOR.md#resource-requirements-by-operation) · [Executable budget](../../../tools/frontend_deployment_budget.py)

## Incremental hosting on a disposable 13-node Application subnet

The exact Compact Actions inventory contains 92 assets, 99
representations and **76,452,692 payload bytes**. The 77,761,319-byte
embedded Wasm contains **74,078,792 bytes of FLAC**, 91,023 bytes of
other media, 1,780,922 bytes of other identity content, 501,955 bytes
of separately stored gzip encodings, 1,181,993 bytes of code and
126,634 bytes of other Wasm material. The only changed paths in each
of the two recent UI releases were app, index and stylesheet, in both
encodings. The Field Guide follow-up changed **1,843,887 bytes** and
Compact Actions **1,847,703 bytes**. Routine uploads in the incremental
prototypes only include changed content. All measurements use actual
ingress on an owned disposable PocketIC instance with the production
instruction configuration. [Frozen input measurements](frontend-deployment-economics-2026-12-01.json)

### Stock DFINITY certified-assets 1.0.0

Pinned commit `beca5e90fb23eb2de017a82c86c669776027606b`, delivered SHA-256
`1b518cfbaec12ff9873151472b8a009182cdd14e4b3517b9fd5048b598fd5ab1`.
Empty code install cost **5.161B**. Full Field Guide follow-up seed
(76,448,876 bytes) cost **156.070B**. The exact Compact Actions delta cost
**3.907B**, the largest FLAC (1,664,812 bytes) added under a new URL cost
**3.461B**, and re-uploading the previous UI cost **3.892B**. Routine UI
bytes excluded all audio. Controller governance rejected the unrelated
principal. Wrong publication hash left existing content visible. An
interrupted session was discarded and its stale upload was rejected.
The gateway would still need a versioned HTML entry point for old clients.
A cached unversioned HTML document continues to name mutable scripts.

The clean same-ID migration experiment served an empty site's **404**
before its initial seed. Stock HEAD returned the stylesheet body
(48,112 bytes) and a missing route returned a nine-byte unbranded
404. These are contract failures independent of the funding result.
After the stock experiment, a same-ID upgrade to exact raw Field Guide
recovered the site but inherited **95,485,952 stable bytes**. The stock
seed itself finished with 91,291,648 stable bytes and 82,051,072 heap
bytes. At the Compact Actions commit it billed 175,876,524 bytes
overall, 5.357B idle cycles/day and 160.719B estimated freezing.
Staging the seed reached 314.640B in spent cycles plus freezing.
The corresponding UI, media addition and prior UI recovery estimates
were 164.575B, 164.160B and 166.176B. These phase estimates omit
transient reservations inside asset update messages. The exact raw
fallback alone needed 693.245B in the measured install-phase projection.
[Official implementation](https://github.com/dfinity/certified-assets/tree/beca5e90fb23eb2de017a82c86c669776027606b)

### B2Z router adaptation

The disposable 1,389,740-byte prototype reuses the B2Z certification router.
It uses a controller-authorized batch, expected predecessor and manifest hashes,
a content-addressed chunk store and an atomic current/previous release swap.
Code migration cost **7.917B**, full seed **184.870B**, and the exact
1,847,703-byte Compact Actions delta **15.452B**, with **zero** audio bytes
in the delta. The full seed's staging plus freezing reached **321.726B**
before the publish call. After the full update, the canister billed
**429,549,450 bytes**, including **352,256,000 heap** and the inherited
**75,890,688 stable bytes**. Idle cost was **11.838B/day** with
**355.144B** estimated freezing. The content store retained **78,296,579**
payload bytes across two releases. The certified router and its working
allocations accounted for much of the additional heap even though
unchanged media was stored only once in the content-addressed index.

The full exact Compact Actions round checked **92 assets**, **99 GET
representations**, **92 HEADs** and **28 routes** for payload and HTTP
semantics, including security headers. The direct PocketIC query exposed
an empty certified-data leaf in the proof run. Full signed-root and
composed-root acceptance of this prototype remains open. The fixture
ran out of host disk space during the subsequent multi-release full
inventory exercise. A separate seven-asset fixture used the exact UI
bytes and two original FLACs to complete the cached-client and recovery
experiments without claiming full-inventory resource parity.

The smaller fixture retained both old and new content-addressed URLs
through a commit. Rewritten HTML requested its own version's app, style
and developer script. This checks the transition between two already
versioned releases. HTML obtained before versioning still needs a
defined compatibility plan. A wrong manifest hash left the old site
visible, an interrupted batch was discarded, and a late upload to it
was rejected. The manifest swap restored the previous release for
**1.625B**, without an asset upload. Repurposing an existing FLAC used
zero upload bytes and cost **1.295B**. Adding a distinct FLAC byte
representation with unchanged audio frames uploaded 1,664,820 bytes
and cost **5.263B**. These media and pointer results are subset
measurements. Exact raw fallback on the same subset fixture cost
**181.317B** with a **651.039B** install-phase projection.

The prototype's release store is heap-only, and an upgrade into the
prototype returned HTTP **500** before initial seeding. It does not
qualify as a durable or gap-free replacement. A successor needs a
stable, recoverable manifest, content-addressed versions that cannot
be reassigned, bounded retention for cached clients and a continuity
bridge. Avoid long-lived router copies of large bytes. Keep the
existing request certification and HTTP policy for a production
successor, whether provided by a pinned upstream component or an
isolated adaptation.

## A, B and C

| Path | Candidate operation net | Recovery cost | Frontend peak budget or comparison |
| --- | ---: | ---: | --- |
| A. Frozen raw via ordinary upgrade | 185.686B | 181.314B exact raw | **921B** corrected starting gate |
| B. Clean same-ID reinstall using the exact frozen candidate | 185.689B | 181.317B exact raw upgrade | **863B** completed in the bounded disposable test with no funding between legs |
| C. Stock incremental, measured seed then Compact Actions | 165.138B | 3.892B by previous UI re-upload, or 185.681B exact raw fallback | About 858.4B projected when reserving exact raw fallback, stock HTTP and seeding continuity block deployment |
| C. B2Z router adaptation | 208.239B | 1.625B pointer swap in subset | About 1.094T projected with exact raw fallback after the full update, full path not rehearsed |

The B calculation uses **734.743B** peak at candidate admission and
**185.689B + 676.573B = 862.262B** for the second leg. This allows the
recovery stage to use the reduced allocation only after the reinstall
has completed. The funded disposable pair began at 863B, finished
with 495.993B, and incurred no additional allocations, snapshots or
chunk retention between legs. Current production funding and acceptance
are separate. A failed reinstall can leave the currently installed compatible recovery
intact, as the trap test did. Verify its certificate and inventory before
doing anything further. A recovery upload while the old allocation is
still present has its own higher peak.

Break-even is computed from net cycles. Against a routine **185.686B**
embedded release, stock's **3.907B** UI delta saves about **181.780B**
per later update. The measured **165.138B** migration already includes
delivery of Compact Actions and is about **20.548B** less than A before
a continuity bridge. A bridge costing another **185.686B** shifts
break-even to the **first later** similar release (second release
including Compact Actions). The stock numbers exclude engineering
and future storage. They do not discount safety failures into a cost
benefit. The adaptation's measured migration cost is **22.553B** above A.
At its **15.452B** full-inventory routine delta, direct transport savings
cover that difference on the first comparable later update. However,
its measured idle rate is **6.983B/day** higher than B, enough to
offset one avoided update after about 24 days. A durable redesign needs
a new cost measurement. B gets a recurring storage saving immediately
with almost the same net debit as A. [Raw rehearsal](RULES20_FRONTEND_DEPLOYMENT_ECONOMICS_2026-12-01.md#measured-constrained-balances)

## Read-only observation and recommendation

At **14:53:13.489 UTC**, settled, certificate-bound observations reported
**487.662B** frontend cycles and **1,233.349B** backend liquid cycles.
Both installed hashes matched their pins. The 14:35 authenticated audit
found zero retained snapshots and empty chunk stores on both canisters.
Source binding was healthy, no pending records were reported, and capped
Trickle with open admission continued.

| Requirement | Current reading | Shortfall |
| --- | ---: | ---: |
| A, approved raw 921B gate | 487.662B frontend | **433.338B** |
| B, 863B measured disposable comparison | 487.662B frontend | **375.338B** against the comparison balance |
| Backend, 1.250T plus 12.239B bounded 26-minute allowance | 1,233.349B liquid | **28.891B** |

The backend allowance uses the highest retained comparable settled
decline, **7,845,641 cycles/s**, over the 26-minute acceptance window.
The backend requirement applies separately to either candidate path.
The executable A gate returned exit 1 on the latest observations.
No expenditure or operating change was made in response.

**Prepare B for a separate release decision.** It combines the frozen
application improvement with the recurring storage saving and reduces the
post-candidate recovery peak. Keep A as the state-preserving fallback
if the reinstall qualification encounters a retained frontend dependency
or the owner does not authorize a reinstall. C needs a complete successor
qualification. The stock implementation's known HTTP gaps alone prevent
direct adoption, and a transition must keep the existing application
available until an exact complete release can take over. Neither the
stock empty interval nor a prototype recovery claim can replace that
proof.

1. Retain and reverify both frozen Wasms and certified inventories.
   Check the complete frontend interface, public asset provenance,
   management permissions, origin and independent Rules20 backend binding.
   Treat legacy asset administration as historical and document the
   absence of any consumer of the old storage.
2. Complete the same-ID disposable delivery and recovery envelope for
   the combined clean reinstall before requesting owner authorization.
   Require full certified HTTP coverage and compositional identity,
   exact input payment bytes, browser reload/history, account and Guide,
   CSP/origin/Internet Identity configuration, and authenticated
   independent Rules20 replay. Simulate recovery before and after a
   failed reinstall while measuring settled peaks. Keep device/owner
   paths separately marked until observed.
3. Obtain a separate decision with fresh authenticated resource
   readings. Preserve both cycle floors and enforce peak affordability
   for the exact chosen branch. Verify zero snapshot bytes and empty
   chunk stores at preflight and closeout. Production deployment,
   funding and management changes remain outside this investigation.

## Reproduction

Use the immutable Compact Actions bundle and the frozen public observer
inputs for that release and Field Guide follow-up. The asset preparation
helper verifies each identity and gzip representation against its frozen
inventory. The isolated crate generator copies the existing certification
router and builds with the pinned dependency lock. Run the comparison
scenarios serially to leave disk space for each disposable replica's
Wasm cache and memory checkpoints.

```sh
python3.11 -B tools/prepare_frontend_comparison_assets.py \
  --bundle "$bundle" --recovery-source "$guide_public" \
  --candidate-source "$compact_public" --output "$work"
python3.11 -B tools/prepare_frontend_incremental_prototype.py \
  "$work/policy.json" "$work/prototype"
python3.11 -B tools/rehearse_frontend_comparison.py reinstall-boundary \
  --pocket-ic "$pocket_ic" --bundle "$bundle" --work "$work"
python3.11 -B tools/test_frontend_deployment_budget.py
```

The comparison runner also accepts `legacy`, `official-migration`,
`incremental` and `incremental-subset` with the respective Wasm supplied via `--payload`. The
measurements identify complete and incomplete checks separately.
