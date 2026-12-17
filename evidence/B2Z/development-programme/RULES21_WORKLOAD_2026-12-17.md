# Rules21 operating measurements, 17 December 2026

A small population and a larger population produced materially different results. Use actual work, callback counts and settled cycle debits to size an experiment. Keep the installed module's costs in funding decisions until live measurements establish a change.

## Modules and method

Both local PocketIC comparisons ran the installed module `35561b147a5f301238143a6e1c11527501c4f53b0ee045ef42925dc6e6e3efa5` and hosted module `9da837034797726e6ad0df02f0c1bdb94d389d57bd52ccbf4171352ffd03d793`. The latter also matches the [protected master artifact](https://github.com/aodl/balls-2-the-wallz/actions/runs/49938404511/artifacts/17065719178) for 962cf9fd47cfdb02b72b65ac1142f20d7d52fca4. Hosted artifacts have finite retention. The local build discrepancy remains open. Use the exact installed incumbent for compatible recovery rehearsals. The hosted test predecessor differs.

Each pair used the same million-cell board, synthetic participants, simulated Ledger and Index, state-preserving transition and automatic re-entry. No new orders arrived during the measured intervals. Compare equal completed gameplay segments. At both endpoints check for a pending scan and any balance rebound over the next five seconds. Subtract total cycles at the end from the starting balance, keeping changes in the freezing requirement separate. This includes incidental system work. Driver instructions only help locate the cost.

| Balls | Segments | Work | Driver calls | Virtual seconds | Total debit in cycles | Reduction |
|---|---:|---:|---:|---:|---:|---:|
| 4 | 48 | 31,589 | 48 → 48 | 4,800 → 4,800 | 37,061,685,284 → 31,982,001,031 | 13.71% |
| 4 | 251 | 164,513 | 251 → 251 | 25,100 → 25,100 | 206,403,163,917 → 176,823,171,559 | 14.33% |
| 12 | 48 | 93,109 | 162 → 96 | 4,914 → 4,849 | 157,851,267,088 → 95,078,740,266 | 39.77% |

The four-Ball rows overlap. For the first 48 segments the larger fixture generated 2.95 times the work. The cycle rate per simulated second rose by a factor of 4.16 on the incumbent and 2.94 on the candidate. Paths, participants and state also differed. These observations cannot isolate a per-Ball price.

## What changed

With four Balls, 26.43 billion of the 29.32 billion saved driver instructions came from simulation steps. Within the proposed module, comparing the first and seventh blocks of 24 segments, total debit grew 8.23% while work fell from 15,852 to 15,782. Both blocks contained 3,092 motion records. End-state size grew from 30,184 to 35,606 bytes. About 72% of instruction growth occurred outside the step. Measure state processing alongside collision workload before attributing that growth to a specific cause.

With twelve Balls, callback counts fell substantially while mean total debit per callback rose slightly. Virtual durations also differed. The per-second rate fell 38.96%. Neither percentage predicts a live saving. Do not combine the reductions across workloads.

## Replay and limitations

Four Balls, three participants. All 1,004 original state, event, score and publication files matched on heads 11–217 and 219–262. The initial replay and comparison failed because they assumed every publication advanced gameplay. The capture missed the zero-time lifecycle checkpoint 218. Re-executing expiry at the recorded 1795564800550013182 ns and rebuilding the DTR checkpoint matched the successor commitment `ddb640ea4466bd407fa681706226aada719bd650eedf226276687b6e2a8fedbb` in both arms. This is derived evidence. Both traces record that time at second 20,708 without another gameplay callback. Original surrounding bytes matched.

Twelve Balls, eleven participants. Independent replay passed for each arm using its own exact elapsed facts. All 48 paired scores matched. None of the paired state, event or publication files matched byte for byte. State and events agreed only after excluding the elapsed and observed time fields from a diagnostic comparison. Preserve the earlier 19/49 natural timing result separately from the 49/49 controlled aligned case.

Four-Ball admission closed at second 25,121 versus 29,200. Both stayed closed through 300 further seconds. The incumbent balance rose by 42,088,189,255 cycles one second after closure. Using the closure sample as settled cost would misprice the interval. Do not equate the difference in open duration with savings.

## Incoming Reservoir orders

A separate disposable comparison used only the installed module, with the same four-Ball world in each arm. At virtual second 201 one arm submitted one Reservoir order and another submitted four. The control submitted zero. All five orders used the ordinary 10,000 e8s construction price and 10,000 e8s Ledger fee on the valueless local Ledger. The Index advanced at second 221 in both order arms. Every order was accepted on head 13.

| Orders | Total cycle debit, seconds 200–1,200 | Increase over control | Additional freezing requirement |
|---:|---:|---:|---:|
| 0 | 7,645,768,733 | 0 | 0 |
| 1 | 7,727,753,700 | 81,984,967 | 0 |
| 4 | 7,774,794,182 | 129,025,449 | 251,147,460 |

Each arm had ten driver callbacks and seventeen Index increments. Independent replay verified all three input schedules, receipts and original resulting states, events and scores. The first motion equality check failed because the accepted orders shifted event ordinals on the receipt-bearing head. The follow-up verified the expected offset and exact equality of all other motion fields. The measured difference includes source processing, receipt handling and the change in holdings. This single small batch does not establish a per-order cost or an active-world mainnet rate. Treat the change in freezing requirements separately from billed consumption.

## Next live question

Measure the installed world's light baseline and the incremental debit after a legal entry, including the ongoing cost after orders stop. Reconcile source progress, receipts, active Balls, work and settlement before adding another independent player. Stop new exposure on lost authority, unresolved payment, insufficient recovery headroom or uncertain admission. Preserve the protected maintenance allowance even when entry itself is inexpensive. Neither disposable run measures incoming paid competition or authorizes a deployment.
