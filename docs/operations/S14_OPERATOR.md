# Operating the installed European game

The European frontend is the embedded HTTP Wasm canister
`s2jxj-liaaa-aaaas-amynq-cai`. The paid backend is
`s5ir5-gqaaa-aaaas-amyna-cai`. Preserve the [permanent player and Internet
Identity origin](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io). Use [STATUS](../../STATUS.md)
for observed live state and the [release inventory](PRODUCTION_RELEASES.md)
for exact bytes. The [capped Trickle record](B2Z_PRELAUNCH_TRICKLE.md)
documents the completed combined backend/frontend activation and current
owner controls. Use the frontend maintenance route below for an authorized
frontend-only review candidate.

## Frontend maintenance

Stage the exact embedded candidate, exact compatible recovery frontend,
asset inventory, approved origin and backend binding after exact-source
qualification. Rehash both executables and budget for installation and
recovery using current cycles, freezing requirements and temporary chunk
storage. Compare authenticated preflight module identities, gameplay head,
source health and receipts. The owner authorizes the specific artifact
and same-ID chunked upgrade. Verify certified module hash, actual browser
delivery, CSP, asset representations, permanent Internet Identity origin,
and paid backend continuity. Keep the backend operating during ordinary
frontend-only maintenance. Recovery uses the same-ID upgrade with the
verified compatible executable.

For an operation explicitly approved for the existing `codex_local`
controller, use the [command-scoped DFX acknowledgement and principal checks](RULES20_SECURE_CONTROLLER_PREFLIGHT.md).

### Resource requirements by operation

Use the current signed driver pace and admission for availability.
The observation tool reports `observed_pace` separately from
`seconds_to_settled_reserve_floor`. The latter projects settled liquid
cycles to 1.000T at the observed net rate. The driver samples liquid
cycles during execution, when reservations can reduce the available
balance. Reserve Protection can therefore be active with a positive
settled projection. Start a fresh comparable window after any pace
change and use the exact re-entry trials before planning a return.

- **Frontend-only maintenance.** Keep the frontend freezing requirement and
  full 450B installation and recovery allowance. With healthy source binding,
  open admission and capped Trickle, keep settled backend liquid cycles above
  or equal to 1.250T after the bounded install and acceptance window. Calculate
  the window allowance from recent comparable settled net decline and a
  measured acceptance duration. The backend continues on its current module,
  with its existing 1.000T protection and 1.250T entry thresholds.
