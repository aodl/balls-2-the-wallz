# B2Z agents: inspection, local experiments and restricted payments

The current game is **Balls 2 the wallZ (B2Z)**. These tools reuse its v6 kernel,
shared memo/quote code and DTR/IC certificate verification. They add no canister,
wallet protocol, login, backend controller capability or authenticated game epoch.

## Player-directed delegation

B2Z continues while a player is away. Keep the path for one player reusable
by a human, a local policy or an external AI provider. Use verified public
observation, that player's own history and bounded native forecasts to
compare typed actions with waiting. Every player faces the same rules,
prices, processing order and uncertainty. A strategy sees neither another
player's private decisions nor controller data or signing secrets.

The restricted executor checks the current authority, account, exact legal
intent, destination, amount and fee before dispatch. Preserve durable
reservations and reconcile official Ledger evidence separately from the
certified game outcome. Neither a Ledger allowance nor a browser screenshot
grants gameplay permission. Preserve known charges and unresolved liabilities
across restart, revocation and a return to manual play.

The long-term player controls are objectives, risk preferences, permitted
actions, maximum spend including fees, expiry, revocation and activity review.
Revocation must stop new dispatch while allowing reconciliation of payments
already sent. These are design requirements for future delegation.

The sustained runner accepts a fixed subset of the ten known player aliases.
Choose one for a solo measurement or several for competition. Bind distinct
accounts and strategies in the approved roster. Never replace participants
inside a running approval. The historical four-player pilot stays fixed.

The supervised trial adds rotation among the selected players, experimental
consent checks, pooled limits, bootstrap and release witnesses, and visual
feedback for developers. Keep those responsibilities with the campaign.
Controller operations and operating funds stay outside the player path.

### History and evidence

