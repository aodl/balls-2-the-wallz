# Periodic Index wake experiment, 13 December 2026

Keep the separate Index wake. A 60-second reminder can arrange that wake
without first decoding and rewriting the stable root. The wake checks the
lease and persists an outstanding request if busy. Pokes and continuations
still record requests durably. The pending timer counts in status. The
post-upgrade path requests a fresh scan. No change to Index cadence, lease
duration, price, pace, funding or telemetry policy.

## Matched disposable results

These are local PocketIC results with valueless records. The control used
the same runtime sources as protected master at 95390e0f. The comparison
used normal prelaunch-trickle and certified-operational-burn builds. The
production canisters were untouched.

| Build | Protected net cycles in 900 s | Held Index | First tested liquid balance reopening Trickle |
| --- | ---: | --- | ---: |
| Control | 1,663,208,272 | PASS | 1,333,000,000,000 |
| Direct fallback 94e1a607 | 1,264,158,701 | FAIL | Unmeasured |
| Separate wake only when sampling 6db04dba | 1,343,575,875 | PASS | 1,380,000,000,000 |
| Coalesced wake 63fc6889 | 1,538,701,683 | PASS | 1,333,000,000,000 |

The last build saved **7.49%** on this two-Ball protected workload. Both
control and final runs made 15 Index calls with admission closed, zero
advancing checkpoints and 17 matching binary files. This does not estimate
active simulation cost, production savings or a funding requirement.

**Rejected direct fallback.** At phase 17,321 ms an outstanding Index request
coincided with a certified estimate of 1,475,831,859,943 cycles/day at minute
five versus 416,072,833,845 on the control. The reservation release preceded
a stale estimate at minute 15 and a preliminary estimate at minute 60.
The original established-quality assertion failed. The ordinary active check
at phase 47,777 ms had passed, so that check alone misses the problem.

**Rejected sampling-only separation.** Separating the management sample
from the Index request restored the held check but still altered callback
timing. Both test phases stayed closed at 1.34 trillion liquid cycles.
The next tested level was 1.38 trillion. Do not infer a precise threshold
between these observations.

**Coalesced wake.** At 17,321 ms the source cursor held through the delayed
reply. The first two observations were in flight, the third settled, and the
measured rebound was 82,619,360,150 cycles. The held estimates were
400,114,600,656 and 388,945,863,836 cycles/day. The final estimate was
389,458,054,373 against 394,446,710,112 independently settled. All stayed
within the original 5% limit. No reporting tolerance was changed.

## Re-entry and scope

A private copy of the existing Rules20 re-entry assay pinned each measured
module and the same setup probe. It left the production gate and its
incumbent pin intact. A test hook established the initial protected balance.
Only ordinary disposable cycle credits and autonomous callbacks followed
the upgrade to each measured module. Both phases stayed closed at
1,332,000,000,000 and opened at 1,333,000,000,000, after 51 seconds at
phase zero and 23 seconds at phase 28,000 ms. Binding was checked and two
segments advanced. All 16 artifacts across both phases matched the control.
Independent JS replay of segment 7 from segment 6 matched state, events
and scores for each phase. This comparison proves neither production
authenticity nor full historical coverage.

| Local module | SHA-256 |
| --- | --- |
| Control | `d851480559f3d63d146aeaf8eee9333592fe01f0101e364db0b257a6f966fb47` |
| Direct | `a773f138a588d0ebdb4b20d2975d1e50e04cd14f159e8d8b22b0d5d2d2c6de97` |
| Sampling-only | `e8cdac887e29208c439d5bac9e7e2d071a88fe9ad56f4591165c2a4ef3079205` |
| Coalesced | `e1f5303273a28c3ec7f9bc49851bbc63133d02ca5df236f98621577f18fe4b8f` |
| Setup probe | `595ac313122117b3fb633c879171bd772d284cc62c90ae4702f7d0749b502b6d` |

Four uncapped pace assertions failed under the capped feature combination
on both control and experiment. The uncapped tests remain in the default
and developer-speed runs. Capped tests cover the funded tiers, actual
100-second deadline and compute and delivery delays under that cap.
Locked unit suites passed on 63fc6889 with 62 default, 65 developer-speed
and 67 capped telemetry tests.

Preserved unsuccessful harness attempts include duplicate fixture pin
selection, execution from the original harness root, a missing source path
in the scratch checkout and a terminated launcher. The surviving phase-zero
test finished independently. Phase 28,000 ran separately for sampling-only
separation. Both control and coalesced builds completed both phases in one
run per build. The local control differs from hosted Wasm. Exact hosted
qualification and concurrent wake, lifecycle and recovery checks remain
necessary before release.

## Installed wake and recovery checks

The original S14 suite uses public-launch Wasm and a separate uncapped
test-hooks module. All four selected cases passed with those profiles,
including the upstream Ledger and Index, payload-bearing poke and fallback,
upgrade and replay, lag and pagination, overlapping calls and late replies,
and callback-trap recovery. The two controlled lag and overlap cases also
passed on the normal capped candidate.

Two additional attempts applied uncapped deadlines to capped builds.
**Both failed on both the control and candidate.** The upstream pre-upgrade
assertion required publication by second 74. The callback-trap assertion
expected a published payment by second 50. In both cases the correct source
positions had already been admitted. A separate disposable timing diagnostic
recorded these identical observations on both builds.

| Journey | Earlier check | Published positions | First observed publication |
| --- | --- | --- | --- |
| Official disposable Ledger and Index | Cursor 9 at 74 s, zero completed segments | 7, 8 | 102 s |
| Test-hook reply trap followed by fallback | Cursor 101 at 50 s, one queued input | 100 | 100 s |

The distinct capped checks added in c7eb0984 keep the original deadlines
for admission, reject early publication, replay the resulting segment and
require the exact positions once. Both passed on both builds. The capped
upstream case ends after ordinary publication without upgrade. The original
public-launch case still verifies upgrade, certification and replay. The trap
case runs only on the disposable probe. An initial local test invocation
selected zero tests and was rejected. The first scratch timing diagnostic
failed to compile due to an unused untyped vector. Both attempts are
excluded from the pass counts.

For local reproduction use the installed verification command from the
developer-speed workflow with its matching Index fixture and test probe.
Select both cases with `--case capped_index_admission_precedes_publication`
and `--case capped_callback_trap_recovers_through_fallback`. With the fixture
and no explicit case selection the workflow runs the original suite plus
both capped checks. The local wrapper ran both selected checks successfully.
These results leave hosted qualification and production approval gates
separate.
