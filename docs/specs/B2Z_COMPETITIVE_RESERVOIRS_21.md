# Rules21 competitive Reservoirs

## Transition from Rules20

Rules21 is a candidate. A module upgrade alone keeps the installed Rules20
world and price. The authenticated zero-time transition from Schema12 to
Schema13 changes the world version and preserves every other world field.
It retains logical time, ordered source position, anchor, Adapter12 payment
envelopes, authority rows, tariff history, scores and excavations. Earlier
publications keep their original bytes and replay under their own identities.

The rules and schema identifiers hash `B2Z_RULES_21` and
`B2Z_STATE_13_COMPETITIVE_RESERVOIRS` respectively. The canonical configuration
extends Rules20 with the version changes, fixed Reservoir price and
`destroy-on-enemy-transfer-1`. A reader must verify the complete identity
and transition manifest before interpreting Schema13. Close payment
preparation across an epoch change and require a new quote.

## Construction, capture and standing

The received construction price is 10,000 e8s per tile, plus the payer's
separate Ledger fee. [The price source](../../config/economics/rules21.json)
feeds both kernels and the observer. The population multiplier still applies
to its other purchases. The site must remain legal when processed.
For three otherwise legal sequential attempts on the same ordinary tile,
9,999 e8s is underfunded, 10,000 e8s builds the Reservoir, and a further
10,000 e8s finds the site occupied. The last payment remains spent.

On a committed enemy capture, remove the excavation from every affected
tile whose nonzero owner changes to a different nonzero owner, including
detached fragments. The new owner receives ordinary terrain. Keep
excavations through neutralisation, claims of neutral land and same-owner
reassignment. Preserve occupancy on rebounds and unsuccessful captures.
Apply the change at commit, never in a partial capture search. Canonicalise
the result using the [compact encoding](B2Z_COMPACT_RESERVOIRS_19.md),
including transitions in either direction across its range-count threshold.

Rank accounts by their current count of owned excavated tiles. An enemy
capture reduces the former owner's holding without increasing the captor's
Reservoir count. Shared rank and connected components follow the
[human experience contract](B2Z_HUMAN_EXPERIENCE.md#rules21-candidate--competitive-progress-and-arena-history).
Ranking has no financial effect.

## Activation and recovery

Use the existing [operator procedure](../operations/S14_OPERATOR.md) with
the exact compatible frontend and backend artifacts qualified for this
transition. Verify that both the active frontend and its recovery artifact
support both epochs before durable preparation. Retain the old client
leases and all original paid history. Reconcile outstanding player plans
and hold new submissions.

| Boundary | Required evidence and recovery |
| --- | --- |
| Before preparation | Upgrade and recover the exact incumbent on the disposable predecessor. Require unchanged publication and world. |
| After `prepare_rules21_transition` | The durable transition record uses version 18. Recover only with a build that reads this record and preserves the paused drain. Confirm the official Ledger cutoff, Index drain, source continuity and ready state via `rules21_transition_status`. |
| Commit | Supply the exact drained predecessor manifest to `commit_rules21_transition`. Verify unchanged logical time and source cursor, migrated world equality and the new authenticated identity. Resolve uncertain responses from actual state before taking further action. |
| After commit | Preserve Schema13 and all subsequent payments. Require compatible recovery with unchanged publication, retained bytes and world. Reconcile receipts and independently replay advancing publications before opening the runner. |

The installed rehearsal in `tools/verify_rules20_installed.py` uses
`--case rules21_reservoir_epoch` with a distinct `--recovery` module.
Rejection by the Rules20 decoder is a disposable negative test. Never
exercise that downgrade on the paid game or recreate the paid world.
