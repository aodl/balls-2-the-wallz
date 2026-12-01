# European frontend deployment economics

**1 December 2026.** Compact actions remains integrated and qualified. The
frozen raw executable and exact Field Guide follow-up recovery remain the
approved pair. The evidence below supports a **921B-cycle frontend starting
balance** for a future raw upgrade with immediate affordable recovery, subject
to fresh verification. Both canisters remain on their previously installed
modules. The investigation used read-only production observations and disposable
mutations. [Frozen release](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01) · [Original reserve hold](RULES20_COMPACT_ACTIONS_PREFLIGHT_2026-12-01.md) · [Rejected installation](RULES20_COMPACT_ACTIONS_INSTALL_ATTEMPT_2026-12-01.md) · [Machine-readable measurements](frontend-deployment-economics-2026-12-01.json)

## Cause and accounting

The replica rejected `install_chunked_code` during **execution prepayment**.
The application hook never ran. The operator's freezing-plus-450B test
covered the intended spending budget, but omitted the simultaneous effects
of the staging debit, the staged-memory footprint and install prepayment.
The standard high-balance rehearsal measured net expense after the refund.
It also started with a fresh embedded frontend whose reported stable memory
omitted the **75,890,688 bytes** retained on mainnet. Historical records
describe the same-ID upgrade from a mutable asset canister. The observed
stable allocation is consistent with surviving legacy storage. This audit
did not inspect its contents. [Replica install prepayment](https://github.com/dfinity/ic/blob/8aa8519624f131c98ce87f51d04fdd4937b1d959/rs/execution_environment/src/canister_manager.rs#L749-L775) · [Embedded migration record](../rules13-context-structures/embedded-frontend/production/REPORT.md)

The frontend's certified subnet record supplied 13 node keys. Registry
history identifies replica revision `8aa8519624f131c98ce87f51d04fdd4937b1d959`
at the attempt. For that 13-node Application cost schedule:

- **Ingress.** The effective canister pays 1.2M cycles per ingress message and
  2,000 cycles per byte of the signed envelope. This includes extra bytes
  beyond the chunk and management Candid arguments.
- **Chunk upload.** The replica charges 200M management instructions per call
  before computing and checking the chunk hash, including a duplicate call.
  Unique entries each occupy a 1 MiB store slot. The raw run measured
  170.637B cycles of staging debit, including 15B cycles for these upload
  instructions. That excludes temporary storage freezing from sunk costs.
- **Storage and freezing.** Staging 75 chunks adds 78,643,200 bytes, about
  2.009B cycles/day in storage and 60.275B in estimated 30-day freezing.
  The replica computes charging from live allocations, message memory, subnet
  factors and reserved balance. A management status idle-rate calculation is
  an estimate of that admission floor. Clearing the store releases the
  staged footprint. Ingress and accrued storage charges stay spent.
- **Install, refund and cleanup.** The 300B Wasm32 instruction limit has
  2B-instruction slices. The local install round withdrew 300.005B execution
  cycles plus 6.712M ingress cycles. On raw success, the balance rose back by
  284.964B after the first round, leaving **15.047B** net install-call debit.
  Recovery used a warm already-installed raw binary and cost less to
  execute. Local store cleanup drew 1.512M cycles. On mainnet the
  rejection-to-cleanup settled window drew 20.902M cycles including reads and
  other intervening charges. It is a balance comparison across calls.
  [Replica tariff and limits](https://github.com/dfinity/ic/blob/8aa8519624f131c98ce87f51d04fdd4937b1d959/rs/config/src/subnet_config.rs) · [Ingress, charging and refunds](https://github.com/dfinity/ic/blob/8aa8519624f131c98ce87f51d04fdd4937b1d959/rs/cycles_account_manager/src/cycles_account_manager.rs) · [Refund at install completion](https://github.com/dfinity/ic/blob/8aa8519624f131c98ce87f51d04fdd4937b1d959/rs/execution_environment/src/execution/install_code.rs)

The reported mainnet shortfall of **75,984,683,718** cycles at a
**658,800,322,734** starting balance reconstructs **734,785,006,452** cycles
for the attempted raw install. The rejection sample was **170.689B** below
preflight with **264.095B** estimated staged freezing. It implies about
**300.001B** additional install-call availability. The direct disposable
prepayment measurement above explains the small sampling difference. The
observed failed upload and cleanup debit was **170.710B**. [IC0207](https://docs.internetcomputer.org/references/execution-errors/#install-code-not-enough-cycles)

## Measured constrained balances

On PocketIC 16.1.0 with normal Application costs and production instruction
limits, a zero-filled **75,890,688-byte** stable-memory fixture matched the
live allocation without reading or copying production state. Staged raw
freezing was **264.092B** and the raw rejection at the historical starting
balance asked for **75.943B** more. Each candidate and recovery install-call
boundary failed at one cycle below its measured threshold and passed at the
threshold. A fresh fixture also completed each entire pair at its calculated
starting balance without adding cycles between the two upgrades. The
machine record includes the exact intermediate balances and refunds.

| Candidate / recovery transport | Single install minimum | Same-ID pair minimum | Candidate net debit | Recovery net debit |
| --- | ---: | ---: | ---: | ---: |
| Raw / raw | 734.741B | 920.423B | 185.686B | 181.314B |
| Gzip / raw | 728.462B | 914.113B | 181.012B | 181.314B |
| Gzip / gzip | 728.462B | 907.836B | 181.012B | 181.006B |

Candidate compression cut delivery from **77,761,319 bytes and 75 unique
chunks** to **75,626,989 bytes and 73 unique chunks**. Staging debit fell from
**170.637B** to **165.966B**, staged memory from **310,750,917** to
**308,653,765 bytes**, and estimated staged freezing from **264.092B** to
**262.485B**. Neither the raw pair nor the gzip pair shares a chunk at the
tested 1 MiB alignment. Keeping a staged set waiting adds about 2B cycles/day
and 59–60B temporary freezing, on top of existing storage. A separate
same-subnet store would need access control and its own cycle and storage
budget. This study uses the existing canister and clears temporary chunks.
[Management chunk-store semantics](https://docs.internetcomputer.org/references/management-canister/)

The compressed bodies decompress to the frozen exact raw bytes using Node
24.15.0 and zlib 1.3.1-e00f703 at level 9. The replica attested the
**delivered-byte SHA-256** as the installed module hash. The measured
delivery identities below are proposed options. The signed-off release
inventory remains pinned to its raw hashes.

| Gzip delivery | Bytes | Installed module SHA-256 |
| --- | ---: | --- |
| Candidate | 75,626,989 | `1b95da101fb2a01f10af64cd12d8e1f25bbc12b167a1074a0f08e65ac2c5acf9` |
| Recovery | 75,624,380 | `f39de9fc8d3abf187535ad1dfe81a291305aa08b7d9b329194deece7f764d7eb` |

The gzip candidate served **43 assets, 50 GET representations and 43 HEAD
checks** with exact bodies, CSP and certified proofs in PocketIC, including
the app, index, stylesheet and branded 404 asset. The local gateway
disconnected before completing the inventory and route suite. Full gzip
delivery qualification remains blocked by that incomplete run. The economic
rehearsals for both gzip paths completed independently.

## Current balance and budget

At **13:53:13.100 UTC**, the settled frontend held **487.943B** cycles and
the backend held **1,261.352B liquid**, with Trickle and open admission.
To project a starting balance, the model adds the **43,592,672-cycle**
disposable-to-live raw threshold difference to each leg of the measured pair,
then rounds up to the next whole billion and retains the existing 450B
allowance above freezing. These are budgeting targets conditioned on fresh
resource, artifact, tariff and maintenance checks. The replica remains the
authority on actual admission.

| Frontend option | Starting balance target | Additional cycles at observation | Indicative ICP before fees |
| --- | ---: | ---: | ---: |
| Exact approved raw pair | 921B | 433.057B | 0.29411652 |
| Gzip candidate, exact raw recovery | 915B | 427.057B | 0.29004155 |
| Gzip candidate and gzip recovery | 908B | 420.057B | 0.28528740 |

The CMC quote was certificate-verified against its native rate leaf.
The **13:49 UTC** market rate was **1,472,400,000,000 cycles per ICP**,
observed at **13:53:14.834 UTC**. The estimates exclude Ledger fees. The
raw pair preserves the approved executable identities. Gzip savings are
small against the starting balance and require a separate decision on
the new installed identities. [CMC interface](https://github.com/dfinity/ic/blob/8aa8519624f131c98ce87f51d04fdd4937b1d959/rs/nns/cmc/cmc.did)

The backend calculation remains separate. The higher of the two recent
settled net decline rates was **7,845,641 cycles/s**. Using the established
26-minute window adds **12.239B** above the **1.250T** re-entry threshold.
The backend was **0.887B short** of that bounded requirement at the sampled
time, although admission remained open. A later decision needs a fresh
sample and an allowance for the actual bounded window. The compiled 1.000T
protection, 1.250T entry and 1.350T Full Speed reserve remained intact.

## Snapshot and storage audit

Both authenticated inventories were empty at **13:52:46 UTC**. The
management memory metrics confirmed zero snapshot bytes and zero chunk-store
bytes. Both canisters had best-effort allocation, zero reserved cycles and
a 30-day freezing setting.

| Canister | Snapshots / bytes | Chunks / bytes | Reported memory | Storage/day | Total idle/day | Estimated freezing |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Frontend `s2jxj-liaaa-aaaas-amynq-cai` | 0 / 0 | 0 / 0 | 232,111,143 B | 5.930B | 6.794B | 203.820B |
| Backend `s5ir5-gqaaa-aaaas-amyna-cai` | 0 / 0 | 0 / 0 | 50,901,134 B | 1.300B | 2.164B | 64.933B |

The storage calculation uses 317,500 cycles/GiB/s with a separate 0.864B/day
base charge. Zero retained snapshots and staged chunks carry zero additional
storage charges. The previous retirement of 1,010,671,824 snapshot bytes
saved **25.821B/day** and **774.621B** in estimated freezing. The live
frontend stable allocation is distinct from snapshots and accounts for
about **1.939B/day** and **58.166B** estimated freezing. Its possible
retirement is a separate state-preservation decision. Off-chain evidence
and immutable recovery executables are retained. [Historical snapshot retirement](../rules15-interaction-polish/SNAPSHOT_RETIREMENT.md) · [Updated audit procedure](../../../docs/operations/S14_OPERATOR.md#snapshot-and-staging-inventory)

## Incremental deployment case

The 77,761,319-byte raw candidate includes **74,078,792 bytes of FLAC**,
**91,023** other media, **1,780,922** other identity assets and **501,955**
duplicated gzip representations. Its code section is **1,181,993** bytes
with **126,634** remaining bytes of framing, metadata and implementation
data. The certified inventory contains all 99 representations. Each of the
last two releases changed only app, index and stylesheet variants. Field
Guide follow-up changed **1,843,887 bytes** and compact actions
**1,847,703 bytes**. Full Wasm replacement repeatedly transports the
unchanged audio.

The pinned DFINITY certified-assets **v1.0.0** probe measured **5.158B**
to install empty. With governance-mode staging, a disposable three-path
sync published the exact changed compact bytes for **3.822B**, and
re-uploading the exact previous values cost **3.815B**. The old content
remained visible until commit and an unrelated principal was denied.
The raw HEAD call returned a body, so the stock path failed that aspect
of B2Z's HTTP contract. Full routes, gateway behaviour, stable-state
migration and the complete inventory need separate qualification.
[Official release and interface](https://github.com/dfinity/certified-assets/tree/beca5e90fb23eb2de017a82c86c669776027606b)

A full external seed has **76,452,692 payload bytes**. At the measured
subset's per-byte rate plus empty install, the estimate is **163.1B**
in initial net debit. A same-ID continuity bridge, production peak
prepayment, temporary coexistence, stable layout, full HTTP verification
and rollback remain separate one-time costs. On bytes alone, one subsequent
update saves roughly **177B** against gzip replacement. A bridge costing
another full frontend deployment moves the indicative break-even to about
two updates. These estimates exclude engineering and future storage spend.

A minimal B2Z extension can preserve the existing certified HTTP code and
add controller-only content-addressed staging with one atomic manifest
promotion and an explicit previous-release pointer. Versioned mutable
asset URLs are required to keep an in-flight HTML load consistent across
promotion. A single full content set costs approximately **1.953B/day**
and **58.596B** of 30-day freezing before code, heap and legacy stable
memory. Holding two generations with the measured delta and shared
unchanged payloads adds around **0.047B/day** and **1.416B** freezing.
A retained version pointer would avoid re-uploading rollback bytes.
The extension and the official route both need same-ID migration and
recovery proof, deterministic manifest and asset verification, CSP,
certified GET/HEAD and fallback parity, and all original assets intact.
Neither architecture is an immediate successor of the approved candidate.

## Local regression and future preflight

The [disposable runner](../../../tools/rehearse_frontend_affordability.py)
checks the pinned PocketIC executable, exact source payload hashes,
constrained admission and same-ID recovery. Use the immutable candidate's
release assets in a local bundle directory.

```sh
python3.11 -B tools/rehearse_frontend_affordability.py \
  --pocket-ic "$pocket_ic_binary" --bundle "$bundle_dir" --output "$local_results"
python3.11 -B tools/frontend_deployment_budget.py \
  "$local_results/rehearsal.json" "$settled_resource_observation" \
  --failed-attempt-start 658800322734 --replica-reported-shortfall 75984683718 \
  --backend-window-allowance 12239199960 --cycles-per-icp 1472400000000
```

Before a separately approved attempt, reverify the installed and recovery
identities, current subnet and authenticated storage, snapshot and chunk
inventories. Match stable footprint and the peak phase in the local
rehearsal. Check staged freezing and the maximum install prepayment for both
legs before code upload. Recheck remaining affordability after staging,
then compare the resulting installed identity and certified inventory.
Keep the earlier failures distinct and preserve the post-install snapshot
and empty-store checks. The production installation remains pending.
