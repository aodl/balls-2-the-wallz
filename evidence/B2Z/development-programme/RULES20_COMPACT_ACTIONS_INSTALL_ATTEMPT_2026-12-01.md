# Compact-actions frontend installation attempt

**Replica rejected installation with IC0207.** Compact actions is integrated
at merge `8b8aeae917713fb2154b5ed8801e1b90dfcf2596` with exact source
`c49ea162456f2d2d01f45f949e5797a4f268b81a` and qualified tree
`93e905e20a009a6a5ac3c62df157b23d768f1137`. The original blocked
preflight remains the record of the earlier policy and balance.
[Original preflight](RULES20_COMPACT_ACTIONS_PREFLIGHT_2026-12-01.md) · [Immutable candidate and recovery](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01)

| Executable | Raw Wasm SHA-256 |
| --- | --- |
| Compact-actions candidate | `b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d` |
| Installed Field Guide follow-up and compatible recovery for compact actions | `b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee` |
| Installed Rules20 backend | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

## Operation-specific resource policy

The installed backend source at `42190e82880bde75cb6517f7fa229fccf077aa8c`
has 1.000T Trickle exit and 1.250T entry thresholds. The temporary Full Speed
policy defines `DEV_RECOVERY_RESERVE` as 1.250T plus 100B and adds a 6B
per-second execution allowance when evaluating an override. The remaining
production reference to this constant reports it through the developer API.
The historical Rules17 backend cutover independently budgeted the same 1.350T
total for re-entry, backend installation, recovery, staging and contingency.
The frontend upgrade targets the embedded HTTP canister and runs its HTTP
initialization hook. The backend continued with its existing heap lifetime,
source, paid state and pacing policy. [Installed pacing source](https://github.com/aodl/balls-2-the-wallz/blob/42190e82880bde75cb6517f7fa229fccf077aa8c/canisters/runtime-lab/src/pace.rs) · [Developer API](https://github.com/aodl/balls-2-the-wallz/blob/42190e82880bde75cb6517f7fa229fccf077aa8c/canisters/runtime-lab/src/dev_speed.rs) · [Rules17 cycle gate](../rules17-daily-economy/CLOSEOUT.md#cycle-gate)

The 26-minute window allowed twice the elapsed time from the previous
same-ID European frontend installation start at 01:10:04 UTC to its
01:23 UTC evidence publication. Two recent settled backend intervals gave
net decline rates of 7,694,607 and 7,758,944 cycles/s, rounded up. The higher
rate allowed **12,103,952,640 cycles** for the bounded window. This used
settled liquid cycles directly and preserved the 1.250T re-entry threshold.
Capped Trickle remained at 0.01 ticks/s with open admission and no Full Speed
window. The scoped controller principal matched both controller lists.
Management settings matched prior observations, both chunk stores were
empty, treasury was idle, and source and journal checks passed.

At **13:21:21.412 UTC** on 1 December, the backend held **1,276,156,781,846**
settled liquid cycles. The required total was **1,262,103,952,640**, leaving
**14,052,829,206** after the allowance. The frontend met the existing
203,819,549,010 estimated freezing requirement plus the 450,000,000,000
installation and recovery allowance, with **4,980,773,724** settled headroom.
The authenticated frontend management observation confirmed
**4,976,889,724** headroom.

## Installation and settled outcome

The exact frozen upgrade attempt began at **13:21:24 UTC**. Staging
completed, then the replica rejected the installation call with
`IC0207`, reporting a shortfall of **75,984,683,718 cycles** at that call.
The failed attempt used 170,688,938,594 cycles in observed net balance
through the rejection sample. The disposable rehearsal's 185.691B net
successful upgrade debit had supported the budget estimate, but the attempt
demonstrated a separate peak mainnet cycle requirement during staging and
installation. The replica's shortfall applies to its recorded attempt state.
[IC install-cycle error reference](https://docs.internetcomputer.org/references/execution-errors/#install-code-not-enough-cycles)

The previously empty frontend chunk store held precisely the 75 SHA-256
chunks of the frozen artifact. The operator rechecked the hashes under the
maintenance lock, cleared that temporary staging store and verified it was
empty at **13:23:21 UTC**. Freezing returned to the earlier estimate.
The backend chunk store was empty. Both canisters remained running with
their original modules, controllers and settings.

| Settled measurement | Before upload, 13:21:21.412 UTC | After rejection, 13:22:27.396 UTC | After cleanup, 13:23:48.058 UTC |
| --- | ---: | ---: | ---: |
| Frontend balance | 658,800,322,734 | 488,111,384,140 | 488,090,482,450 |
| Frontend estimated freezing | 203,819,549,010 | 264,094,939,620 | 203,819,549,010 |
| Frontend margin above freezing and 450B | +4,980,773,724 | −225,983,555,480 | −165,729,066,560 |
| Backend liquid cycles | 1,276,156,781,846 | 1,275,465,770,588 | 1,274,778,550,822 |

The observed frontend window debit including cleanup was **170,709,840,284
cycles**. The upgrade never committed. The final authenticated management
balances were 488,088,538,450 frontend cycles and 1,339,711,278,352 total
backend cycles. No funding, backend mutation, operating change or gameplay
transaction was performed.

## Read-only acceptance and scope

Certified delivery at the permanent origin passed on the still-installed
Field Guide follow-up, covering 92 assets, 99 GET representations, 92 HEAD
checks, 28 routes and CSP. The maintained live agent verified the composed
root and certified burn. Retained publication 22589 matched byte-for-byte,
and independent replay matched state, events and scores for publications
22590 and 22591. The verified source frontier stayed at 40647923, received
value at 108100000 e8s and the authorization hash stayed identical. Source
binding, pending work, treasury, capped Trickle and the backend runtime start
also matched across the attempt.

Compact-actions production acceptance is **NOT RUN** because the candidate
never became installed. The immutable release retains the qualified browser
evidence, matched captures, original delayed-paste failure alongside the
successful retest, and exact compatible recovery. Historical integrated
audio P09 remains FAIL. Physical-device performance, listening, colour
usability, actual owner authentication, additional lifecycle paths and
newcomer comprehension remain open.
