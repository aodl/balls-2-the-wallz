# B2Z premium presentation · 29 November 2026

The paid European game still serves Rules20 / Schema12 / Adapter12 with DTR
0.16.0, certified operational burn and capped Trickle. The installed visual
frontend is the immediate compatible recovery target for this candidate.
The source baseline is `ff6ca5d84f0b4e3c977b40cb8ed1f6ae98944caf`. The
frontend-only qualification source is
`16036c3557e2f93c358e5ce02f25b3d77a41e04f`.

## Playback and degraded UI

The old status divided the entire authenticated-head-to-playhead distance by
public supported pace and treated more than ten nominal seconds as a delay.
In production, an ordinary retained lead of 0.59–1.55 ticks consequently
produced 81 `Playback delayed` samples in about 348 seconds across four
head advances while the payment fence remained open. The other four
samples reported pending verification and closed the fence.

The candidate uses the existing buffer target plus one authenticated
publication as the logical envelope. Verified coverage that has already been
admitted can be buffered within this envelope. Excess or not-yet-admitted
coverage can still trigger delay. There is no change to verification
freshness, source health or the payment fence. In 83 samples across roughly
352 seconds and three head advances, the candidate served locally against
genuine mainnet certificates showed 80 healthy `Trickle` samples and three
`Verification delayed` samples. Every verification-delay sample closed
payment preparation. The spinner remained hidden throughout the healthy
buffered samples. An exhaustive 131,072-case before/after comparison of
payment authority flags matched exactly.

| State | Primary presentation |
| --- | --- |
| Fresh healthy Trickle, usable expected coverage | Trickle |
| Fresh healthy Normal, verified progress | Live |
| Excess admitted lag or genuine catch-up | Playback delayed |
| Initial acquisition or coverage exhausted with active Balls | Catching up with on-chain activity… |
| Sustained failed transport | Connection delayed · retrying |
| Stale or pending authenticated authority | Verification delayed |
| Hard integrity failure | Explicit verification error and retry |
| Missing or stale readiness | Copy unavailable |
| Pause, transition or reserve protection | Accurate paused or protection status |
| Empty or dormant world | Waiting for players or No active balls |

A native browser forced to start without WebGL verified the scene externally
and retained Status and Help. The prior 1440 × 900 camera viewport measured
1 × 1 and the Status panel was 151px high. The candidate measured the actual
viewport, opening panels of 427, 427, 350 and 151px at the four standard
sizes. A separate actual WebGL loss and restoration fenced an existing Fire
proposal during loss and restored its exact memo and Copy. No production
payment or write was performed.

## Visual decisions

- Internal seams fade with the projected cell size. Board-anchored ceramic
  relief replaces the screen-centred sweep. Exact atlas ownership boundaries
  remain independently visible, including at similar adjacent hues.
- Small conditional site pins replace repeating translucent tile fills.
  Hover, the selected square and the physical preview carry the action.
- Shared meshes add an authored machined finish on the Cannon collar,
  turret cap and bevels and the Diverter reflecting face. Armour and owner
  accents remain distinct. A bounded shared contact shadow grounds the
  plates. Silhouettes, headings, footprints and picking remain unchanged.
- The Reservoir surface uses a single warped marbling sample in the animated
  tiers with an edge attenuation and a small wall colour response. It keeps
  the original depth, occupancy, connectivity and static treatment. The
  separate dry preview keeps its exact world-space memo cell.
- The Ball retains a white core and actual-motion tails. The selected
  heading guide uses a 2.1 CSS-pixel stroke with a larger conservative
  territory margin and independently checked wings. Edge-only heading
  references remain pointer-transparent and free of labels.
- Graphite instrument surfaces include dark compass faces on the 44px
  controls, quieter panel borders, an off-white foreground and exact
  payment geometry. The Fire scrollports measured 294, 240, 240 and 116px.
  Clipboard, stable status-only layout and the 320px native aim-to-pinch
  regression passed.
- A local manual wallet plan shows a parked site and its physical proposal.
  The existing signed-intent states drive fabrication beams and bounded
  indeterminate feedback. Verified displayed machinery takes precedence.

The first material iteration quieted seams. The second added machined
segmentation and a coordinated liquid/wall response. The concept's much
taller machines, fictional HUD elements and stronger glow were omitted to
retain B2Z's geometry and interaction language. The exact renderer retains
its adaptive backing budgets. It uses derivative filtering for procedural
edges. Native GPU and physical-phone silhouette stability remain open.

