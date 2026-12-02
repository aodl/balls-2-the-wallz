# Floating Shout integration and European deployment hold

**Integrated. Production staging blocked at 21:57:07 UTC, 1 December 2026.** Compact Actions still serves the permanent origin. The controller observed ReserveProtection with closed admission and effective speed zero under the existing Adaptive policy. Both canisters also failed their separate cycle floors. Production upload, installation, recovery, funding and installed-candidate UX acceptance were not run.

PR #48 merged normally at `40201cc9b945c6bd8bd096f370fd1096852d5d83` from reviewed master `8783848583520b07f10a613425f2765b242062cf`. The merge and qualified source `181794350e57701d58e6f9771418fe6eee851477` have tree `a813e9f0d032cffda6ee547d21c1818da02c0f30`. Eleven substantive hosted jobs passed. The separate production-inventory job is informational. All 20 immutable release assets were downloaded and rehashed, including both executables and embedded inventories. The release retains the external Shout implementation, practical About hierarchy and existing renderer. [PR #48](https://github.com/aodl/balls-2-the-wallz/pull/48) · [Frozen executables and review gallery](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-floating-shout-2026-12-01)

| Role | Raw Wasm SHA-256 |
| --- | --- |
| Qualified Floating Shout | `6b2c000f56e197c6f6b0d885ed639af5f495233b424f838eba915263c59a774b` |
| Installed Compact Actions and immediate Floating Shout recovery | `b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d` |
| Installed Rules20 backend | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

## Exact-pair disposable result

Use ordinary same-ID raw upgrade in both directions. The clean Compact Actions baseline, installed Floating Shout and restored Compact Actions all had zero allocated stable bytes. Heap stayed at 78,446,592 bytes. The 13-node normal Application fixture used production instruction limits, the full raw inventories and the existing 30-day freezing setting. Seeded at 650B before candidate staging, the first constrained run rejected below admission, rejected again at exactly one cycle short and accepted at the measured boundary on each leg. A separate same-ID run started at the computed pair minimum and completed both legs without additional cycles. The hosted signed-delivery rehearsal also passed the exact pair. [Complete phase measurements](floating-shout-clean-upgrade-peak-2026-12-01.json)

| Measured cycles | Floating Shout upgrade | Compact Actions recovery |
| --- | ---: | ---: |
| Staging, 75 unique chunks | 170,637,132,000 | 170,637,388,000 |
| Estimated freezing while staged | 205,929,406,860 | 205,929,455,910 |
| Temporary install withdrawal including ingress | 300,011,722,000 | 300,011,722,000 |
| Minimum balance immediately before install call | 505,941,128,860 | 505,941,177,910 |
| Single-leg minimum before staging | 676,578,260,860 | 676,578,565,910 |
| Net expenditure including cleanup | 185,685,894,909 | 181,322,709,255 |

The successful pair minimum was **862,264,460,819 cycles**. Measured initial billed memory was 156,220,741 bytes, with estimated freezing of 145,654,016,250 cycles. Staging added 78,643,200 billed chunk bytes. After candidate cleanup billed memory was 156,220,805 bytes and idle burn was 4,855,135,510 cycles/day. Recovery finished at 156,221,125 billed bytes. There was no legacy allocation to reclaim with another reinstall.

Production initially had 156,224,167 billed frontend bytes and estimated freezing of 145,656,642,060 cycles. The pre-upgrade floor accounts for the actual allocation difference of 2,625,810 cycles, the earlier calibrated mainnet gap of 43,592,672 cycles per leg and 87,663,720 cycles of frontend idle consumption over 26 minutes. The calibrated pair requirement of 862,441,935,693 cycles controls over freezing plus 450B. Rounding to the next billion gives **863B**, with 558,064,307 cycles of rounding margin. This result derives from the new clean pair. The earlier legacy-reinstall comparison is retained separately. [Recorded rejection](RULES20_COMPACT_ACTIONS_INSTALL_ATTEMPT_2026-12-01.md) · [Prior clean installation](RULES20_COMPACT_ACTIONS_CLEAN_PRODUCTION_2026-12-01.md)

## Authenticated resource decision

| European target | Settled cycles used for the gate | Required | Deficit |
| --- | ---: | ---: | ---: |
| Frontend `s2jxj-liaaa-aaaas-amynq-cai` | 676,315,188,188 | 863,000,000,000 | 186,684,811,812 |
| Backend `s5ir5-gqaaa-aaaas-amyna-cai`, liquid | 1,140,385,013,847 | 1,262,777,889,800 | 122,392,875,953 |

The backend held 1,205,317,741,377 total cycles, including the 64,932,727,530 freezing estimate. The gate retains 1.250T liquid cycles after a 12,777,889,800-cycle window. The prior production stage-to-settled-closeout took about 16 minutes. The established 26-minute bounded window covers staging, reconciliation and live acceptance. The protected interval in this audit declined at approximately 2.412M cycles/s. For operation with admission open the budget uses the higher 8,190,955 cycles/s measured over a comparable admitted interval. The 1T protection threshold and Full Speed policy were untouched. An early backend storage sample caught a transient reservation. The final controller and signed reads reconcile within the established 1B tolerance. [Comparable settled interval](clean-reinstall-funding-quote-2026-12-01.json) · [Gate, observations, conversion proof and quote](floating-shout-deployment-hold-2026-12-01.json)

Both certified module identities matched authenticated management status. The existing controller principal, lists and management settings matched. Both snapshot lists and stores were empty, with zero billed snapshot or chunk bytes. The maintenance lock was available during the read. Confirmed binding, zero pending inputs and records, idle treasury and unchanged backend heap start supported continuity. Certified paid head 22875 retained cursor 40647923, cumulative receipt of 108100000 e8s and authorization digest `ea088f8172bcb9c122e2c5fe148a433d86045aa94f68a0ac80f7e66d8d542b7a`. Owner binding continuity is supported by the prior binding record and same heap lifetime. Actual owner authentication remains open.

At the 21:57:09 UTC CMC read, the certified rate was **1,459,800,000,000 cycles/ICP**, with a 21:54 UTC market timestamp. The Ledger returned 10,000 e8s per transfer. The spot minimum is **0.21192606 ICP including both fees**. The two mint amounts, rounded upward to a whole e8, are 0.12788383 ICP for the frontend and 0.08384223 ICP for the backend. Allowing the established 30 seconds for each of two sequential confirmations gives an indicative combined debit of **0.21226558 ICP**, including both fees. Refresh all amounts before any separately authorized transfers. Re-entry into healthy Trickle and open admission requires fresh observation before staging. [CMC conversion mechanics](https://docs.internetcomputer.org/references/cycle-costs/)

The next owner decision is whether to authorize the freshly quoted funding. No production candidate recording or installed acceptance result exists for this operation. The immutable candidate gallery remains disposable evidence. Historical integrated audio P09 remains FAIL. The headless delayed-paste failure is separate from the successful full Chromium handoff. Physical keyboard and pinch, device pacing and thermals, listening, ownership colour usability, owner sign-in, remaining platform lifecycle paths and newcomer observation remain open.