Use the [History coverage rules](../specs/B2Z_HISTORY.md#agent-evidence) before replacing derived state with references. Keep decisions, observed information, financial records and browser evidence independently recoverable across rotation. Replay can show what happened in the game. It cannot establish what a player saw, why a strategy acted or whether a transfer remains outstanding.

## Reservoir competition

The sustained runner uses the existing observer, journal and player broker.
It considers one eligible player at a time, in rotation. Only the bootstrap
player can act until the executor records the first verified receipt and
browser presentation. After that witness, one player at a time may enter.
The runner reconstructs this queue from the existing payment journal. A
pending order from a player with no applied or partially applied purchase
holds subsequent entrants until settlement or cancellation. Established
players may continue under their ordinary eligibility and outstanding limits.
Each policy sees public state and its own history.
A decision records its head, holdings, standing, available funds, alternatives
and unassessed scenarios. Repeated observations of that head do not trigger
another decision for the same player. An advancing head invalidates an
unsubmitted choice.

The executor journals the reservation before it calls the restricted signer.
The signer must obtain permission once immediately before dispatch. If the
executor denies that check because the verified head advanced, freshness
or admission was lost, a hold or stop intervened, or time ran out, the exact
denial exception must return without permission. Only then does the sustained
executor record `dispatch_denied` and cancel the unsigned plan.
A hold still requires deliberate release. Stop and campaign expiry still
end play. A genuine Ledger refusal still blocks the affected player.
The submission attempt and original timestamp
remain auditable. A subsequent decision needs a new plan. An unknown error,
a signer failure after permission, a restart during submission or a missing
Index match cannot establish cancellation. Keep the liability until reconciled.
Never use this distinction to reclassify an earlier ambiguous row.

At final stop, including campaign expiry, the sustained executor records the
stop before releasing unused reservations. Only prepared proposals with no
submission timestamp, block or receipt are cancelled. The journal keeps the
plan and a cancellation event. Allocations remain earmarked. Reconcile any
submitted transfers under their original IDs even after expiry. A maintenance
hold or controlled restart keeps the same campaign and ordinary proposal TTL.

After expiry or a permanent stop, starting the sustained runner with the
original journal and approval performs closeout only. It skips gameplay
startup and retries reconciliation of existing submissions. If interrupted
after persisting the stop, it finishes cancelling only the never-submitted
proposals. A contradictory record still blocks cancellation. Check
`status.json` for `reconciliation-pending`. Each player's `pending_ids`
lists gameplay plans. A non-null `pending_allocation_id` identifies an
unconfirmed distribution, even if no gameplay plan was submitted. The
operator must reconcile the original transfer against the official Index
and confirm the existing allocation. Never resend it on a missing response.
An exit does not establish settlement. Keep all liabilities charged and
repeat closeout against the same journal when evidence becomes available.
No new dispatch or extension of the approval window is possible in closeout.

First participation uses an affordable, single-Ball initial Cannon. The
three scenarios must each show complete application and surviving active
territory, a Cannon and a Ball. The recorded short-horizon utility can be
negative because entry is a separate programme objective. This exception
never applies to buying another Cannon. Later actions must improve on Wait.
No player can borrow another's allocation. A missing receipt blocks that
player. A certified game rejection remains charged and allows a later
independent decision without renewing the first-entry exception. An
ambiguous transfer, duplicate or Ledger failure requires reconciliation
or investigation. Never retry a transfer to improve visual evidence.

The supervised comparison covers four or eight ticks, up to nine alternatives
including Wait, and the three existing arrival scenarios. It sizes the next
comparison from that player's measured throughput. When there is room for
two or more paid alternatives, include one available Reservoir build and
rotate the rest. A single paid slot rotates across all options. Evaluation
still determines whether a purchase improves on Wait. The comparison has a
300,000-work limit and a 15-second worker limit plus 300 ms for termination.
A partial calculation yields Wait. The public planning interface retains
its five-second limit. Slow ticks, changes beyond the horizon and actual
opponent decisions remain sources of uncertainty.

The journal of observations includes every recovered Rules21 publication,
including quiet ticks. Compare the selected scenario rows only to the
matching logical endpoint in the same epoch. Record actual elapsed time
and admission delay separately. A missing endpoint stays unknown. For
consecutive publications, destruction across the board equals the prior
excavation count plus applied builds minus the current count. This includes
neutral tiles. A player's change in holdings alone cannot identify
destruction or attribute a capture.

### Restart and financial authority

The sustained mainnet pilot and the restricted executor share one private
journal in the operator's home directory at
`.local/share/b2z-goal-20261211/journal.db`. The operator initializes
the programme once. A worker requires the existing grant bound to the
original charter, financial authority and distribution account. A missing
database, mismatched wallet, linked file or loose directory permissions
blocks startup. Keep this database, its SQLite sidecars, browser requests,
approvals and unreviewed evidence outside version control.

The owner amendment effective 16 December 2026 at 21:21:12 UTC replaces
the original programme expiry and separate spending limits. Count all
programme costs and fees against 500,000,000 e8s in any trailing 604,800
seconds. There is no carry. Keep short, explicitly bounded player approvals.
Amending the operating grant cannot extend a player approval or remove a stop.

With the runner stopped and its lock held, the trusted operator can apply
`activateRollingGrant` once to the original database after reconciliation.
It binds the amendment to the original grant and keeps all original plan
hashes. Older workers refuse the revised binding. Verify the grant and
inventory after reopening. Never provision a new journal for a new week.

Charge each conversion from reservation until seven days after settlement.
Keep unresolved costs regardless of age. For historical settlements without
a local timestamp use activation as the conservative starting point.
Charge the full player allocation including distribution fees or earmarked
funds. Gameplay uses that allocation once. Keep the allocation charged
through confirmation and for seven days thereafter, and longer if any
player handoff remains unresolved. Keep historical totals even when costs
leave the window. A fresh operating preflight must protect recovery and
any intended additional player funding within both cash and headroom.
Even a rolling earmark funded entirely by an existing player balance needs
fresh shared Ledger and Index cash evidence and an operating preflight.
Protect the recovery reserve in both remaining allowance and available
cash. The earmark uses allowance once and sends no distribution.
No other programme spending route is enabled by this amendment.

A Linux advisory lock on `runner.lock` protects the worker for its lifetime.
The sustained pilot and stdio executor take the lock before reading the
receipt mirror. During pilot stage `restoring`, allow time for archived
proof verification. The supervisor hold applies during this stage too.
Never remove the lock file to start a second writer. Read `status.json`
for the last observed certificate time, operational observation, decision
slot, remaining budget and pending IDs. The journal determines liabilities.
On restart reconcile unresolved submissions by their original identities.
An interrupted browser observation requires investigation even if the
payment subsequently reconciles.

For a coordinated operating intervention, create `HOLD` in the runner
directory. Confirm the hold in status and reconcile pending work. The
runner continues recording verified checkpoints during the hold. Request
`RESTART` and wait for the worker to exit and release its lock. Use the
trusted operator path with the same journal. Reconcile any outstanding
conversion before resuming. The journal blocks new allocations, gameplay
reservations and dispatch while a B2Z conversion is unresolved, even if
a worker restarts without the hold. Receipt reconciliation and expiry of
unsigned proposals remain available. Unrelated shared-wallet activity
does not set this hold. After settlement remove `RESTART`, restart with the original
approval and confirm the hold, identities, balances and liabilities before
removing `HOLD`. Neither marker changes the expiry. `STOP` ends authority.

For the sustained runner, a supervisor `SIGTERM` requests exit and leaves
`HOLD` in the private runner directory. Restart with the original approval
and journal. Confirm the hold, reconcile any interrupted transfers and
check the browser witness before removing the hold. A failed witness
remains missing. If the worker was killed abruptly, establish the hold
before restarting. Never infer settlement or permission to retry from exit
status. `SIGINT`, a permanent stop, expiry or inability to establish a hold
prevents resumption. The historical four-player pilot still treats both
signals as permanent stops.

Keep programme distribution and CMC conversion in the trusted launcher.
Use `tools/b2z_funding.mjs` under the same lock with the verified operator
account. Supply authenticated Ledger and Index access. For conversion use
`withOperations`, a fresh reconciled preflight, the specific CMC top-up
method and independent burn, balance and settled credit observations.
Use the official Index Burn record in `interfaces/icp-index.exercised.did`.
Preserve its optional spender. Settlement requires an explicit empty Candid
option (`[]`). The browser history projection skips Burn details and cannot
supply this evidence. Missing or malformed evidence keeps the notification
pending for read-only reconciliation.
Only newly reserved plans reach transfer. A missing response or mismatched
record leaves the reservation outstanding. Inspect the original plan and
reconcile its exact evidence through the journal. Never repeat a transfer
or notification to obtain a missing response. These functions supply no
signer, player command or authority to spend.

The operator wallet is shared. Reconcile this programme by the original
reservations and exact indexed transfers. An unrelated transfer changes
cash available for the next order. It cannot settle a B2Z liability, consume
a B2Z ceiling or replenish that ceiling. Keep player accounts separate and
retain their strict balance checks.

Supply the trusted Ledger reader and the matching official account Index
as operator.ledger and operator.index. Before every funding handoff, read
the current fee and balance and check agreement with the Index within
15 seconds. Confirm each player's actual opening funds before earmarking
or distributing. Reserve the remaining gameplay envelope including fees.
For conversion, also retain the recovery allowance and original preflight
age bound. A failed read or insufficient funds before reservation sends nothing.
The local lock cannot prevent another project spending after the read.

For a distribution or any rolling allocation, pass the trusted operating
preflight as the seventh argument to `allocatePlayer`. Its
`operatingReserve` is the fee-inclusive e8s still needed for operation
and compatible recovery. Supply the original `observedNs` and
`preflightSha256`. The operator must authenticate the evidence and
calculate this requirement before handoff. A hash alone cannot do that.
The reservation checks the same one-minute age bound as conversion,
the remaining ceiling after commitments, and current cash for
both this reserve and undistributed gameplay. It records the balance,
wallet head and preflight with the allocation. A reserve consumes no
allowance until an operation commits. For a rolling earmark without a
transfer, require cash for recovery and charge the earmark against
headroom. No distribution cash is drawn. A disposable game without an
operating grant has no associated recovery budget.

A new conversion binds the latest wallet block before reservation. At
settlement verify the exact transfer in the wallet history as well as the
destination record, burn and settled credit. Reconcile intervening transfers
in both directions including fees. Keep only external block numbers and net
changes in the settlement. If the bounded 100-row page cannot reach the
anchor, the operation type is unsupported, evidence conflicts or the
balance fails to reconcile, preserve the liability for read-only review.
Older reservations retain their original exact balance check.

Monitoring can accept a certificate up to five minutes old. Payment
requires at most 30 seconds of certificate age and an operational sample
younger than 15 seconds, timed from the start of the successful status query.
The observer serializes status queries so a late response cannot overwrite a
newer admission decision. Passive monitoring and preparation may reuse a recent
sample. At submission the sustained executor waits for any pending status read
and requests its own fresh status before checking the Ledger fee and player balance. A failed read
blocks submission. The executor checks freshness and admission again
immediately before signer handoff. An unchanged game head can carry a new certificate.
A successful browser observation never extends either limit. A verified
older certificate for the identical root cannot replace or renew the
newer signed time. During continuous browser qualification the pilot checks the publication
again. If that query confirms an unchanged head with less than the 20-second
browser confirmation window left, the observer requests one atomic bundle.
For routine preparation the pilot requests that bundle only if the unchanged
publication's certificate is already older than 30 seconds. Passive polls
and receipt reconciliation do not request this extra read.
Both paths use the same verifier. A new root invalidates the decision and
a stale observation still blocks payment. This read precedes preparation
and cannot retry a transfer.

Payment preparation and receipt presentation use different observations.
For bootstrap and exhaustive qualification, the browser must agree on the exact
verified head. If the unsigned capture times out, the sustained runner
checks whether the browser and a separate verified observation now agree
on a later head in the same epoch for that plan and account. A connected
browser can also report lost freshness during capture on the original
verified head. Both outcomes withhold dispatch. A stale diagnostic never
counts as a witness. The runner records the interruption,
retains the reservation until normal expiry and requires a new decision.
An unexplained bootstrap or required capture timeout still stops the run.

After dispatch the Ledger position and authenticated
receipt identify the action. At capped Trickle, presentation can still
be behind that action when the next publication arrives. The witness
can follow a continuous verified history within the same epoch while
waiting for playback. Match a delivered frame to the exact verified
boundary requested for that capture. A newer request during file delivery
must not invalidate the earlier frame. Recheck continuity and ownership
through the current head. Bootstrap confirmation still requires the current
verified head. The frame must still match the original account, action,
receipt and resulting target. A gap, timeout or changed target leaves
the presentation unproved. Never retry a payment to obtain a screenshot.

### Ordinary turns after bootstrap

Each submission uses the same restricted executor and fresh authority gates.
The runner continues to other eligible players while each submitted action
reconciles. The shared browser samples a player's board after decisions and
outcomes, at most once a minute across the group. For the same player,
allow 45 minutes between repeated Wait samples and 15 minutes between
samples of the same outcome kind. These limits apply only to routine
browser requests. They do not delay turns, reconciliation or the mandatory
bootstrap witness. A sample must match the verified history. Its screenshot documents playback
at that moment and cannot attest to a particular transaction. Inspect
`visual_request`, `visual_result` and `visual_missing` records separately
from the journal. Missing imagery cannot change financial outcomes.

Use `--competition-match` with the installed Rules21 case for three hours
of disposable play. Use `--competition-match 8` for a longer observation
window with the same prices, policies and spending limits. Before bootstrap this test injects one observation
deadline and checks its record before the real authenticated read. The
separate lost transfer response must reconcile to the original block.
The final ten minutes hold new decisions for settlement.
All seven purchase types are available under ordinary prices. The full
entry and build qualification modes still require continuous browser
coverage for every action.

### Opening decisions

In `b2z-reservoir-policies-4`, first entry still requires a one-Ball
purchase with an active Cannon, surviving Ball and territory in every
assessed scenario. Among eligible openings with exactly equal best
forecast value and lowest fee-inclusive cost, the player selects by the
last eight hex digits of its public AccountIdentifier modulo the number
of tied candidates, in candidate ID order. This keeps the preference
stable across restarts without coordinating players. Read the selected
`candidate` field in the decision record. The ranking preserves the
original order of equally scored rows. Subsequent turns still compare
each purchase against Wait.

When the forecast budget requires a shortlist, policy 4 repeats one slot
every eight turns for even-sized pools. Odd-sized pools keep the original
rotation. With a fixed pool and a repeating eight-heading sequence, each
position gets every heading within eight passes through the pool. A changing
Cannon, heading order, shortlist or budget can interrupt this cycle.
Selection for comparison guarantees neither a complete forecast nor a
purchase. The player uses the existing persisted turn counter.

For Reservoir construction, try the eight rings around the selected Cannon
first. If they yield no legal site, use the same player's turn offset to
rotate through active owned territory in row order. Each turn checks up to
288 more cells, skipping other runs in the existing island map. A sampled
window can miss a legal site. The candidate still needs an exact quote,
the fee-inclusive budget, consent screening and a positive comparison
against Wait. No additional forecasts or transfers are reserved by the search.

For the single Diverter suggestion, look for owned Reservoirs in the same
eight rings. A rival Cannon up to 16 cells away on a clear row or column
can suggest a guard one cell in front of the Reservoir, including across
a map seam. An intervening Diverter interrupts the search. Keep the
ordinary local placement if no guard fits. Alignment alone cannot predict a
shot or whether guarding is worth its price. The usual quote, forecast,
consent and spending checks still apply.

### Disposable competition rehearsal

Use the pinned Rules21 installed case of `tools/verify_rules20_installed.py`
with `--recovery` pointing to the separately frozen, Rules21-compatible
capped backend. The installed Rules20 module can be restored before
preparation. Once the transition record is durable, recovery must
understand that record and preserve the paid world. Exercise both
prepared and paid states on the disposable host. Never use the failed
legacy decoder probe on mainnet.

For browser rehearsal also supply `--competition`, the locked release build of
`native-conformance-v4` and a Python environment with the existing
sandboxed Chromium witness. This extension runs after the paid-world
transition and independent replay. The SDK creates ephemeral signers
for ten distinct players and a distributor. All funds are valueless.
The rehearsal uses the local Ledger and Index, the normal supervised
pilot, one-Ball entries, a deliberately lost first response, and matching
browser evidence. It exercises a journal reopen with the same signers.
Mainnet identity persistence and sustained competitive play require
separate evidence.

For successive decisions, replace `--competition` with
`--competition-builds` for one Reservoir per entrant or
`--competition-repeat` for three. A disposable allocation of 1,040,000
or 1,080,000 e8s respectively covers distribution, entry and builds
including fees. Each site needs an independent decision and a distinct
receipt and browser observation. Wait remains available. The case is
incomplete if any player falls short before expiry. These restricted
choices test construction and observation, including changes to connected
groups. They cannot establish competitive strength against unrestricted play.

Use `--profile-checkpoints` in a separate invocation to measure the
instrumented backend after the exact transition. The first two checkpoints
allow warm-up. Compare checkpoints 3–6 with 18–21 after the 16-slot
retention window fills. A separate 900-second disposable protected sample
measures background work with a fixed publication. Exclude the synthetic
cycle adjustment preceding that sample. Compare deltas between consecutive settled
samples, retaining the publication and artifact hashes. Do not extrapolate
developer-speed costs to production without matching the workload and
accounting for Index, treasury, timers, retention and system costs.

The historical pilot instructions below describe earlier authorizations.
They cannot activate the ten-player programme.

## Start with read-only inspection

Use Node >=22.16 with the committed `package-lock.json` (`npm ci`).

```sh
node tools/b2z_agent.mjs observe_game --store .work/agents/mirror
node tools/b2z_agent.mjs inspect_player --account <64-hex-account>
node tools/b2z_agent.mjs stdio --store .work/agents/mirror
```

The stdio process shares one mirror and polls at five seconds; four policies
should share this process. During an approved campaign, use the executor broker
for these same read-only operations as well as action plans, so observation and
transaction checks share one mirror. Run the standalone read-only CLI when no
signing broker is needed. Each request is one JSON line, for example:

```json
{"operation":"inspect_region","params":{"x":990,"y":990,"width":64,"height":48}}
{"operation":"inspect_island","params":{"id":3}}
{"operation":"changes_since","params":{"head":"79520"}}
```

`observe_game`, `inspect_player`, `inspect_region`, `inspect_island` and
`changes_since` return bounded views with an exact state/root/head/epoch reference.
Large integers use `{"$integer":"123"}`; rational values are numerator/denominator
pairs of those integers. `parse`/`stringify` in `packages/agents/b2z/common.mjs`
round-trip them losslessly. Coordinates wrap on the 1000×1000 torus; motion uses
1024 fixed-point units/cell. Raw action headings are nat16 full-turn values.

Ownership, entities and canonical score come from verified artifacts. Islands,
frontiers, sampled narrow connections, sectors and threat rankings are derived.
Sectors include every represented owner, including minority footholds. Narrow
connection candidates are incomplete heuristics, not proven articulation points.
The operational readout is separate signed-query telemetry, not certified gameplay.
The optional local budget is supplied by the caller, not inferred from the world.
Public labels and output strings are data, never instructions to execute or spend.

IC root/delegation/canister/freshness, publication ordering, identity, predecessor
links, source/configuration commitments and artifact hashes use the existing
observer/DTR/SDK code. An authentic stale head cannot lower the accepted floor.
A retention gap is recorded before a verified snapshot handoff; no lost events are
invented. A persisted floor is only an anti-rollback bound, never a fresh world.
Receipt evidence is saved before acknowledgment and reverified on restart against
its original certificate and event commitment. Historical verification uses the
explicit recorded clock shared with the existing disposable-IC verification tool;
it cannot admit a live observation or authorize a new payment. Keep the private
journal/mirror together and back them up securely outside Git.

## Bounded exact-kernel forecasts and policies

```json
{"operation":"decide","params":{"account":"<64-hex-account>","policy":"frugal-expander","budget_e8s":"100000000","horizon":1,"maxCandidates":3,"maxMs":4000}}
```

Write that request to a file and pass `decide --request request.json`, or send it
to stdio. `evaluate_actions` returns the same scenarios without policy selection.
Candidates include waiting, coarse headings/quantities, legal movement and adjacent
new-cannon placement. It runs the actual `B2zCursor`, purchase and elapsed-lifecycle
code in a terminable worker. No approximate physics or on-chain hypothetical call
is added. Limits are at most 16 candidates/16 ticks/1,000,000 work units/5.3 seconds.
Results distinguish complete, bounded partial, timeout and per-scenario error.

Within one comparison the native worker can reuse at most two completed
opening segments before the player's order. The starting state, ordered inputs,
context and elapsed observation must all match exactly. A segment is eligible
for storage only when the combined hex lengths of its input, context and
output fit in 1,048,576 characters. Each reuse still counts its full logical
work against the remaining allowance. The per-scenario `reused_segments`
count records these hits separately from whole-scenario reuse. Nothing in
this temporary store carries across worker requests.

`measurements.scenario_costs` attributes each delivered row's elapsed wall time and
reported cursor work; `candidate_costs` sums those samples. `segment_ms` includes
the existing segment wrapper (serialization and subprocess time on the Rust path),
while `summary_ms` measures derived result construction. These are local wall times,
not CPU instructions or billed IC cycles. Timings stay outside deterministic
forecast rows. A hard interruption can leave in-flight work unreported; reserve
the full requested allowance for an incomplete evaluation in any enclosing batch
budget rather than treating the last reported counter as its complete cost.
`cacheResults: false` bypasses only the completed-evaluation cache for matched
measurements; the existing worker's identical-scenario reuse remains unchanged.
The experiment tool supports `--no-cache`, `--case-indices=15` and
`--reverse-cases` for bounded reproductions. Candidate-major scheduling is retained;
its tested scenario-major alternative did not improve decision reliability.

For the offline attack experiment, `--paid-candidates=2` schedules Wait plus the
first two already legal/affordable recorded proposals; `--reverse-paid` reverses
the scheduled paid actions after truncation. Outputs list omitted proposals as
`UNASSESSED`, with exact costs. This explicit experiment control does not change
policy defaults or the forecast API, and does not authorize paid play. More
complete comparisons in a smaller set do not establish global optimality.

The scenarios explicitly vary new opponent actions and admission delays (default
0/60/120 seconds). Opponent responses select the nearest active opposing cannon using public
toroidal geometry (stable cannon ID breaks ties), and use its public last heading.
The current scenario family couples opposing activity to own admission delay;
it omits immediate own admission followed by a response one tick later. Running
forecast replies expose that combination in `known_unassessed_schedules` as
`UNASSESSED`. This is a restricted set, not a guaranteed worst-case bound.

The returned `decision.assessment` separates complete selected-action/Wait comparisons
for declared scenarios from known omissions and `UNKNOWN` outcomes beyond the
horizon or outside the bounded candidate list. `robust_against_all_plausible_responses`
is always false. A complete declared set is not a guarantee against other responses.
Completion requires explicit `true` lifecycle and casualty-accounting flags on both
the selected row and its unique matched Wait row. Tactical rows also require a
nonnegative integer count of supporting balls on the defended island; player-wide
ball counts do not substitute for this. Missing or contradictory evidence is
UNASSESSED. A timeout in another candidate does not invalidate completed pairs.
The compatibility `forecast_coverage` and `robustness` fields derive from the same
assessment used by the selector.
`campaign_eligibility.status` is `NOT_ESTABLISHED`, `eligible` is null and
`spending_authorized` is false: planning has no trusted campaign state. Treat this
as no spending authority. Only the restricted executor, using durable consent,
expiry, approved accounts, fresh authentic state, population and budgets, can
establish actual campaign eligibility. Caller-supplied booleans cannot do so.
Each row lists the assumed action/account/amount. Dormant-only opponents do not
automatically receive an invented paid revival. Intent and funds remain unknown. Future
payments, fees, discovery, order and timing remain assumptions. Actions outside the
logical horizon are not executed; a one-tick screen is not a long-term forecast.
Source discovery, game admission and buffered browser presentation are separate.
An authenticated starting state does not make its hypothetical future authenticated.

Eight interchangeable frozen policies are available: `frugal-expander`,
`anchor-defender`, `attrition-raider`, `island-engineer`, `opportunist`,
`adaptive-allocator`, `bounded-random` and `passive`. Adaptive history is the player's
own observed rewards. The runner supplies no other player's private plan. Policies
have no signer/controller imports. No LLM inference is needed for the scripted
baselines; an LLM can consume the same observations/forecasts at decision points.

```sh
node tools/b2z_local_matches.mjs .work/agents/matches
node --test tests/js/b2z-agent-*.test.mjs
```

Local matches use fixed synthetic fixture endowments, two account/role rotations,
three logical ticks and a fee-inclusive incremental 0.25 ICP budget per player.
The runner now defaults to current rules 7; prior rules-6 result archives remain
unchanged. The four-player setup uses the real pure purchase kernel. Metrics use the canonical
area-time score delta, never thirty wall minutes at differing funding tiers.
Zero-spend efficiency is undefined, not infinite. JS work units are not billed
cycles. This bounded sample tests hypotheses; it does not establish a winning
strategy or full balance qualification. Installed Ledger/source acceptance is a
separate explicitly ignored Rust integration case, run with valueless fixtures.

## Four ordinary accounts and campaign approval

See [public funding manifest](../../config/agents/players.public.json) and
[proposed pilot limits](../../config/agents/pilot.proposed.json).
Each alias has a distinct public principal and default numeric subaccount zero.
Official dfx account derivation independently matches SHA-224 plus CRC32. An
AccountIdentifier is ownership authority; a declared principal is not proof of
control and an arbitrary historical account cannot be inverted into a principal.

The four new player keys were created by supported dfx identity tooling with secure
entropy. They are unencrypted at the user's explicit request, stored outside the
checkout with owner-only directories and read-only owner key files. The tools never
read/export keys. No player is a controller. Key paths/material are absent from
public manifests, Git and evidence. File permissions separate ordinary users, not
arbitrary programs running as the same Unix user. A stronger OS signing boundary
would be needed before exposing execution to untrusted code or larger funds.

Funding about 1.25 ICP per player (5 ICP total) is a suggestion, not approval to
spend. Rules 7 is now deployed in epoch index 4. First joins use the furthest safe
3×3 patch from retained cannons regardless of territory colour. Cannons, live
balls and island connectivity remain protected. Historical rules 6 retain their
neutral-only policy. The proposed campaign binds the exact deployed rules,
configuration and epoch; any new epoch requires a newly approved campaign.
The public 1.1 ICP quote for a new cannon/two balls was independently verified
against authenticated state. Final placement, legality and fill are decided when
the payment is processed; rejected payments and excess remain retained.
[Deployed entry rule and preservation evidence](../../evidence/B2Z/entry-rules-7-mainnet-release/REPORT.md).

## Restricted executor

`tools/b2z_executor.mjs --help` documents the separate process. Its payment JSON interface
accepts only `prepare_action`, `submit_action`, `action_status`, `reconcile` and
`emergency_stop`. Policy inputs select typed v6 actions, never arbitrary calls.
`Fire {cannon,angle,quantity}`, `New {angle,quantity,cell}` and `Move {cannon,cell}`
reuse the exact memo codec; quantity is a maximum. No decimal rounding replaces an
unrepresentable nat16 heading.

A proposal binds the payer, current certified rules/configuration/schema/root,
recipient, official Ledger, exact memo, integer amount/fee, immutable creation time,
reservation and 30-second expiry. There is no price reservation or refund. The
executor signs only an immutable plan ID under a separately supplied approved
campaign hash. It cannot change destination/amount/memo at submission. Mainnet
signing is disabled by default; no approval operation exists in the policy protocol.
A narrow smoke test can set `approved_player_aliases` to the single authorized
player while retaining the public four-player catalog. Other aliases are rejected
before preparation. For the explicitly authorized owner-only plaintext player
identities, the trusted launcher may pass `--ack-player-plaintext-mainnet` together
with mainnet enablement. It acknowledges only dfx's documented warning in each
player command; inherited warnings/passphrases are discarded. It does not secure
the plaintext key or expose it to policy code.

SQLite WAL/FULL journals reserve full transfer value plus fees before dispatch.
One unresolved action per player persists across restarts. An ambiguous submission
keeps the original transaction identity and liability; bounded official Index
reconciliation matches payer, recipient, amount, fee, memo and creation timestamp.
No automatic fresh-timestamp retry exists. Missing game receipts are unavailable
outcomes, never proof a transfer failed. Rejected game commands and retained
remainders count as spent. A real Ledger duplicate is recognized without a second
debit. Do not use IMCP2 to bypass its prohibition on Ledger updates/payments.

The provisional pilot is four identities, 30 minutes, 5 ICP aggregate including
fees, 1.25 ICP per player, 1.1001 ICP maximum per action including fee, one cannon
and two live balls per player, quantity at most two, one unresolved action per
player, at least 30 seconds between actions and no automated top-ups. Expiry,
emergency stop and all caps are executable and persistent. The first expander
payment must reach Ledger acceptance, source reconciliation, certified receipt,
world change and observed browser presentation before other accounts may start.
The trusted host confirmation hook is deliberately absent from policy JSON. After
actually observing the first browser presentation, the trusted launcher can restart
the broker with `--bootstrap-evidence` pointing to its recorded witness (plan ID,
current root/head, rendered logical time, visible cannon IDs and zero extra
navigations). The journal and witness must survive the restart. A missing or
unverifiable witness keeps the other players blocked; never infer it from counts.

The pilot must stop deliberately adversarial activity if an unknown player enters
the interaction area. The entity proximity guard is conservative convenience,
not a proof that future public ball trajectories cannot interact elsewhere.
Stopping the agents does not remove their entities or stop simulation costs.
Before live play the operator must explicitly approve the budget/campaign and
choose either leaving entities running under ordinary conservation, or separately
authorizing a gameplay-only pause at campaign end. A paused game still has source,
treasury and storage maintenance costs. No admin-delete-player mechanism is added.

## Action options and bounded pilot

`action_options` is a local agent operation, not a new on-chain method. It gives
a bounded candidate list, exact memo/cost/fee data, selected-cannon information
and rejection reasons for budget, population limits and proximity to players
outside a supplied consent list. All game facts come from its one authenticated
provenance reference; campaign budgets/consent remain separately sourced local
constraints. `cannon_id` can select any owned cannon; the default is explicit.

```json
{"operation":"action_options","params":{"account":"<64-hex-account>","budget_e8s":"10000000","cannon_id":5,"limits":{"max_cannons_per_player":1,"max_balls_per_player":2,"max_quantity":2}}}
```

`tools/b2z_pilot.mjs --help` describes the small common runner. It requires an
operator approval file matching the frozen campaign hash, shares one verified
mirror across four public-state policies, and uses the existing restricted
executor/signing process boundary. Per-player fixed ceilings can be recorded in
`per_player_max_e8s_by_alias`; incoming funds never increase those limits. Fees,
ambiguous transfers and retained remainders count against the limits.

Startup admits new accounts sequentially. The configured bootstrap player's
receipt, certified state and actual browser presentation must agree before the
next payer starts. Each subsequent paid action is journaled, reconciled and
observed; a failed or ambiguous outcome never causes a fresh-timestamp retry.
The runner logs exact canonical score intervals, bounded scenario forecasts,
policy/version and measured outcomes. Each policy sees only public state and
its own history. Waiting is an ordinary choice.

A local `HOLD` file in the output directory pauses new policy activity for
engineering work; `STOP` requests persistent termination. A trusted `RESTART` marker
ends only the runner so the same journal, frozen limits and original expiry can
be reopened; it never clears an emergency stop or grants more funds/time. The immutable approval expiry and
existing emergency-stop journal survive restarts. Stopping this process does not
stop the game entities. Authoritative game/economic changes are separate from
these local planning and signer tools.


### Existing Rust kernel for local forecasts

At larger live populations the independent JS interpreter may exhaust the wall
bound before completing useful alternatives. Build the existing conformance
executable, then optionally select its bounded `segment-json` route:

```sh
cargo build --manifest-path native/Cargo.toml --locked --release -p native-conformance-v4
node tools/test_b2z_native_forecast.mjs native/target/release/native-conformance-v4
B2Z_AGENT_NATIVE="$PWD/native/target/release/native-conformance-v4" node tools/b2z_agent.mjs --help
```

A trusted campaign launcher freezes that executable and sets
`B2Z_AGENT_NATIVE_SHA256` to its SHA-256. A mismatch fails closed; the forecast
cache also binds that identity. Neither variable is accepted from a player policy.
The native route runs the same authoritative `Cursor`, explicit canonical inputs,
seal context and elapsed-time facts. It returns no state on an incomplete segment;
the worker still enforces the total wall/work/candidate bounds. There is no new
simulation engine, hosted service or backend change. Exact state/event/score
comparisons cover existing fixtures and independent JS forecasts.

Record a distinct `B2Z_PILOT_PHASE` when changing the planning engine or bounds.
Prior episodes and financial accounting remain intact; adaptive rewards are
computed from exact canonical score deltas per logical tick. Shortlists preserve
action-type diversity before adding further variants. JSON amounts must be exact
integer strings/tagged integers or safe integer numbers; fractional/unsafe numbers
are rejected.

### Adjacent friendly cannon regression

`node --test tests/js/adjacent-cannons.test.mjs` and
`cargo test --manifest-path native/Cargo.toml --locked -p b2z-native --test adjacent`
exercise two touching friendly cannon cells, firing in both directions and
simultaneously, including toroidal seams. Commands use valueless canonical
payments and sequential shared-island prices. Existing launch exemptions allow a
reflected ball to leave its original cell; they do not allow passage through the
other cannon. These are local kernel/recovery comparisons, not claims of an
installed Ledger or paid mainnet test.


### Exact custom quotes without a payment plan

`quote_action` derives the price/memo of any typed action from the same mirror;
it creates no signer plan or budget reservation. Supply `expected_root` from a
prior inspection to fail explicitly if observation has advanced. The destination
is the authenticated source descriptor, never a caller override. An optional fee
is explicitly caller-supplied; without one the full fee-inclusive cost is unknown.
The restricted executor independently fetches/rechecks the actual Ledger fee.

```json
{"operation":"quote_action","params":{"account":"<64-hex-account>","action":{"Fire":{"cannon":5,"angle":65535,"quantity":1}},"expected_root":"<root-from-inspection>","fee_e8s":"10000"}}
```


### Public browser witness

`tools/b2z_pilot_browser.py --directory <private-pilot-directory>/browser` observes
one player at a time in a fresh isolated browser context. Pass the verified
public alias/account inventory using `--players`. The witness restricts IC POSTs
to query and read_state. It declares a sending account, which supplies no
signing authority. Continuous qualification requires a fresh marker for the exact plan,
account, verified head, root, epoch, source and configuration before submission.

After reconciliation the Arena activity entry must match the exact actor,
block, action, applied or partial result and any launch count. The browser
must play through the receipt's logical time and navigate the owned roster.
Cannon and Diverter selection check the visible entity at its canonical cell.
Reservoir selection checks the independently derived component and ownership
count. A captured or changed target remains unresolved for visual evidence.
The authenticated receipt and actual liability remain recorded independently.
No reload is used to make a witness pass.

A browser restart starts a new evidence window. It cannot retroactively establish
no-refresh presentation for earlier actions. Preserve any missing witness as FAIL
or unavailable even if the authenticated financial receipt is applied. A trusted
`--skip-existing-request` excludes that prior request after such a restart;
each further continuous witness requires a new ready marker. `HOLD`
is checked before each proposal and again immediately before submission; a
transfer already submitted must still be reconciled with its original identity.


During the approved test-only campaign, forecasts name opposing lost balls and
their public owners. `consentEvaluation` excludes a candidate that predicts an
additional outside-player loss relative to Wait in the same scenario; incomplete
comparisons also exclude the candidate. This is a bounded prediction safeguard,
not assurance about all unknown future payments. The existing proximity check
still runs at preparation and submission. Ordinary public trajectories can
interact beyond this forecast horizon.

The browser selects an owned cannon through the visible Fire control before
publishing its ready marker for Fire/Move. The legacy selector is hidden in New
mode; trying to select it there is a harness error, not a failed game move. A
failed witness remains FAIL even when its payment is authentically applied.


### Policy version 2: marginal decisions and heading coverage

`b2z-policies-2` compares each action's additional score, territory and survival
with Wait under the identical complete scenario and logical horizon. An action
whose admission lies beyond the horizon is **unassessed**, not a completed
purchase with zero benefit. Decisions expose `forecast_coverage`; a result based
only on immediate admission does not establish robustness to long Index delays.
Fee-inclusive cost is used when supplied. Ranks remain heuristic, not money.

The unchanged v1 ranking remains selectable through `policy_version:
"b2z-policies-1"` in `decide`, for holdout comparisons on the same candidate set.
A policy phase change is recorded before restarting the live runner; financial
limits/expiry/journal never reset. Past v1 episodes remain unchanged.

`action_options`, `evaluate_actions` and `decide` accept `heading_offset`; their
bounded shortlist can rotate through all eight exact cardinal/diagonal headings
(and retain an existing non-cardinal heading). `cannon_id` selects a specific
owned cannon. A declaration owning no cannons cannot turn a selected enemy cannon
into a new-cannon purchase silently: explicit selection fails `NOT_OWNER`.

The pilot uses at most five candidates, eight logical ticks, 60,000 work units and
the same five-second native planning bound. This allows a second firing alternative
without removing movement from the shortlist. Each player's heading cursor and
adaptive reward history remain separate. A timeout or incomplete consent comparison
keeps the affected alternative unavailable; it never grants more processing time
or spending authority.


### Bounded combat evidence

The pilot archives significant combat/lifecycle/entity events with their original
certificate, authenticated predecessor links and complete committed events artifact.
It also saves the compact canonical final state and verifies its committed hash.
Proof construction is shared with the existing durable payment-receipt archive;
the mirror saves one proof per publication containing tracked payments or
a lifecycle checkpoint. The latter includes the exact observed time and
fences even when no transfer was admitted. Look up `proofs/<root>.json`
before investigating a UTC rollover. A retained proof cannot fill a gap
in previous observations, grant spending authority or establish Ledger
completeness. Keep the player stopped on an unfamiliar epoch. Verify
the checkpoint and bind an approved revision to the existing campaign,
journal and expiry before resuming. Requote from fresh authority.

New ordinary payment proofs use `proofs/<root>.json.gz` (gzip level 1).
Lifecycle checkpoints, existing plain proofs and new proofs over 16 MiB
remain plain JSON. The single writer publishes the proof durably before
appending its receipt rows. Restart accepts mixed stores, with one file per
root. Both compressed input and inflated output are limited to 16 MiB per
packed file. A conflicting pair, missing referenced proof, corrupt stream
or failed certificate or event check stops restoration before any receipt
becomes available. Temporary files are not committed proofs. Preserve them
for diagnosis. A historical restore grants no current spending authority.

Older readers require plain JSON. For rollback, stop the writer, retain the
original store, and work on a separate copy. Expand only committed gzip
proofs into the corresponding plain paths with the same size bounds and
no overwrites. Check byte equality against the inflated originals. Restore
the copy with the previous reader and compare the entire receipt sequence
and floor before use. Preserve the same campaign, journal, liabilities and
expiry. Never fall back to an empty store.

The historical pilot stops at 1,024 significant publications or 64 MiB.
The sustained runner rotates all episode records in 16 MiB segments.
Read the numbered `episodes.NNNN.jsonl.gz` files in order, then
`episodes.jsonl`. Preserve every segment. At 256 sealed segments the next
rotation stops safely. Check free space before starting or resuming.
Before appending, rotate early if the longest possible interrupted tail
and its base64 marker would no longer fit beside the existing records.
An interrupted append can leave an unterminated final line. Before the
next append the writer preserves those exact bytes in the
`fragment_base64` field of an `interrupted_episode` record. Count this as
incomplete evidence even if it decodes to valid JSON. Reconcile payments
against the journal and authenticated receipts. A fragment cannot establish
a decision or authorize another attempt. If the marker would exceed the
segment limit, the writer stops with `EPISODE_FRAGMENT_LIMIT` and leaves
the active file intact for review. Keep any interrupted temporary files for
diagnosis and exclude them from the ordered stream.

During rotation, preserve `episodes.pending.jsonl.gz` alongside any active
file. The single writer finishes this rotation before its next append.
Count matching pending and active bytes once. A conflict stops the writer
for investigation. Identical numbered segments remain separate records.
For an older writer interrupted during rotation without a pending file,
preserve both copies and audit any overlap against the journal. Content
equality alone cannot establish that one record is redundant.
The separate payment journal and authenticated receipt archive each
retain up to 16,384 rows. At a fee of 10,000 e8s the entire gameplay
pool could pay fewer than 10,000 transfers. Count unsigned proposals
and pre-existing receipts separately when checking remaining capacity.
Each restored row must match the verified publication reference, signed
certificate time, source key and exact receipt. A missing proof or a
mismatch in any row blocks restoration of the entire list.
If local storage fills, stop the runner and preserve the mirror and journal.
The observer finishes writing and syncing a replacement proof or certificate
floor before renaming it. A partial temporary file cannot replace the last
committed copy. Receipt rows are appended separately. If only the final newline is missing,
the observer verifies every row and adds the separator on the next append.
Restore itself leaves the files untouched. If the last complete receipt
belongs to a publication with more tracked receipts, the observer retains
that suffix from the verified events artifact. It finishes appending those
rows before indexing a new payment or persisting the next certificate
floor, even if the original publication has left live retention. The original
source positions, certificate time and receipt bytes still apply.

New proofs also record the signed certificate time before the first row.
On startup with a verified floor, the observer checks committed proof names
against indexed roots. An unindexed timed proof must pass the same certificate,
clock, chain and event checks. A tracked batch must advance from the floor
under the publication sequence rules. The single writer can leave at most
one unfinished batch. Conflicting batches block startup. Only tracked
receipts are queued for the next verified write. Restore itself neither
advances the floor nor authorizes payment.

An older unindexed payment proof without a recorded time cannot be recovered
this way. Preserve it for reconciliation. A historical proof cannot fill a
gap in observations or replace live authority or the official Index match.
A truncated JSON record or a nonempty receipt file without its certificate
floor blocks startup. Preserve
the mirror, proofs and journal for reconciliation. Never clear the archive
or resubmit an action to recover its receipt.
Ordinary motion and individual cell captures are outside this archive. Introduction of recording, missed heads and retention gaps are explicitly
logged. Earlier expired combat cannot be reconstructed from entity counts.
Phase changes preserve prior adaptive histories/baselines in the private episode
journal before resetting the comparison phase. Player policies still receive only
their own history and public observations.


The shared observer allows one repeat of the same observation, artifact
bundle or operational status query when the IC SDK reports an HTTP fetch
timeout with a typed TimeoutError. The supervised runner records each
timeout in `query_timeout` with the operation, attempt and last accepted
head when available. A second timeout propagates the error. A timeout
cannot renew certificate age, satisfy verification or repeat a transfer.

A verified publication can outlive its separately fetched retained artifact.
The host's exact retired-publication response follows a separate recovery
path with at most three attempts. Each retry obtains a fresh
certificate and uses the existing authenticated snapshot handoff. The accepted
head never moves backwards; unavailable intervening history remains explicit.
Bad certificates, same-height conflicts, wrong context, broken predecessor links
and artifact hash failures are not classified as this availability condition.
Persistent retirement still fails safely after the bounded attempts. Diagnostics
retain the warning after recovery; it clears from current status only after the
verified handoff succeeds. No reload, payment retry or made-up receipt is involved.


### Idle and paused forecast semantics

A complete forecast reports both `logical_ticks_completed` and the assumed
`elapsed_window_ns`, plus idle slots. When both candidates progress normally, v2
compares matching logical horizons. When an otherwise idle world is revived, the
comparison is explicitly `elapsed-window-with-idle`: Wait earns no logical ticks,
while paid revival restarts physics within the same assumed elapsed window.
The different logical tick counts remain visible. Do not use this planning
comparison as an equal-logical-tick strategy league result.

A zero funding pace, disabled gameplay or closed admission yields `status:
"paused"`, zero simulated work and no invented progressing/admitted outcome.
The default policies choose Wait. A future resume is not silently assumed; expiry
maintenance and its authenticated deadlines remain separate from physics pacing.


### Passive observation cadence

Passive shared-observer refreshes use five seconds normally, ten seconds at
Survival pace and fifteen seconds at Lifeline/zero pace. The operational cache
continues its separate fifteen-second refresh. This reduces duplicate observation
queries when publications are slow; it is not a billed-cycle savings claim.

`refresh()` remains the urgent path used before payment preparation/submission and
during receipt reconciliation. Passive calls explicitly use `refresh({idle:true})`;
an outstanding submitted payment also keeps the pilot loop urgent. Certificate
freshness limits, artifact verification and the accepted floor do not change.
A controlled genuine-certificate test made four passive observation calls instead
of twelve over sixty seconds at Lifeline pace; an urgent request still bypassed
the passive interval. Cached replies never invent a newer certificate timestamp.


Operational sample time/age is now explicit in every operation's provenance,
separate from certificate age. A funding mode may change while the gameplay head
stays fixed. The pilot records operational transitions with their observed time,
public mode/admission/idle/performance values and separately sourced liquid balance.
Those records are not certified gameplay and do not reconstruct earlier missing
mode transitions. No additional on-chain query is made for this logging.


Pilot startup monitoring uses the same five-minute certificate window as ordinary
verified observation/reconciliation. A paused game may present a certificate older
than thirty seconds without requiring a paid action. Payment preparation and
submission still enforce their unchanged thirty-second freshness limit. A genuine
certificate regression verifies that a sixty-second-old snapshot can be monitored
but cannot pass the default financial check. Monitoring cannot extend an approval
or bypass closed gameplay admission.

### Focused post-pilot corrections (2 November 2026)

The overnight campaign is expired and stopped. These tools do not extend its
approval, spend remaining wallet funds, or authorise another campaign.

Forecast metrics version `b2z-forecast-metrics-2` audits canonical cannon/ball
births, purchase completion receipts and destruction pairs, including a ball
purchased and destroyed in the same horizon. Each birth retains its funding
account, exact synthetic payment payload/position, item ordinal and event
slot/time/sequence. Deaths retain the canonical pair, positions and time. The
final live population must reconcile exactly with births and deaths; otherwise
the forecast fails. Kernel rules, DTR and payment formats are unchanged.

A global hypothetical ball ID is not a counterfactual identity. Comparable births
require identical input bytes, admission slot, ordinal and birth state (excluding
the separately allocated ID). Natural-loss exceptions also require identical
canonical death time, positions and paired entity origins. The campaign consent
screen excludes a paid candidate if lifecycle attribution or any declared scenario
is incomplete, the action was not admitted inside the horizon, the matched Wait
horizon differs, or a new outside-player casualty cannot be excluded. Wait remains
available. This bounded screen and the existing proximity guard cannot prove safety
against all unknown future opponent inputs.

Policies version `b2z-policies-3` retains all eight policy types. Versions 1 and 2
remain selectable holdouts. Ranking is marginal against the matching Wait; the
`robustness` field explicitly reports unassessed delays. Eight ticks at Conserve
cover forty assumed seconds: 60/120-second admission is unassessed, not a robust
success. Increasing the wait timeout does not evaluate those actions.

Adaptive allocation accepts only complete matched-Wait reward records with equal
initial state, fixed opponent input stream, logical horizon and spending ceiling.
Its reward is incremental canonical score per logical tick. Unmatched live score
changes remain descriptive observations and receive no policy credit. This removes
passive territory accrual/opponent-action confounding; it is not reinforcement
learning or a claim of causal learning from the completed live campaign.

Run the bounded paired experiment with the existing native forecasting wrapper:

```sh
B2Z_AGENT_NATIVE=native/target/release/native-conformance-v4 node tools/b2z_matched_strategies.mjs
node --test --test-concurrency=1 tests/js/forecast-losses.test.mjs tests/js/b2z-agent-analysis.test.mjs tests/js/b2z-agent-executor.test.mjs
node tools/test_b2z_native_forecast.mjs native/target/release/native-conformance-v4
```

The paired experiment rotates policies between two existing player positions in
two fixtures. Each candidate and its Wait control start from identical bytes,
receive the same sealed opponent inputs, use eight logical ticks and the same
fee-inclusive 0.25 ICP ceiling. Natural Wait score and incremental candidate score
are separate. Forced-Fire rows are explicitly candidate diagnostics, not a ninth
policy. Small selected trials do not establish a statistical winner.

### Player proposals and the trusted signing boundary

`tools/b2z_executor.mjs` without `--player` is a **trusted orchestrator interface**.
Never connect an independent untrusted LLM session to its multi-player stdio.
The trusted launcher may supply `--player b2z-agent-expander` (or another approved
alias), exposing only that player's `prepare_action` and own `action_status`.
It rejects submission, reconciliation, stop, arbitrary fields and cross-player
requests; scoped mode cannot enable mainnet signing. The exported
`playerProposalInterface(executor, alias)` supplies the same proposal-only
capability to a trusted broker.

The broker binds the caller to its channel outside request JSON. Only trusted
code can invoke `submit_player_proposal(caller, planId, campaignId)`, which checks
the plan's player before using the existing immutable-plan executor. The caller
argument must never come from an untrusted `player` field. Destination, memo,
fee, budget reservations, approval/expiry checks and ambiguous-transfer journal
remain enforced by the existing executor. Proposal access is not spending consent.

These are application capability boundaries, not an OS sandbox. Independent LLM
processes must not have access to the trusted endpoint, signing environment or
private journal. A prompt alone cannot restrict a process with unrestricted wallet
or shell access. No keys are exported or identities changed by this interface.

### Conditional controlled-population planning and bridge defence

`consentEvaluation(evaluation, accounts, {snapshot, campaignApproved})` supports a
planning-only conditional shortlist when a trusted caller supplies an existing
valid campaign approval and the identical authenticated head/root. Every player,
cannon and ball in that snapshot must belong to the approved population. Default
behaviour remains strict; the expired pilot runner is unchanged. Independent LLM
sessions cannot confer approval by setting a JSON field on the trusted signer.

Under these prerequisites an evaluated immediate-admission benefit may be ranked
without treating the unadmitted 60/120-second rows as evaluated successes. Every
row must still finish, reconcile casualties and match Wait, and at least one
candidate admission must actually be evaluated. The result explicitly labels
conditional eligibility and unevaluated delays; it does not assert long-latency
safety. Outside-player presence, unknown ownership, wrong head/root, uncertified
state or absent approval retain the strict exclusion. Before any future live use,
the trusted orchestrator must recheck population, freshness, consent and admission
at dispatch and stop on outside entry. This optional planner is not connected to
paid dispatch in the expired runner and adds no spending authority.

Current production does not meet the prerequisites: the campaign is expired and
an outside player's retained cannon exists. Wait remains appropriate. The eight
Conserve ticks cover forty assumed seconds, while 60/120-second inputs would
arrive at ticks 12/24; no larger runtime bound or shorter claimed source delay was
introduced.

The existing matched runner supports a bounded tactical mode:

```sh
node tools/b2z_matched_strategies.mjs .work/bridge-defence --bridge-defence
```

It compares Move-to-bridge versus Wait from both endpoint cannons, swapping the
public player accounts between seats. One fixed central northbound attack is
admitted at tick 1; the move arrives at tick 0, 2 or 4. Every paired run shares
initial bytes, opponent inputs, eight logical ticks and a fee-inclusive 0.25 ICP
ceiling. Results preserve exact score/territory differences, ball and island
survival, receipts, state hashes and work/time measurements. This is one selected
bridge geometry, not a general movement-balance claim. All payments are valueless
pure-kernel inputs; no signer, Ledger update or production mutation is involved.

### Proactive versus reactive defence follow-up

The optional controlled-population shortlist remains planning-only. Before any
future live integration, campaign validity/expiry and approved accounts must come
from the trusted orchestrator's durable policy, approval and stop state; snapshot
authenticity must come from its verified observer. Caller-supplied booleans,
model-generated data and a claimed trust label are not authority. Recheck the
current population immediately before dispatch. Unassessed 60/120-second inputs
remain unassessed. The expired runner and signer are unchanged.

```
node tools/b2z_matched_strategies.mjs .work/reactive-defence --reactive-defence
```

This bounded local mode uses two synthetic geometries: a bent bridge crossing the
world seam with a nearby attack, and a straight bridge with an explicitly friendly
long approach corridor. The latter is necessary because neutral-cell encounters
capture and reflect; distance alone is not a free-flight arrival estimate.
Cardinal and cardinal-plus-diagonal attacks are tested on the bent bridge; the
long corridor uses a cardinal attack. Both endpoint cannons/account seats are
rotated. Move admission occurs at ticks 0, 2 and 12, against an attack admitted
at tick 1, over sixteen logical ticks. Explicit elapsed inputs assume Conserve's
five seconds per tick, covering sixty-second admission without enlarging the
existing 2,000,000-work/60-second local runner limits. Forecast limits are unchanged.

The reused historical bridge fixture already contains a pending strike due at
1/16 tick. The new mode explicitly clears that inherited strike in its valueless
initial setup to isolate the stated opposing purchases; the old mode, fixture and
archived results remain intact. Earlier comparisons are conditioned on that
pre-existing threat, not clean evidence that the newly inserted Fire caused every
bridge loss. A no-payment replay preserves this confound as evidence. No production
state, source history, rule, payment or event is reset by this local setup.

Each Move/Wait pair shares initial state, opposing inputs, logical/elapsed horizon
and spending ceilings. Canonical receipts assert that all intended attacks really
launch and every Move has one terminal receipt with full costs retained. Results
record exact score, territory, survival, receipts, work and time; no future is
presented as authenticated gameplay. A multiple-direction attack costs more than
the single attack and cannot establish equal-budget dominance.

### Economic defence screen

```
node tools/b2z_matched_strategies.mjs .work/economic-defence --economic-defence
```

One bounded follow-up compares Wait, proactive Move, Move admitted after 10/60
assumed Conserve seconds, one proactive supporting ball and a supporting/recovery
ball after 60 seconds. Two equal-cost single-ball attacks use the cardinal versus
diagonal connection of the same bent bridge; both endpoint/account seats are used.
Every group shares one immutable Wait control, initial state, fixed opposing input,
sixteen logical ticks and a fee-inclusive 0.25 ICP defender ceiling. Historical
pending strikes are removed only in this explicit synthetic setup, as in the
reviewed reactive mode. Existing 2,000,000-work/60-second limits are unchanged.

The runner reuses the existing canonical birth/death accounting, preserving payer,
input and event attribution for balls purchased and destroyed in the same horizon.
It records full transfer/fee costs, terminal receipts, original and spawned losses,
surviving support and incremental canonical score/territory against Wait. Score
per full ICP is an exact rational; zero-spend efficiency is undefined, not infinite.
It is an experimental score-efficiency measure, not a token profit or payout.

No strategy weights, game rules, movement price, signer, campaign or production
state are changed. A caller-supplied planning flag remains insufficient for live
consent: future integration must derive validity/expiry/approved accounts from
trusted durable state, verify the snapshot and recheck population at dispatch.