## Evidence and release gate

Baseline and candidate fixed desktop art captures use 1440 × 900 CSS,
DPR 0.75 and 1080 × 675 actual backing, with the same pose and fixed
material phase. Mobile and adaptive comparisons are labelled separately.
The representative scene and native interaction journeys use actual
observer code with explicit synthetic fixture data. The mainnet traces
authenticate the existing world with a read-only request fence.

### Matched software rendering

All frame values below are milliseconds. The interleaved fixed-backing
tests used two baseline and two candidate passes, 72 retained frames per
normal draw case and 65 per controlled hybrid case. Adaptive rows used
100 retained frames per version. These samples used Chromium ANGLE SwiftShader.

| Scene and policy | Baseline frame p95 | Candidate frame p95 |
| --- | ---: | ---: |
| Connected Reservoir, fixed backing and ordinary quality selection | 316.7, 216.7 | 499.9, 183.3 |
| Connected Reservoir, fixed backing and reduced motion | 500.1, 183.3 | 216.7, 216.7 |
| Connected Reservoir, fixed backing and controlled hybrid quality | 100.0, 116.7 | 83.4, 83.4 |
| Dense, fixed backing | 516.7, 266.7 | 300.0, 183.4 |
| No water, fixed backing | 433.3, 133.3 | 316.6, 166.7 |
| Connected Reservoir, ordinary adaptive | 233.3 | 100.0 |
| Dense, ordinary adaptive | 233.3 | 116.7 |
| No water, ordinary adaptive | 66.7 | 66.7 |

Both ordinary adaptive variants drew the samples at 1121 × 701. Both fixed
variants drew at 1080 × 675. The hybrid fixture provided the same controlled
60Hz cadence to the quality selector while measuring real elapsed frames.
The hybrid median was 83.3ms in every run. Its p99 was 100.1 and 166.7ms
before and 83.4 and 100.1ms after. Draw CPU p95 was 3.5 and 4.3ms before and
3.0 and 2.4ms after. The connected draw count remained eight, with 480
triangles before and 452 after the shared contact-shadow change. GPU timer
queries were unavailable. The raw evidence includes draw CPU distributions,
water coverage, heap, long tasks, instance uploads and texture counts.

The ordinary fixed-backing connected case downgraded to static under the
observed frame pace. It retained a candidate p99 of 866.6ms in one run.
The repeat was 350.0ms. Even the two unchanged baseline passes showed large
shifts in the dense and no-water cases. The controlled hybrid result supports
the simpler moving liquid treatment. The ordinary high frame-time tail is
still a material limitation requiring a real device pass. Nothing here
establishes the desktop 60fps or physical-phone 30fps targets.

The adaptive 390 × 844 moving-Ball samples both reached a frame p95 of
33.4ms at the retained 0.01 ticks/s presentation. Active manufacturing
p95 was 33.4ms in both baseline passes and 50.0ms and 33.4ms in the
candidate passes. This was a synthetic signed-intent presentation case.
The gallery separately records the same site as an unsubmitted manual
plan, with the beams and bar suppressed.

The native browser network interruption blocked preparation while 0.92
verified ticks remained. The last scene played to zero. The central
spinner then showed the required waiting message. Network recovery restored
fresh Trickle and reopened preparation. No write was attempted. Native muted
speaker activation kept its 44 × 44 rectangle through the first audio
output in both samples. Browser-stream latency was about 1.67 seconds in
each sample. These are measurements from this host and source, with no
matched baseline or physical-speaker inference. The approved audio assets
and mix are identical. Historical P09 remains FAIL and instrumented BFCache
remains BLOCKED.

The supplied handoff ZIP matched its 22-entry SHA-256 manifest. Both PDFs,
all three original concept images and the embedded production captures were
reviewed. The retained original production and comparison galleries matched
the handoff's release pins. The illustrated review's key criticisms were
checked against the fixed-backing integrated scene. In particular, the
bright eligibility field is gone, ordinary square divisions recede,
Cannon trim and the Diverter face read separately, and the quieter compass
leaves the arena as the primary focus. The candidate uses the concept's
material relationships at B2Z's real tactical scale. Stronger cinematic
lighting and physical edge quality remain review questions.

The Chromium grayscale, deuteranopia and protanopia captures screen the
real five-owner palette. The exact boundary system continues to separate
adjacent similar owners. A 320 × 640 forced-colours/reduced-motion journey
retained visible keyboard focus, a 44px compass target and exact Reservoir
clipboard bytes. Hardware, real phone ergonomics, colour-vision and
listening are separate owner assessments.