- **Backend installation or recovery.** Use the separately approved exact
  transition and rehearsal. Budget for backend restart and Trickle re-entry,
  installation, compatible recovery, staging and contingency. The historical
  Rules17 combined cutover used 1.350T for those purposes. [Rules17 closeout](../../evidence/B2Z/rules17-daily-economy/CLOSEOUT.md#cycle-gate)
- **Temporary Full Speed.** The installed backend retains its compiled 1.350T
  developer recovery reserve and the separate 6B cycles per requested second
  plus the existing start, performance and stop conditions. This reserve
  governs the developer override. [Installed pacing source](https://github.com/aodl/balls-2-the-wallz/blob/42190e82880bde75cb6517f7fa229fccf077aa8c/canisters/runtime-lab/src/pace.rs)

Before staging a frontend upgrade, calculate the maximum balance required
across candidate staging, temporary storage freezing, the replica install
prepayment and immediate compatible recovery. Include ingress and management
execution charges. Match the live canister's stable-memory footprint and
current subnet tariff in the disposable rehearsal. Preserve the full 450B
installation and recovery allowance and use the higher applicable starting
balance. A high-balance disposable net debit alone does not test admission.
Recheck the remaining installation and recovery margin after staging. On
rejection, record the error and settled balances, verify the installed
certified module, and audit the chunk stores. Under the maintenance lock,
clear a previously empty store only after verifying that it contains solely
the attempt's exact staged chunks.
[Install attempt](../../evidence/B2Z/development-programme/RULES20_COMPACT_ACTIONS_INSTALL_ATTEMPT_2026-12-01.md) ·
[Peak affordability study](../../evidence/B2Z/development-programme/RULES20_FRONTEND_DEPLOYMENT_ECONOMICS_2026-12-01.md)

For the approved compact-actions raw pair, run the executable resource gate
before any upload, and run it again with `--staged` before the install call.
An exit of 1 means insufficient cycles. A validation error also stops the
operation. The staged check binds the authenticated chunk set to the exact
candidate and retains affordability for the immediate recovery. The gate
assumes the other authenticated controller, subnet, maintenance, compatibility
and financial preflight checks have passed.

```sh
python3.11 -B tools/frontend_deployment_budget.py "$raw_rehearsal" "$settled" \
  --failed-attempt-start 658800322734 --replica-reported-shortfall 75984683718 \
  --backend-window-allowance "$backend_window_cycles" --enforce-raw \
  --frontend-window-seconds "$remaining_operation_seconds" \
  --storage-status "$audit_dir/s2jxj-liaaa-aaaas-amynq-cai.storage.json" \
  --chunk-inventory "$audit_dir/s2jxj-liaaa-aaaas-amynq-cai.chunks.json" \
  --candidate "$frozen_candidate" --recovery "$frozen_recovery"
```

The 920.423B raw-pair result is a disposable admission boundary. It includes
staging and the install reservation at the moment each leg must afford it.
The reservation is refunded after unused execution, so the measured pair
consumed about 367.001B across the two operations. For the 26-minute window,
the executable gate adds about 0.123B of observed idle burn and 0.087B of
calibration margin across the two legs, then rounds up to 921B. That leaves
about 0.367B of contingency above the adjusted estimate. Measure again if
the operation takes longer or the artifacts, subnet, settings or footprint
change. The calculator never submits management calls.

### Floating Shout ordinary upgrade from clean Compact Actions

Use the exact raw pair and the [clean-state rehearsal](../../evidence/B2Z/development-programme/floating-shout-clean-upgrade-peak-2026-12-01.json). To reproduce it, run `tools/rehearse_frontend_affordability.py --floating-shout` with the pinned PocketIC binary, frozen bundle and a fresh output directory. Both ordinary upgrades preserve zero stable bytes.

Hold the existing maintenance lock throughout production staging, installation and reconciliation. Collect a new UTC-stamped audit directory for each gate. Use the scoped controller and both management statuses, storage, chunk and snapshot inventories described below. Include `principal`, `observed.utc`, the per-canister `.status` files, signed `settled.json`, `rate.json` from the CMC verifier, and authenticated `dev_simulation_speed.json`, `controller_work.json` and `controller_funding.json` results. Verify the paid anchor, receipt totals, heap lifetime and owner-binding continuity separately. Reconcile transient backend withdrawals against the settled bracket.

```sh
python3.11 -B tools/frontend_clean_upgrade_gate.py pre-upgrade \
  --rehearsal evidence/B2Z/development-programme/floating-shout-clean-upgrade-peak-2026-12-01.json \
  --audit "$audit_dir" --bundle "$frozen_bundle" \
  --window-seconds "$remaining_operation_seconds" --backend-cycles-per-second "$observed_backend_rate"
```

An exit of 1 or a validation error stops the operation. Repeat with `staged-upgrade` on fresh status and exact chunk hashes before calling install. On an ambiguous result, reconcile both certified module and authenticated storage first. An intact baseline calls for delivery verification and disposition of only the known abandoned chunks. Only the confirmed clean Floating Shout module can use the separately authorized `pre-recovery` and `staged-recovery` phases to restore Compact Actions. The recovery route preserves backend protection and checks its compatible identity. The dated funding record and execution counts are in the [deployment hold](../../evidence/B2Z/development-programme/RULES20_FLOATING_SHOUT_DEPLOYMENT_HOLD_2026-12-01.md).

### Funding from ReserveProtection

Use `tools/quote_floating_shout_funding.py` with the fresh authenticated audit,
`wallet.txt` from the scoped Ledger balance query, and the frozen frontend and
[exact backend re-entry rehearsals](../../evidence/B2Z/development-programme/rules20-trickle-reentry-2026-12-02.json).
Pass the measured accepted-operation window, observed settled rates for
frontend preflight, protected backend and active backend, and the bounded
delays for frontend funding, backend funding and readiness checks. The
calculator uses the larger of tested callback-time re-entry affordability and
the operating floor plus consumption through acceptance. It adds pre-credit
consumption and rounds each nonzero transfer upward to a whole e8 before
adding Ledger fees. Refresh the signed balances and certified rate before
using any owner-authorized amount.

After a CMC notification, confirm sustained open admission in signed
`lab_status` with 10 supported milliticks per second and independently
verify advancing authoritative gameplay publications. The developer-status
query supplies the Adaptive configuration and current override window.
Its projected tier uses a query-time balance and cannot establish the
driver's actual state during a timer callback. Reconcile any unsettled
balance or stalled return before further writes.

### Qualified clean frontend reinstall fallback

The same-ID clean reinstall rehearsal used the exact Compact Actions
candidate and immediate Field Guide follow-up recovery. It verified the
baseline, candidate and recovery through the signed IC HTTP gateway and
reused one disposable browser origin and profile. This is a separate
operation from ordinary upgrade. The owner must approve a production
reinstall explicitly. It is limited to the frontend and requires the
expected HTTP-only module and legacy allocation before staging.
[Qualification and frozen resource model](../../evidence/B2Z/development-programme/RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md)

Use `frontend_reinstall_gate.py` with fresh authenticated observations,
the two published machine-readable evidence files and both exact local
Wasms. Run the `pre-reinstall` gate ahead of staging and the
`staged-reinstall` gate ahead of calling the replica. Capture both
canisters' settled resources, audit inventories and controller settings
using the existing procedures. The independent backend window allowance
still applies. A gate result describes resource eligibility and grants
no operational authority.

```sh
python3.11 -B tools/frontend_reinstall_gate.py pre-reinstall \
  --observation "$settled" --storage "$audit_dir/s2jxj-liaaa-aaaas-amynq-cai.storage.json" \
  --chunks "$audit_dir/s2jxj-liaaa-aaaas-amynq-cai.chunks.json" \
  --ordinary-evidence "$ordinary_evidence" --reinstall-evidence "$reinstall_evidence" \
  --candidate "$frozen_candidate" --recovery "$frozen_recovery" \
  --window-seconds "$remaining_operation_seconds" --backend-window-allowance "$backend_window_cycles" \
  --prior-start 658800322734 --prior-shortfall 75984683718
```

After a rejected or ambiguous response, use `reconcile` with newly
authenticated status and independently certified module identity.
If the old module and legacy allocation remain intact, prove its full
delivery and disposition only the abandoned staging. No recovery
upload is needed for that verified intact frontend. An ambiguous
classification requires stopping until identity, allocation, settings
and chunk inventory agree. Only a verified candidate with **zero**
stable bytes can use the clean `pre-recovery` and `staged-recovery`
resource model. A separately authorized frontend-only recovery uses
`node tools/observe_europe_prelaunch.mjs --frontend-recovery --output "$settled"`
to bracket frontend management resources and verify both module certificates
without querying backend payment authority or requiring a fresh game head.
Pair it with fresh controller-authenticated storage, controller and chunk
observations. Both recovery gates still require the exact compatible Rules20
backend module, frozen recovery bytes and frontend peak affordability.
ReserveProtection or a backend balance below the candidate-maintenance
window does not stop restoration of certified frontend delivery. Preserve
backend protections, and verify that the restored frontend withholds
payment preparation when current backend authority is unavailable.
A confirmed clean recovery still needs signed HTTP and browser closeout.
Apply the zero snapshot and staging policies below.

### Snapshot and staging inventory

Prelaunch uses zero retained on-chain snapshots after completed installation
and acceptance. Routine frontend deployments omit snapshot creation. Keep
the immutable executables, certified asset inventories and off-chain recovery
evidence. If an inventory contains a snapshot, record its purpose, compatible
epoch, byte count, expected storage charge and freezing effect. Identify any
unique state-recovery backup before proposing retirement. Removing a
snapshot with unique recovery value requires explicit approval and verified
replacement evidence where available.

At authenticated preflight and closeout, check **both** canisters. Use the
authorized scoped `dfx_europe` wrapper and the
[read-only management Candid](../../tools/fixtures/deployment_storage_readonly.did).
Save the outputs with a UTC timestamp in an existing local `audit_dir`.
Compare their content and memory accounting across the operation.

```sh
did=tools/fixtures/deployment_storage_readonly.did
date -u +%FT%TZ > "$audit_dir/observed.utc"
for id in s2jxj-liaaa-aaaas-amynq-cai s5ir5-gqaaa-aaaas-amyna-cai; do
  args="(record { canister_id = principal \"$id\" })"
  dfx_europe canister call aaaaa-aa list_canister_snapshots "$args" \
    --network ic --candid "$did" --output json > "$audit_dir/$id.snapshots.json"
  dfx_europe canister call aaaaa-aa stored_chunks "$args" \
    --network ic --candid "$did" --output json > "$audit_dir/$id.chunks.json"
  dfx_europe canister call aaaaa-aa canister_status "$args" --query \
    --network ic --candid "$did" --output json > "$audit_dir/$id.storage.json"
  jq '{snapshot_count: length,
       snapshot_bytes: ([.[].total_size | tostring | gsub("_"; "") | tonumber] | add // 0)}' \
    "$audit_dir/$id.snapshots.json"
done
```

Record the snapshot count and sum of `total_size` for each snapshot list.
Corroborate those counts and bytes against `memory_metrics.snapshots_size`.
At closeout verify zero snapshots, zero snapshot bytes, empty chunk lists
and zero `wasm_chunk_store_size` on both canisters. Apply the same residual
chunk checks after an abandoned installation. A nonempty inventory requires
a documented disposition before closing. Record stable memory separately
from snapshots and temporary staging. Calculate the estimated freezing
requirement from authenticated idle cycles/day and the configured freezing
period, and retain the result alongside the replica's actual resource
admission outcome.

```sh
# Routine zero-retention closeout after inventory capture.
for id in s2jxj-liaaa-aaaas-amynq-cai s5ir5-gqaaa-aaaas-amyna-cai; do
  jq -es 'length == 1 and (.[0] | type == "array" and length == 0)' \
    "$audit_dir/$id.snapshots.json" &&
  jq -es 'length == 1 and (.[0] | type == "array" and length == 0)' \
    "$audit_dir/$id.chunks.json" &&
  jq -es 'length == 1 and (.[0].memory_metrics |
         (.snapshots_size | tonumber) == 0 and (.wasm_chunk_store_size | tonumber) == 0)' \
    "$audit_dir/$id.storage.json" || exit 1
done
```

### Installed Field Guide follow-up

The [immutable frontend bundle](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-field-guide-followup-2026-12-01) retains the installed executable
and the immediate Field Guide recovery frontend. Repeat the fresh resource
and controller preflight for each authorized maintenance operation.
[Production acceptance](../../evidence/B2Z/development-programme/RULES20_FIELD_GUIDE_FOLLOWUP_PRODUCTION_2026-12-01.md)

## Rules20 prelaunch release

The combined Rules20 capped-Trickle backend remains installed after the
ordinary drained transition. The original combined developer frontend is
retained as historical executable evidence. The direct-root developer
fallback and public-launch frontend are separately frozen.
[Backend activation](../../evidence/B2Z/development-programme/RULES20_EUROPE_PRODUCTION_2026-11-28.md) ·
[Recovery procedure](RULES20_RELEASE_PREPARATION.md)

## Backend and epoch changes

Use separate approval and an exact same-canister rehearsal. Preserve the
paid head, authorization registry, receipts, source position, historical
publication bytes and ordered payment inputs. A durable transition record
can change which decoder is allowed to recover. The current epoch requires the exact compatible Rules20 pair.
Keep the older executables with their historical compatibility boundaries. A Wasm file restores executable software.
Recovery of lost heap or stable memory requires its own verified state
recovery mechanism. Create a production snapshot only on explicit owner
request. Never reinstall a paid canister.

Before an authorized production operation, check fresh and settled cycles,
source and lifecycle health, treasury status and required reserves. Record
permission or observation gaps. Controller settings, funding, transfers,
treasury interventions and Full Speed each require their applicable owner
authorization. [Treasury route](PRELAUNCH_SELF_FUNDING.md) · [Owner sign-in](B2Z_PRELAUNCH_TRICKLE.md#owner-sign-in-acceptance)

## Historical procedures

The earlier asset-only procedure applies to the predecessor asset-canister
architecture. Its exact commands, November snapshot retirement policy and
historical Rules7–Rules16 qualification context are retained at the
[pre-consolidation operator record](https://github.com/aodl/balls-2-the-wallz/blob/315fe2ff1ff873c16e8f693025cc625b0ae59cab/docs/operations/S14_OPERATOR.md).
Initial installation and reset-era records are [historical](S14_OPERATOR_HISTORICAL.md).
