# Rules18 operating-cost investigation

## Decision

The measured change is a small, compatible optimisation. The ordinary two-Ball checkpoint fell from **4.282B to 4.081B cycles (4.7%)**, the paid path from **7.716B to 7.254B (6.0%)**, and the matched protected window from **199.1B to 166.5B per day (16.4%)**. The candidate left the two-Ball and paid publications, state, events, scores and receipt bytes identical. At those costs, continuous Trickle still projects to roughly **3.72T cycles per day**. Review a reversible internal representation for the Reservoir bitmap before selecting a production upgrade. The size control brought the same two-Ball simulation workload to **0.433B cycles per tick**, close to the tenfold target. The control is an alternate disposable world with relocated Reservoirs. A release candidate must preserve the original exact world and public bytes. Keep the 60-second fallback and reserve and payment protections in place.

## Source and method

- Qualified baseline was `aeb9cd3fb04426b9851383dae490b6f873e43388`. The unchanged installed developer-speed Wasm used for the release baseline was SHA-256 `e23f01ebb66685a5e25bdcc31b0ed5341aa6afe4cd9ad1a8a11a3b502ea7e993`. The first measured candidate was `cefb4cc8034424bbb0a5ed3f75d7ae62532a3b4f`, Wasm SHA-256 `9ddecf0960f5d117f31aeb5073a166c3a76b549de75c4caed2917a0177055d64`. The profiling build had SHA-256 `ff9c79b80c119b22c02671b13e207bd01634104c0f4809670095926e01f7e42f`. It is excluded from public-launch compilation.
- The starting body came from the previously authenticated production publication at segment 17529. Its saved world SHA-256 is `25c2bb87e0ebeabd2f93bd4295e3296fb2e7ffba26b6a2c5cd3dc420f1bf3f10`. The fixture rebinds the empty delegation registry to its disposable receiver and establishes a local authenticated DTR epoch. It uses a fixed consensus clock, the pinned PocketIC, Ledger and Index and valueless funds. Production certificates, previous epoch metadata, Ledger transactions, account history and grants were outside the fixture.
- For a release comparison, the harness installs the same seed, sets disposable liquid headroom and upgrades to each exact uninstrumented release before measurement. The active runs use one logical tick per checkpoint with a 512-work slice. Ordinary runs discard two start-up checkpoints and meter four consecutive ones. Background runs cover 900 simulated seconds. Wasm instruction spans cover individual synchronous messages. Nested measurements overlap.
- The cycle model uses a standard 13-node Wasm32 subnet, one cycle per instruction, 5M per charged update, 260,000 for an inter-canister call and 1,000 per transmitted byte, with resource and storage charges added independently. PocketIC net balance deltas are recorded alongside the model and capture costs outside the instrumented spans. Individual IC system message charges are aggregated in the net balance deltas. [Official IC cycle costs](https://docs.internetcomputer.org/references/cycle-costs/)

## Checkpoint cost

The matched production evidence totals **6.05579T cycles over 1,369 checkpoints and 2,738 working callbacks**. The four existing phase counters cover **3.142B instructions per checkpoint**, leaving **1.282B cycles** in other work and charges. The local two-Ball profile has no Index or treasury event in its 40-second active sample. It spent **4.287B** net per checkpoint, of which the complete driver accounted for **4.243B instructions**. The exact installed counterpart spent **4.282B**.

| Ranked local component | M instructions per ordinary checkpoint | Scope |
| --- | ---: | --- |
| Step | 1,167 | 529M in the kernel step span, including continuation generation and canonical encoding within that operation. The rest includes DTR proposal, validation, commitments and encoding. |
| Coordinator reconstruction | 797 | Restore validates the stage/cursor, committed head and canonical coordinator image. It excludes loading the initial stable chunks. |
| Persist | 785 | 273M publication preparation, 132M image SHA-256, 87M image/current stable writes, 42M serialising the image, 44M duplicate artifact SHA-256, plus other checks, world decode and retention. |
| Seal | 694 | 137M specifically inside the kernel begin span. The balance includes input/manifest commitments and stage/record handling. |
| Publish | 532 | DTR commits the completed output and checks the complete manifest and reservation. |
| Other driver work | 267 | Stable image reads and image-commitment checking, root reads/validation and a world decode for the idle check. Whole-span residual after the ranked rows. |
| PocketIC net over full driver | 44 | About 22M per working callback. Includes outer timer/message accounting and other work outside the instrumented driver. |

In that two-Ball window, each publication took two callbacks. Each checkpoint read about **1.98 MB** in **123** stable blob chunks, wrote about **1.98 MB** in **122** image/current chunks, and wrote another **291 KB** in **20** retained chunks. The profiler recorded 513 allocated stable pages at each endpoint. When retention was saturated, the same workload removed one about 291 KB retained publication per checkpoint. It spent **4.333B per checkpoint** including one Index poll in the four-checkpoint window. Neither sample grew its stable page allocation. Certification itself was below 1M instructions. Preparing and committing the certified catalog and artifact descriptors were the significant costs.

Against the production counters, the local driver supplies about **1.064B instructions per checkpoint** outside Seal, Step, Publish, and Persist. The local surplus over the driver was another **0.044B**. As a check on scale, applying the disposable Index and treasury marginal costs to the production counts of 2,003 Index requests and 401 treasury runs gives about **0.14B per checkpoint** including estimated storage. It is an estimate across two environments. Production counters aggregate request payloads, infrastructure charges, storage reservation, retries and work at different adaptive speeds.

## Workloads

| Workload | Players / Cannons / live Balls at seed | State bytes at seed | Measured baseline | Measured candidate |
| --- | --- | ---: | ---: | ---: |
| ReserveProtection | 1 / 2 / 2 | 274,950 | 199.065B/day | 166.487B/day |
| Idle, no moving Balls | 1 / 2 / 0 | 254,492 | 146.447B/day | 130.591B/day |
| Two Balls | 1 / 2 / 2 | 274,950 | 4.282B/tick | 4.081B/tick |
| Moderate | 5 / 6 / 14 | 278,660 | 4.457B/tick | 4.250B/tick |
| Large | 15 / 16 / 86 | 293,550 | 5.302B/tick | 5.081B/tick |
| Paid join and ensuing checkpoint | 1 / 2 / 2, ends with 3 Balls | 274,950 | 7.716B total | 7.254B total |
| Compact-bitmap size control | 1 / 2 / 2 | 25,215 | 0.433B/tick, profiled | — |

Added players in the synthetic workloads each bring a Cannon, Reservoir and a separate territory patch. Relative to the instrumented two-Ball baseline (4.287B), the moderate and large workloads cost about **4%** and **24%** more. The kernel step span grew from **529M to 623M and 1,106M instructions**. The tested Large case remained at two callbacks and 400–413 work per checkpoint. This measures combined entity and territory scaling across these scenes. Independent prices for one more player, Ball or structure require separate one-variable controls. Boundary-heavy interactions, larger artifacts and extra callbacks can produce a different slope.

The size control moved the same four Reservoirs to unoccupied low-index cells. The bitmap shrank from **249,751 to 16 bytes**. The work sequence stayed at 333, 338, 333, and 333 units and ordinary checkpoint callbacks dropped from two to one. The kernel step span fell from 529M to 82M, coordinator restore from 797M to 36M, Persist from 785M to 76M, and image/current writes from about 1.98 MB to 107 KB. This demonstrates the cost of repeatedly processing the large bytes and the additional callback they force. The measured control changes Reservoir positions and state identity. The proposed production change would preserve both.

The paid comparison uses a real disposable transfer and the official Index implementation. In the exact baseline **1.010B cycles** elapsed through admission and **6.705B** over the rest of the window including the checkpoint. It required three working callbacks, 588 units of checkpoint work and two Index polls across the entire 60.75-second window. The candidate used **0.935B** through admission and **7.254B** for the complete window. These decrements include the ordinary background work that ran in those windows.

## Protected cost and fallback

The last matched production estimate was **256.8B/day** with zero checkpoints. The recorded controller observation at 20:04:53 UTC on 24 November showed 888.7B liquid cycles, ReserveProtection and closed admission. Treasury conversion was enabled and idle, with 100,000 e8s observed against a 10,000 e8s fee and a 1,000,000 e8s minimum conversion amount. There were zero credited cycles in the matched interval. The signed management observation reported **2.13B/day** of management idle burn. The local exact release measured **199.1B/day**, and the instrumented controls measured **202.5B/day**. The instrumented root and source differ from production because the disposable history and transition metadata are smaller. Counts below are differenced against the same baseline window.

| Separated local component | B cycles/day | Comparison |
| --- | ---: | --- |
| Index polling plus reconciliation | 130.24 | Disable fallback on the disposable harness only. Fifteen polls become zero. |
| Protected driver wake-ups | 50.83 | Pause the disposable driver. Fifteen otherwise no-work timer wakes disappear. |
| Treasury worker | 6.29 | Pause treasury in the disposable canister. Three balance and three fee queries disappear. Health sampling remains. |
| Residual after these separate differentials | 15.15 | Includes storage, shared timer/health overhead and sampling effects. The remainder is unallocated. |

Per empty Index poll, net cost was about **90M**. Metering recorded approximately five root reads and five durable root writes per poll across the request, lease, and reply work. For the protected driver, the measured work was three root reads per wake, about **16.8M** inside the driver span and **35.3M** in the paired balance difference. Treasury spending of ICP and cycles credited from conversion were absent in these samples. With a full 16-publication current-plus-retained set the instrumented protected rate rose to **225.6B/day**, about 23.1B above the starting protected fixture with the same 15 polls and three treasury runs. Average durable root size grew from 17.6 KB to 22.2 KB, while management idle burn was about 2.25B/day. The remaining **31.2B/day** difference to the production protected slope is unallocated. Production transition metadata, account history in Index replies and subnet execution conditions were outside the matched control.

A ten-minute fallback could avoid up to 90% of scheduled polls with no other wakes, or around **117B/day** at the measured local empty-page cost. It would add up to nine minutes of scheduled payment detection delay before Index lag, query time, outages or downstream processing. The recorded production source has Event Horizon unset. Even after a separately reviewed reliable notification path exists, lost notifications and outages would still be bounded by the independent fallback. Keep 60 seconds and optimise the same poll path.

## Per-tier planning estimate

The model keeps the observed one-tick checkpoint configuration at every tier. Each active row uses measured quiet two-Ball cost times nominal checkpoints plus a background allowance. The baseline active allowance is 0.206T/day, from the measured protected production slope less the disposable protected-driver differential. The candidate active allowance is 0.190T/day, crediting the roughly 16B/day saving measured in the idle pair. The candidate protected row applies the 32.6B/day local difference to the production slope. These are 30-day constant-load scenarios. Queue size, new payment work, changes in retained data and performance-limited rates affect achieved costs. Daily-tariff and lifecycle boundary work is outside these short recurring-cost controls.

| Adaptive tier | Ticks/s | Baseline T/day | Baseline T/30d | Candidate T/day | Candidate T/30d |
| --- | ---: | ---: | ---: | ---: | ---: |
| ReserveProtection | 0 | 0.257 | 7.70 | 0.224 | 6.73 |
| Trickle | 0.01 | 3.906 | 117.18 | 3.715 | 111.46 |
| Lifeline | 0.05 | 18.706 | 561.17 | 17.819 | 534.56 |
| Survival | 0.10 | 37.205 | 1,116.15 | 35.448 | 1,063.44 |
| Conserve | 0.20 | 74.204 | 2,226.13 | 70.706 | 2,121.19 |
| Steady | 0.30 | 111.203 | 3,336.10 | 105.965 | 3,178.94 |
| Economy | 0.50 | 185.202 | 5,556.05 | 176.481 | 5,294.44 |
| Cruise | 0.75 | 277.700 | 8,330.99 | 264.627 | 7,938.81 |
| Normal | 1.00 | 370.198 | 11,105.93 | 352.773 | 10,583.19 |

## Candidate review and alternatives

The candidate reuses roots within a single synchronous message. It still reads the durable root and checks the lease on every continuation that crosses an await. It eliminates redundant artifact SHA-256 work after the publication builder has produced the digest, and uses the existing coordinator restoration SHA-256 for the stage image while still checking its stable chunk shape and lengths. The candidate preserves each durable write, input check, history byte and certification operation. It preserves Schema10, Adapter12, tariff and Ledger timestamp semantics and the existing pacing and funding policy. Its production change is limited to the backend host.

A tenfold reduction from the observed 4.42B requires about **0.44B per checkpoint**, or another **3.64B off the measured candidate**. The size control demonstrates that the existing kernel can approach that cost with the same work counts when it carries a compact body. It leaves the cost of hashed, canonical original production bytes in an equivalent implementation to be measured.

The preferred next design is to keep the exact public Schema10 bitmap and certified artifacts, while storing the sparse terrain and unchanged canonical bodies once and reusing their verified identity in the host. Evaluate reversible compact internal encoding against a less invasive serializer/hash-span cache first. The higher-reach option changes private coordinator/stable layout and requires a versioned reader, complete older-state restoration, and immutable artifact verification before every delivery. The smaller option cuts repeated encoding and hashing while keeping the durable layout. Require an exact byte comparison for the original high-index Reservoir sites, paid inputs and time facts before choosing either. Avoid changes to pacing, public schemas, artifact identities or retention to obtain a smaller figure.

For protected expenditure, a second engineering path is to reduce the timer messages and repeated stable root work per 60-second poll. Quantify it through the existing coalescing, retry, missed-notification and Index-outage tests before adopting it. The measured opportunity is in reconciliation and timer execution. The management idle storage figure accounts for less than 1% of the recorded protected rate.

The design target also gives a planning scale. At 0.44B per checkpoint and the same projected background allowance, Trickle would cost about **0.57T/day** or **17.1T/30 days**. That scenario requires qualification on the original world.

## Qualification

- The local exact release comparison matched **72 files byte for byte** across protected, two-Ball, moderate, large and paid runs. The candidate and baseline also independently replayed **13 measured checkpoints each** using the exact sealed input ranges, official indexed transfer bytes and certified elapsed-time facts. The Rust replay used a separate work slice of 101. Each capture verified the local BLS certificate, the canister path, the fixed virtual clock, the certified catalog and all artifact chunks.
- The signed Rules17-to-Rules18 Ledger rehearsal passed through delegated grant, manual and delegated transfers, rejected cases, the pending-input upgrade, daily prices, historical receipts, Index ordering and independent authenticated replay at head 16. Installed regressions for Index lag and pagination, late replies across an upgrade, the injected reply trap with fallback recovery, and upstream poke/fallback/replay all passed.
- Native host tests passed **61/61**. Developer pacing unit tests passed **11/11**. Public-launch compilation passed and compile-time exclusion of disposable profiling and the temporary developer-speed feature passed. The uninstrumented candidate and installed release exported the same **78 Wasm symbols**.
- The formatted backend at `894939d4c79c5b88c1b63207acd31296c4c46bb9` produced Wasm SHA-256 `0a71c80ff63391fa434fea125d86aa006b5325f8ff3962533a3f3f3c496685c3`. A Python 3.11 repeat matched all 24 captured files and exactly reproduced the measured protected and ordinary two-Ball costs. The separate idle pair matched its four captured files. The disposables verified open admission at Survival with no moving Balls and closed admission below the ReserveProtection floor.
- The 11 hosted passes apply to qualified `master`. The candidate is a local prototype for review. The published developer workflow pins the currently installed backend hash. A future integration candidate will require a reviewed artifact identity and the standard, financial and developer-speed hosted workflows on its exact revision.

## Reproduction and evidence

The [profiling runner](../../../tools/profile_rules18_cost.py) verifies pinned PocketIC, Ledger, and Index artifacts before starting. Use Python 3.11 and the project Rust lockfiles. On the instrumented baseline commit `3bc5dc486791ce4b9fccd293feed448ee9861f0a`, build the seed using `cargo build --manifest-path canisters/runtime-lab/Cargo.toml --release --target wasm32-unknown-unknown --locked --offline --features cost-profile,developer-speed` and save that Wasm outside the Cargo target. With the same certified seed body, run the matrix locally against the exact baseline and candidate by passing each as `--measure-wasm`. Supply `--compare-to` for a strict byte comparison against the baseline output. Use the instrumented seed alone for phase metering, the sparse bitmap control, and disabled-work control arms.

Raw evidence is under `.work/rules18-cost/` in the development worktree. The key directories are `baseline-v2` for spans and controls, `scaling` for moderate, large and aged protection, `compact` for the size control, `exact-release` and `exact-replay` for uninstrumented baseline runs, `candidate` for the matched comparison, and `latest-admission` and `exact-idle` for the idle pair and final tier checks. `byte-equality.json` records the exact release artifact comparisons. The source and financial regressions are under `installed-regressions` and `financial-and-traps`. The previously signed and certified production evidence is under `.work/production-operating-cost/`.
