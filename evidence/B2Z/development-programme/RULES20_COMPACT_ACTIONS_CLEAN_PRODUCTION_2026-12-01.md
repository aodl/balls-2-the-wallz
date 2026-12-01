# Compact Actions clean production reinstall

**1 December 2026, 17:11 UTC.** Compact Actions is installed on the
[permanent European frontend](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/)
for controlled owner review. Both executable gates passed before the
chunked same-ID reinstall. The full obsolete stable allocation was reclaimed.
The Rules20 backend retained its existing module, heap lifetime and capped
Trickle configuration. No gameplay payments were submitted.
[Clean reinstall qualification](RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md) ·
[Frozen executables](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01)

| Role | Canister | Raw Wasm SHA-256 |
| --- | --- | --- |
| Installed frontend | `s2jxj-liaaa-aaaas-amynq-cai` | `b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d` |
| Exact immediate frontend recovery | same principal | `b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee` |
| Unchanged Rules20 backend | `s5ir5-gqaaa-aaaas-amyna-cai` | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

Qualification source `c49ea162456f2d2d01f45f949e5797a4f268b81a`, tree
`93e905e20a009a6a5ac3c62df157b23d768f1137`, integrated through PR #40.
The frontend and backend controller lists and checked management
settings matched the authenticated preflight. The fixed origin and
Internet Identity derivation origin remain the same. Owner authentication
is an outstanding direct test.

## Funding and resource accounting

Actual wallet debit was **0.31769544 ICP**, including four Ledger fees
of 0.00010000 ICP each. The certified conversion rate was
1,479,900,000,000 cycles per ICP. All four CMC notifications completed.

| Target | Ledger blocks | Reported credited cycles |
| --- | --- | ---: |
| Frontend | 40825928, 40825948 | 376,005,696,093 |
| Backend | 40825930, 40825949 | 93,559,825,563 |

The initial top-up pair left the authenticated frontend reading
584,731 cycles short of the rounded gate after the final reads.
The operation halted before staging. A fresh quote covered the remaining
shortfalls and the observed cost of notification and preflight.
The pre-staging gate then passed at **863,003,302,803** frontend cycles.
An inconsistent backend reading stopped the first staged check.
Fresh reconciliation restored a settled reading consistent with the
confirmed top-ups without another transfer. The final staged gate
passed at **692,321,776,095** frontend cycles, with all 75 chunks
matching the frozen candidate and **229,645,753** backend liquid cycles
above the remaining bounded requirement.

The authenticated sampled frontend balance moved from 692,319,836,095
to 392,307,702,095 during the reinstall, a **300,012,134,000-cycle**
withdrawal. At the first authenticated post-cleanup read the frontend
held **677,280,016,540** cycles. The observed total debit from the
passing pre-stage gate was **185,723,286,263 cycles** including staging,
read activity and cleanup. The net difference from the passing staged
gate was **15,041,759,555 cycles**.

The frontend stable allocation fell from **75,890,688 bytes to zero**.
Its billed memory fell to **156,224,167 bytes** and its idle rate to
**4,855,221,402 cycles/day**, reducing the 30-day estimated freezing
requirement to **145,656,642,060 cycles**. Both snapshot inventories and
chunk stores closed empty. The exact compatible recovery remains
available off-chain from the frozen release.

At the settled 17:25:34 UTC observation, the frontend held
**677,225,121,395 cycles** and the backend held **1,320,745,772,046
cycles**. The backend had **1,255,813,044,516 liquid cycles**, a
64,932,727,530-cycle freezing estimate, open admission and the same
source binding and heap start. No unexpected reservation gap was
observed. The independent frontend recovery gate passed on its
separate storage observation with 223,181,395 cycles of headroom above
its rounded 677B peak requirement. This margin is time-specific.
Recovery requires a fresh authenticated preflight.
The confirmed wallet balance after the operation was 0.28789527 ICP.

## Acceptance

The installed candidate passed independent certificate verification
and all **92 assets, 99 GET representations, 92 bodyless HEAD
responses and 28 routes**, including exact encoded bytes, CSP, the
branded 404 and rejection of changed response bodies and statuses.