## Qualification and immutable delivery

The corrected browser colour assertion covers all twelve relative compass
rotations, North focus and available cardinal targets. The earlier hosted
browser failure on source `6e71c00055cf05d1308437e7f4a1a71ea19dbfb0`
retains its original [log and job outcome](https://github.com/aodl/balls-2-the-wallz/actions/runs/46279553808/job/141398409398).
It rejected the previously approved white-face expectation. The corrective
test retains 34px faces, 44px targets and twelve relative orientations.
[Browser run 46281253396](https://github.com/aodl/balls-2-the-wallz/actions/runs/46281253396)
then exposed an Escape assertion that sampled the previous draw. The
revised regression checks the closed logical proposal and its removal on
the next draw. Both fixes are test-only. The review ZIP's earlier source
uses byte-identical frontend inputs. The final source export includes both
test corrections.

All substantive hosted gates passed on `16036c3557e2f93c358e5ce02f25b3d77a41e04f`. [Pull request 31](https://github.com/aodl/balls-2-the-wallz/pull/31) merged that identical tree at `8996b0b20e4ba0fe584c62ff676ccce09c5751d4`.

| Gate | Hosted evidence |
| --- | --- |
| Standard, with installed-IC qualification | [PASS 46283478314](https://github.com/aodl/balls-2-the-wallz/actions/runs/46283478314) |
| Financial, official disposable Ledger/Index and browser Web Locks | [PASS 46283478298](https://github.com/aodl/balls-2-the-wallz/actions/runs/46283478298) |
| Developer/prelaunch, same-ID recovery and 28 named Rules20 installed cases | [PASS 46283478288](https://github.com/aodl/balls-2-the-wallz/actions/runs/46283478288) |

Local JavaScript qualification passed **2161/2161**. Native Chromium
also exercised the exact Fire memo, all four display sizes, Reservoir-only
activation and the transition from world heading to clipped heading to bare
edge reference. The standard workflow's explicitly informational production
inventory job conveys no deployment authority.

| Executable | Raw Wasm SHA-256 |
| --- | --- |
| Premium developer frontend, 92 assets | `1b4ebe59347783f781267c974f6495b5cb3fefc019b8d668dd46791e9c843e04` |
| Immediate same-ID visual recovery | `17245a8549b394485a78a160efdead0433be2baa2bb66cb6e74e9f461e2dae26` |
| Installed Rules20 backend | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

The candidate and recovery inventories have the same 92 paths and Wasm
exports. The changed assets are the application bundle, HTML and CSS.
The browser public-launch build continues to exclude temporary owner speed
controls. The candidate retains DTR 0.16.0 at
`1c7fa8b3bd2c3973a9dc6525b2fe8bb744f21e2e` and its locked package and interface provenance.
The disposable same-ID rehearsal measured **185.597B** installation
cycles and **181.232B** recovery cycles. Separate live-consumer tests verified
the composed and direct certificate roots. The frontend allowance stays **450B**
plus its separately estimated freezing requirement. Every release payload
was downloaded again and verified. [Immutable candidate](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-premium-2026-11-29) ·
[Reviewed gallery, recordings and verified source ZIP](https://github.com/aodl/balls-2-the-wallz/releases/tag/review/europe-rules20-premium-2026-11-29).

## Current production position

At **17:48:42 UTC**, the frontend held **1.599T** total cycles with
**203.741B** estimated freezing and **945.398B** beyond the
450B upgrade and recovery allowance. The backend held **2.468T**
liquid cycles. Its **639.392B/day** observed settled net decline projects
**2.3 days** to ReserveProtection under the same workload. Capped Trickle
continues with healthy source reconciliation. Full Speed is inactive.

The backend held **2.533T** total cycles with **64.933B** estimated freezing.
Its liquid balance met the **2.07T** Full Speed cycle floor. The sampled
decline gives **14.9 hours** conditional time above that floor. Owner
authorization and operating safeguards still apply.

The next installation decision is to review the gallery and check hardware
motion and accessibility. A later authorized frontend upgrade needs fresh
controller and resource preflight. The stable backend, paid world and
permanent origin remain in service.

[Owner device measurement procedure](https://github.com/aodl/balls-2-the-wallz/releases/tag/review/europe-rules20-premium-2026-11-29).
