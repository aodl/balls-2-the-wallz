# Compact Actions clean reinstall funding quote

**1 December 2026, 15:34 UTC. Preflight stopped before staging.** Path B
retains the frozen Compact Actions source
`c49ea162456f2d2d01f45f949e5797a4f268b81a` and tree
`93e905e20a009a6a5ac3c62df157b23d768f1137`. The candidate and recovery
bytes rehashed to
`b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d`
and
`b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee`.
The latter still serves the permanent European origin. The backend
certificate matched
`e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d`.
Both authenticated inventories showed zero snapshots, zero snapshot
bytes and no residual staging chunks. The frontend still had
75,890,688 stable bytes. The backend remained in capped Trickle with
open admission and healthy source binding. No funds or code were sent.
[Qualified release and retained failure records](RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md)

| Target | Settled balance | Required cycles | Shortfall | Minimum ICP to mint | Wallet debit including fee |
| --- | ---: | ---: | ---: | ---: | ---: |
| Frontend `s2jxj-liaaa-aaaas-amynq-cai` | 487,465,858,477 | 863,000,000,000 | 375,534,141,523 | 0.25446141 | 0.25456141 |
| Backend `s5ir5-gqaaa-aaaas-amyna-cai` | 1,214,051,330,860 liquid | 1,262,777,889,800 liquid | 48,726,558,940 | 0.03301705 | 0.03311705 |

The executable gate used the authenticated frontend balance and the
backend liquid reading bracketed by settled management observations.
Both certificate-bound subnet observations identified the same
13-node European Application subnet. The frontend model's unrounded
requirement was 862,474,447,953 cycles. This includes the measured
43,592,672-cycle calibration per leg, 2,478,690 cycles for the
observed allocation difference and 122,669,174 cycles of idle
consumption over the full remaining 26-minute installation and
acceptance window. Rounding under the qualified model adds
525,552,047 cycles. The 450B allowance above freezing remains.

Backend liquid cycles declined by 6,741,999,054 over 823.103 seconds
between comparable settled observations with unchanged runtime start
and zero reported treasury credit. The rounded rate of 8,190,955
cycles/s gives a 12,777,889,800-cycle allowance for that same window
above the 1.250T threshold. The executable candidate gate returned 1.
No longer operating runway was added.
[13-node Application tariff](https://docs.internetcomputer.org/references/cycle-costs/)

The CMC certificate and native rate witness verified **1,475,800,000,000
cycles/ICP** for the 15:29 UTC rate, read at 15:34 UTC. The ICP Ledger
queried fee was **0.00010000 ICP** per transfer. The direct DFX
ledger top-up path uses one ICP transfer and CMC notification per
target. The amounts are rounded up to a whole e8s and exclude the
separate ledger fee. The combined wallet debit at the quote is
**0.28767846 ICP**. Recheck balances and the CMC rate before sending.
Backend funding in particular must account for burn since the sample.
Repeat fresh resource and exclusive-maintenance checks before staging.
[DFX top-up implementation](https://github.com/dfinity/sdk/blob/0.31.0/src/dfx/src/commands/ledger/top_up.rs) ·
[CMC reference](https://docs.internetcomputer.org/references/system-canisters/)

## Separately authorized frontend recovery

Candidate installation still requires the qualified backend, healthy
capped Trickle, open admission and the full remaining backend window.
The offline recovery gate requires a certified compatible backend
module, a certified installed candidate with authenticated zero stable
bytes, the frozen compatible recovery, authenticated inventories and
peak frontend affordability. A recovery-only sample can certify the
module without requiring backend game-head or payment-authority queries.
It authorizes no operation. ReserveProtection and low backend liquid
cycles remain in force throughout any separately authorized restoration.
The offline tests check the protected and unavailable-authority cases,
ambiguous and incompatible identities, affordability and chunk binding.
The existing frontend payment-fence regression tests passed without
application changes. If the old module and legacy allocation already
remain intact, reconcile and verify delivery before considering any
cleanup. Production installation and live acceptance remain pending.
[Operator procedure](../../../docs/operations/S14_OPERATOR.md)