The retained paid anchor 22725 matched byte for byte across the
operation. Publications 22726 and 22727 replayed independently to the
same state, events and scores. The receiving total stayed
108,100,000 e8s, the source frontier stayed 40,647,923 and
the authorization digest was unchanged in that interval. A separate
signed-head replay also passed two no-input segments.

The composed-root agent verified the Rules20 operating record and
rejected altered, missing and wrong-canister proofs. Its mature-burn
assertion did not pass immediately after funding. The authenticated
record identified the short sample as preliminary. This release makes
no claim of a new mature burn estimate.

| Live browser check | Result |
| --- | --- |
| Compact Fire | PASS at 1440 × 900, 390 × 844, 320 × 640 and 320 × 350. The first payment row starts 8 CSS px into the scroll body. Full content fits in 214 px at normal heights. The contracted scroll body is 116 px. The information target is 44 × 44 px. |
| Focus and payment controls | PASS for explicit Cannon Focus, pan and refocus, all four orientations, advancing-head panel stability and native aim-to-pinch. |
| About and manual Copy | PASS in live Fire, Join, all three Build routes, both Move routes and Reorient. Revive was covered in disposable qualification. Current transfer, Back, Escape, focus return and draft preservation passed for Fire. Full Chromium pasted exact recipient, amount and memo in all four viewports, with three multi-row selections at 390 × 844. |
| Account | PASS for declaration and saved instructions on same-origin reload. Grouped and exact score values matched the verified frontier. Expiring a certificate in a browser-only interruption withheld the figures until fresh verification. |
| Ball headings | PASS for an actual moving Ball at both zoom limits, all four camera orientations, viewport corners and controls, offscreen selection and return, visual clipping, multiple selection and native mobile pinch. Stationary and removed Balls were unavailable in this live sample. |

| Restricted builds and Reservoir | PASS for keyboard, pointer and emulated touch reasons, guarded activation, repeated exact-cell Reservoir selection and stable placement. The 1528 × 892 Reservoir body fit its full 214 px of content with a 1160 × 677 backing. |
| Standalone Shout | PASS for Cannon and Diverter Move through the three narrow viewport sizes. The editor stayed in the action workspace and retained the typed value. |
| Payment authority | PASS in a browser-only interruption. Static About remained available, Current transfer disappeared and dedicated Copy became disabled until fresh authority returned. Signed payment submission remains covered by disposable qualification. |
| Speaker startup | PASS for stable bounds, focus, hit target and the native Web Audio startup and mute path. |

The first Reservoir browser probe asserted the old chapter selector. The
first Diverter probe expected a sending account directly on the structure
record. Retests used the current About topic and the verified territory
owner mapping. The authority retest checked that the Copy button was
disabled during the fence. These were corrections to the test probes.

The review package includes live desktop and phone-sized arena captures,
renderer metadata and a normal-speed recording from full zoom. The
desktop adaptive backing measurements differ across releases. The
controlled tactical comparison uses matched camera and software-rendering
settings. The two stills share a 1080 × 675 backing at 1440 × 900 CSS,
a fixed liquid phase and the same structure locations. The certified
heads differ. The darker Cannon caps and softer rims are visible in
SwiftShader. Physical render pacing remains open.

Historical integrated audio P09 remains **FAIL**. The earlier headless
delayed-paste limitation remains recorded separately from full Chromium
external-paste tests. Physical-device pacing, listening, colour usability,
owner authentication, additional lifecycle paths and newcomer
observation remain open. This remains controlled prelaunch acceptance.
[Original reserve hold](RULES20_COMPACT_ACTIONS_PREFLIGHT_2026-12-01.md) ·
[Rejected ordinary upgrade](RULES20_COMPACT_ACTIONS_INSTALL_ATTEMPT_2026-12-01.md)

[Machine-readable acceptance and resource record](compact-actions-clean-production-2026-12-01.json) ·
[Immutable production review](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules20-compact-actions-2026-12-01)
