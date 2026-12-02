# Floating Shout funded deployment hold

**2 December 2026, 06:41:44 UTC. Staging remains blocked.** Compact Actions still serves the European frontend. Following three completed CMC notifications, the backend held 1,262,744,433,290 settled liquid cycles while its actual driver reported ReserveProtection and closed admission. The frontend held 862,979,718,335 cycles against the 863B peak gate. Both inventories were empty on both canisters. [Machine evidence](floating-shout-funded-hold-2026-12-02.json) · [Original hold](RULES20_FLOATING_SHOUT_DEPLOYMENT_HOLD_2026-12-01.md)

PR #49 merged normally at `1d3030ff14380d873710ca235864eafe3e90825d`. The qualified application remains the exact tree integrated by PR #48 at `40201cc9b945c6bd8bd096f370fd1096852d5d83`. All 14 local gate tests passed. PR #49's first hosted integration attempt failed an unchanged epoch-browser payment amount assertion. The targeted rerun started before merge and was still active during this closeout. The exact frozen application qualification remains tied to PR #48. [Operational PR](https://github.com/aodl/balls-2-the-wallz/pull/49) · [Hosted rerun](https://github.com/aodl/balls-2-the-wallz/actions/runs/46755163645/attempts/2) · [Frozen release and exact recovery](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-floating-shout-2026-12-01)

## Confirmed funding

Both initial deficits and the measured notification/preflight allowance fit inside the funded wallet and 0.28 ICP ceiling before either transfer. The certified CMC rate used for the transfers was 1,458,400,000,000 cycles per ICP. Each ledger fee was 0.00010000 ICP. The settled frontend briefly fell a fraction below its rounded gate. An adjustment covered that measured deficit and its bounded observation allowance. Repeated admission observations later consumed the frontend margin.

| Target and purpose | Ledger block | Mint amount | Credited cycles |
| --- | ---: | ---: | ---: |
| Frontend `s2jxj-liaaa-aaaas-amynq-cai` | 40835969 | 0.12920493 ICP | 188,432,469,912 |
| Backend `s5ir5-gqaaa-aaaas-amyna-cai` | 40835990 | 0.13844126 ICP | 201,902,733,584 |
| Frontend measured adjustment | 40836069 | 0.00002516 ICP | 36,693,344 |

Wallet debit was **0.26797135 ICP including all three fees**. The verified wallet held **0.01992392 ICP**, and **0.01202865 ICP** remained under this operation's ceiling.

## Automatic re-entry did not complete

The settled backend balance briefly exceeded 1.263T. The developer-status query computed an eligible Trickle tier at 0.01 ticks/s from the query-time balance. The actual driver state in `lab_status` remained ReserveProtection with closed admission. Its callback and completed-segment counters stayed flat over the sampled period. Across 90 controller runtime observations, the settled total-to-liquid gap was exactly 64,932,727,530 cycles, matching freezing. An earlier observation had also caught a temporary withdrawal, and was replaced by a reconciled sample. The available history does not identify the triggering callback for the original transition into protection.

Installed Rules20 tests the instantaneous liquid balance inside its timer callback. The compiled hysteresis exits Trickle below 1T and requires 1.25T to re-enter. The 13-node disposable replica probe measured **39,999,839,493 fewer liquid cycles inside a global timer** than in settled query state and **39,994,677,974 fewer inside an update**. The backend timer library dispatches the callback through a self-update. These results are consistent with the observed driver remaining protected despite the read-only eligibility projection. The probe uses a small Wasm32 test module. It does not measure the exact live backend callback's threshold. [Installed pacing](https://github.com/aodl/balls-2-the-wallz/blob/42190e82880bde75cb6517f7fa229fccf077aa8c/canisters/runtime-lab/src/pace.rs) · [IC tariff](https://docs.internetcomputer.org/references/cycle-costs/)

A diagnostic floor of 1.290005T settled liquid cycles models the 1.25T entry requirement plus a normal Wasm32 execution reservation. At the final certified rate of 1,459,500,000,000 cycles per ICP, its backend deficit and the separately failed frontend gate imply approximately **0.01889192 ICP extra including fees**, before additional elapsed time. That exceeds the remaining authority by **0.00686327 ICP**. Establish the exact backend re-entry requirement before another funding decision. No further top-up was sent.

## Read-only continuity

The installed Compact Actions certificate and served bytes verified across 92 assets, 99 GET representations, 92 bodyless HEADs and 28 routes. The certified paid chain replayed Rules20 segments 22872–22875 to identical state, events and scores. Head 22876 independently reproduced the scheduled tariff publication with the same source cursor, received value and authorization digest. Backend heap lifetime and both module hashes matched. The frontend retained zero stable bytes. Candidate installation and live acceptance were not run.

Historical integrated audio P09 remains FAIL. Physical handset keyboard and pinch, device frame pacing and thermals, listening, ownership colour usability, actual owner authentication, remaining lifecycle paths and newcomer observation remain open.
