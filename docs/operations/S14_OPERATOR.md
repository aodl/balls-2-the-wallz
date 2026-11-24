# Installed European game — frontend updates

## Current pre-launch recovery policy

Create a production canister snapshot only when the owner explicitly requests
one. During pre-launch, an ordinary frontend-only upgrade does not require a
snapshot. This policy supersedes snapshot requirements in earlier release plans.
Keep the immutable source and Wasm artifacts and any off-canister archives.

Before an authorised frontend-only upgrade, rehash the exact candidate and the
known-good predecessor Wasm, confirm that both work with the live backend
epoch, and retain the bytes needed to reinstall the frontend software through
the qualified same-ID chunked **upgrade** path. Budget for the candidate upgrade,
one compatible recovery upgrade, temporary chunk storage and contingency using
the current cycles and freezing requirement. Verify the installed hash and
certified delivery after each installation. Keep the backend running.

For an explicitly authorised embedded frontend upgrade, use the existing
`codex_local` DFX controller identity and target the existing frontend
canister ID with `dfx canister install --mode upgrade --wasm`. DFX authenticates
the management request through that identity. A separate signing ceremony or
artifact signature is unnecessary. Use the command-scoped
`DFX_WARNING=-mainnet_plaintext_identity` acknowledgement documented below.

Backend and persistent-state changes still require a separately authorised,
rehearsed migration and a compatible recovery procedure that preserves live
state, paid history and source position. A stored Wasm restores executable code.
Recovering lost heap or stable-memory data requires a verified state recovery
mechanism. Preserve each epoch's decoder-compatibility boundary.

See the [November 2026 snapshot retirement record](../../evidence/B2Z/rules15-interaction-polish/SNAPSHOT_RETIREMENT.md)
for the first application of this policy.

## Historical European frontend: territory/control usability on Rules7

The later owner-approved assets-only frontend installation is complete. Exact
75-file inventory `e9b5c4be…` and served JS `97d8ee0b…` are independently verified;
backend module `612ad0d0…`, Rules7/configuration7 and source identity remain unchanged.
[Installation, actual browser acceptance and rollback evidence](../../evidence/B2Z/human-playtest-corrections/territory-and-controls/deployment/REPORT.md).
The audio trial/P09 limitation is unchanged. Keep the exact preceding audio74-file
frontend as rollback while Rules7 is active. This frontend approval does not authorize
Rules9 installation/preparation/activation, funding, payments or settings changes.
The entries below retain historical deployment and qualification context.


## Audio installed — prelaunch mainnet playtest, not general-release qualified

The owner subsequently authorized a reversible frontend-only mainnet audio trial.
See the [current preflight](../../evidence/B2Z/audio-mainnet-playtest/REPORT.md)
for exact candidate/assets, actual served rollback bytes and hosted conclusions.
Physical listening and device checks are trial outcomes; P09 remains FAIL and is
accepted only for this bounded trial. Six substantive hosted PASS, documented
public-hosting rights and demonstrated rollback readiness remain conditions.
All six gates now pass for74f0818. The owner declares active Suno Pro generation/
download from text-only prompts, without third-party audio uploads. Genuine local
rollback and restored browser authentication pass. The frozen74-file candidate is
installed; all73 public served hashes/headers and signed inventory match. Fresh
desktop/390/320 music/mute/fault smoke checks pass; live collision/launch events
were unobserved in the short Trickle window. Exact pre-audio rollback bytes remain
retained. No backend or financial mutation occurred. Never infer private use from
prelaunch status. See the linked report for exact hashes, limitations and rollback.

### Historical corrective qualification

The local audio correction uses application runtime `5a66aaf`, with later
qualification-only changes. Read the [corrective closeout](../../evidence/B2Z/audio-corrective-qualification/REPORT.md),
[QA matrix](../../evidence/B2Z/audio-corrective-qualification/QA.md) and
[physical listening/device procedure](../../evidence/B2Z/audio-corrective-qualification/MANUAL_ACCEPTANCE.md).
The previous published audio source c281828 has four substantive hosted PASS and
two FAIL; it is not qualified. New frozen bytes require all six exact-source
hosted PASS, representative performance/listening, rights/provenance and storage
cost review for general release. The corrective qualification task itself did not
authorize publication, installation or deployment; the later conditional trial
authorization above supersedes that deployment boundary only. Keep the existing
deployed rollback assets.

## Human-playtest corrective frontend (13 November 2026)

The owner-authorized exact frontend assets are deployed and independently
byte/header-verified. Source `7d6c8f6`, runtime `ca8b1f8`, JavaScript SHA-256
`9d45b94008d6f417c4d685c76d52b8a869af34c4b950aea395596ef13104014c`,
complete 16-file inventory SHA-256
`f85e3ddf9b1ed38dd7b441162f7579707b5e7ef1c10c0612d0990795cb46e99c`.
Read [production acceptance](../../evidence/B2Z/human-playtest-corrections/production/REPORT.md)
for actual live results and limitations. Use the maintained
[UX contract](../specs/B2Z_HUMAN_EXPERIENCE.md) and
[correction evidence](../../evidence/B2Z/human-playtest-corrections/REPORT.md).
Keep production backend `s5ir5-gqaaa-aaaas-amyna-cai`, its paid state, source,
settings, controllers and financial operation untouched. No ICRC-2 activation or
real payment is part of this qualification.

The runtime must distinguish latest authenticated financial authority from a
bounded completed historical playback interval. Cold acquisition may add one
retained-publication request and its state chunks within a two-second optional
budget. Missing/late history falls back once to the latest snapshot, never rewinds
an already visible world. Repeated HTTP/availability faults and typed SDK
`SysTransient` replica rejections retry automatically;
invalid signatures, binding, artifact or history conflicts remain blocked. An
explicit Retry verification establishes a new fully verified chain while retaining
the previous authenticated sequence floor. Public cycles/status are auxiliary;
financial freshness gates still apply independently of visible playback.

Before a separate deployment decision, require the fixed-H startup/recovery case
`playability_installed::human_corrections_certified_startup_and_transient_recovery`,
`verify_human_corrections.py`, the retained populated browser/clock/memo/hidden-return
regressions and all six substantive exact-source CI gates. Controlled lifecycle
input is not native hidden-tab/device evidence. Reuse the established normal
module for focused frontend experiments when its exact hash/source are proven;
compilation alone supplies none of the certificate/upgrade/financial evidence.

For native visibility qualification, use `verify_warm_browser.py --cdp` against
an ordinary disposable Chromium with debugging bound to loopback and its own
profile. The tool creates actual same-window tabs (Chromium 153's ordinary
Playwright `new_page()` creates separate windows), checks their window IDs and
requires real `document.hidden` transitions. CDP `no_defaults` avoids focus
emulation; do not disable sandboxing, throttling, BFCache or visibility policy.
Headless native visibility can qualify those observed lifecycle transitions,
while software rendering remains separate from hardware/device qualification.

Publish source through the owner's ordinary non-force Git operation, then inspect
the exact source's six conclusions. Freeze the clean frontend once with the
existing playability builder and verify every asset plus consumed upload policy.
No production assets are authorized by the correction task itself. A later owner
approval must identify the exact frozen JS/full-manifest hashes. Follow the
existing asset-only route below; do not rebuild or substitute a newer bundle.

Rollback, if separately authorized, restores the previously approved frontend
16-file set (runtime `b0f6c7a`, JS `42f30ead…`, complete manifest `216fac29…`) using
the existing route, followed by independent public-byte/header checks. It never
reinstalls, resets or upgrades the paid backend. Preserve the prior files/policy
before publication; do not claim rollback capability from a hash without the bytes.


The backend now contains **real paid gameplay and financial state**. This is the
current procedure. Never run the archived empty-target installation, constructor,
reset, activation or transition sequence against it.

- Backend: `s5ir5-gqaaa-aaaas-amyna-cai`.
- Frontend: `s2jxj-liaaa-aaaas-amynq-cai` / https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/.
- Expected subnet: `bkfrj-6k62g-dycql-7h53p-atvkj-zg4to-gaogh-netha-ptybj-ntsgw-rqe`, 13 nodes; refresh certified membership.
- Default receiving AccountIdentifier: `c58487869d46ef0494c7d7c0312b2760abb7164eafd23f0009a42b9545f53bde`.

Asset-only frontend publication requires explicit release-specific owner authority.
The approved final player-experience release and actual served verification are
recorded in [the current release report](../../evidence/B2Z/player-experience-refinement/visual-closeout/REPORT.md).
The [preceding ordinary fluid release](../../evidence/B2Z/fluid-player-experience/REPORT.md)
is the immediate complete asset-only rollback set.
The [tactical release](../../evidence/B2Z/tactical-polish/REPORT.md) is its retained
asset-only rollback set.
The [preceding player-centred release](../../evidence/B2Z/player-centred-live/REPORT.md)
remains rollback/history evidence.
That completed publication does not grant standing authority for future releases. Backend controller access
is not upgrade authority. No backend install/upgrade/reinstall, stop/start,
transition, migration, controller change, ICP/cycle transfer, cycle purchase,
new canister or former-deployment operation is part of this procedure. Normal
existing autonomous processing continues. Do not pause gameplay for an asset update.

Read [STATUS](../../STATUS.md), the [current frontend release report](../../evidence/B2Z/human-playtest-corrections/production/REPORT.md) and the normative
[human-experience contract](../specs/B2Z_HUMAN_EXPERIENCE.md). Changes to controls,
flows, statuses, handoff, rendering or playback must identify affected UX IDs,
update intentional contract changes and execute corresponding regressions.

## Previous frontend and retained rollback boundary

The previous player-experience release used clean frozen runtime `b0f6c7a…`, qualified
source `d0d613e…`, served JS `42f30ead…` and exact sixteen-file manifest `216fac29…`.
All six substantive gates passed in run 43172629735. It was published on
12 November 2026 with `--no-asset-upgrade`; backend and frontend asset-canister
Wasm remain unchanged. All fifteen public files and consumed policy were verified.
The complete b0f6c7a set is now the immediate frontend-only rollback candidate,
retained in `.work/human-frontend-deploy/rollback/frontend` with all sixteen
verified files and consumed policy. The current release record specifies exact
hashes, served checks and actual resource/protection state.
A correctly protected backend must never be bypassed to make an asset update look
playable. No funding, treasury recovery or pacing change is implicit in a frontend
approval. Future publication still needs release-specific owner authority.

Delegated payments remain absent from this ordinary build and disabled in
production. The separately source-qualified financial feature does not authorize
an upgrade or activation. Use the [prepared genuine II acceptance procedure](B2Z_II_ACCEPTANCE.md);
any auth-only route, origin metadata or additional publication requires its own
explicit scope. None was added to the deployed frozen asset set.

## Freeze and qualify

Check actual branch/head, clean source and remote publication; never force-push.
Remote Git operations remain user-owned under repository rules. If publication is
not available, return the exact ordinary push command for the final source.
Do not push an evidence-only replacement while qualification is running.

Freeze clean committed frontend source with the existing reviewed builder:

```sh
node tools/build_observer_playability.mjs --canister s5ir5-gqaaa-aaaas-amyna-cai --output .work/minimal-isometric/final-release/frontend
```

Use a fresh output directory. Retain the preceding served asset set and its full
manifest separately for rollback. Record every asset hash, build/dependency/source
provenance and the complete manifest hash. Never rebuild a qualified artifact merely
to package documentation. Record source and later evidence commit separately.

All six substantive exact-source hosted jobs must pass: Source conformance, Native
conformance, Packaged DTR/clean consumers, Runtime-lab Wasm, Browser HTTP/Web Crypto,
S14/million-cell installed-IC qualification. Inventory BLOCKED is informational.
Tests use disposable valueless payments. No real-wallet spending is required.

## Immediate read-only preservation check

Verify aliases in `canister_ids.json`, controller sets/access, existing frontend
module, backend module, subnet/membership and balances. Use certified metadata and
fresh authenticated gameplay/source/configuration reads. Capture pending source
and treasury health. Independently derive the receiving account from the verified
backend/default subaccount. Preserve receipts, cursor, financial journals, pending
payments/plans, scores, territory and authenticated history.

Expect legitimate autonomous changes between reads, not byte-identical game state.
Reconcile unexplained identity/configuration/state or ambiguous responses before
continuing. No automatic reinstall or rollback. SDK liquid already excludes platform
reserves; do not subtract again. Current Trickle entry 1.25T, exit below 1T, rate
0.01 ticks/s and existing floors are backend policy, unchanged by a frontend update.
Event Horizon remains disabled; independent fallback remains 60 seconds.

## Public cycles status — preserve existing setting

Read-only controller and anonymous SDK queries on 8 November 2026 verified backend
`status_visibility = public`; no setting change is currently necessary. The
[required policy](../../config/europe-public-status.json) records this expectation.
Use [the narrow management query interface](../../config/europe-public-status.did)
to read it without accessing identity material:

```sh
DFX_IDENTITY=codex_local DFX_WARNING=-mainnet_plaintext_identity dfx canister call aaaaa-aa canister_status '(record { canister_id = principal "s5ir5-gqaaa-aaaas-amyna-cai" })' --query --network ic --candid config/europe-public-status.did --output json
```

The existing SDK 6.1.0 frontend queries management `aaaaa-aa` with the backend as
both argument and effective routing ID; it keeps mainnet root/query signatures.
The installed DFX 0.31.0 has no status-visibility flag. Do not run a broad settings
sync or change log/snapshot visibility/controllers to enable the meter. If the
setting later differs, prepare a **status_visibility-only** management setting
change with the then-current interface for explicit approval. Preserve every
unrelated setting. No backend method/upgrade/proxy is needed for public status.
Idle cycles/day is the idle baseline, not total gameplay burn; the frontend's
approximate net decline is a bounded, non-authoritative observation. Public status
permission does not make canister_metrics public. Treasury/financial accounting
and all existing safety floors remain unchanged.

## Asset-only publication

Use existing `codex_local` identity without inspecting/exporting identity material.
The scoped `DFX_WARNING=-mainnet_plaintext_identity` acknowledgement remains allowed.
Verify installed DFX supports `--no-asset-upgrade` before running. Stage the exact
frozen complete assets in `.work/s14/assets`, preserving prior staging first.

```sh
DFX_IDENTITY=codex_local DFX_WARNING=-mainnet_plaintext_identity NPM_CONFIG_IF_PRESENT=true dfx deploy observer --network ic --no-wallet --no-asset-upgrade
```

This names **observer only** and skips asset-canister Wasm upgrade. Do not use
`--all`, `dfx deploy b2z`, a backend release preparer, `install` or `reinstall`.
No backend rebuild/upgrade is a side effect authorised by this task.

Verify every actually served HTML/CSS/JS/configuration/provenance asset against the
frozen manifest, plus CSP/security headers and genuine browser certificate/source
verification. Exercise bounded read-only desktop, 390×844 and 320×640 smoke checks.
No production entities/payments may be manufactured to get a screenshot. Use
populated disposable evidence where live ownership/scenarios are unavailable.
Capture backend module/controllers/source before and after; record autonomous state
progress and any concrete anomaly without resetting it.

## Rollback and limitations

An operator can stage the retained preceding complete asset set, verify its saved
manifest, and run the same observer-only asset command. Reconcile any ambiguous
publication first. This restores frontend assets only; it cannot roll back paid
backend state. Never substitute a backend rollback or reset.

Local saved instructions are not payment proof. Public receipt fields do not permit
automatic packet association; no heuristic matching/reporting workflow exists.
Document physical-device, actual-wallet, human-research and maximum-population
coverage precisely. A mobile viewport is not a physical phone.

The [fresh European installation archive](S14_OPERATOR_FRESH_EUROPE_ARCHIVE.md) and
[older operator archive](S14_OPERATOR_HISTORICAL.md) are immutable historical
procedures, not current deployment instructions or authority.

## Territory/control successor — frontend deployed; Rules9 not activated

The [rules-9 contract](../specs/B2Z_TERRITORY_CLEARANCE_9.md) defines the proposed
state-preserving v7→v9 cutover and its separate authorization boundary. The current
paid European game remains v7, with the new usability frontend and unchanged audio assets.
The earlier corrective task permitted source/disposable qualification; the later
owner instruction separately approved only frontend assets. Backend installation,
settings/controllers, transfers, funding and gameplay payments remain unauthorized. A compatible frontend
must recognize the active certified identity before applying the new quote policy.
Keep the exact preceding audio74-file set for a pre-cutover frontend rollback.
After v9 preparation/activation, neither old backend nor old v7-only frontend is a
safe blind rollback; qualify a compatible recovery artifact or forward fix.


### Unified audio / returning-entry candidate boundary

The 14 November audio/onboarding/compact-controls continuation is frontend-only.
Do not install it until its new frozen inventory and six exact-source substantive
CI gates qualify. It does not activate Rules9 or alter the backend. Preserve the
then-installed75-file frontend inventory e9b5c4be2216420f6f70d7c3f33f3ef4596b7d56e05c06eae43171fd629cb8c1
as its historical rollback. That trial was superseded; use STATUS.md and the
current corrected78-file rollback below for new frontend decisions. Audio is enabled intent at fixed mix, subject to browser activation;
one speaker mutes/enables it. No public repair/cache UI is required. Read the new
candidate report for actual native output/visibility evidence and limitations.
Post-install acceptance must check fresh-device returning-account entry without
NEW, native/API/fallback full-recipient and decimal-amount copying, arena quantity
Update/Keep, status-only zero-drift geometry, real tab-return sound and saved mute.
Never use a payment/allowance/backend operation to test these frontend controls.

## Quantity-editor mobile replacement candidate

The15November audio/onboarding trial was restored to the previous exact75-file
frontend after a settled320×640/347.15° quantity-editor failure. A source CI pass
alone did not establish live acceptance. Preserve that complete rollback set and
the failed-source evidence. The replacement requires a new frontend inventory,
all six exact-source gates, and a separate deployment approval; the earlier trial
authorisation does not cover changed bytes. No backend/rules/funding operation is
part of this layout correction.

Before proposing installation, run `tools/verify_quantity_browser.py` and the UX
quantity-availability matrix. The editor must have a measured reserved control-rail dock or
constrained reserved strip when local positions fail, retain its full hit region,
and fence held presses on true viewport changes. Check ready/protected/reconnecting
states separately, exact Update/Keep behaviour, source removal, native pinch,
visual viewport/safe insets and the retained cell-zero pose. Test the exact frozen
frontend read-only against the existing certified Rules7 game where available.
Do not override protected copying or change resource thresholds to finish tests.
Refresh total/liquid cycles and pace/admission read-only: historical low-energy
protection is not proof that the current game is still protected, and a changed
balance does not establish who funded it. Keep P09 and device/audio limitations.

## Approved panel / War Cry candidate (separate decisions)

Use [B2Z_WAR_CRY](../specs/B2Z_WAR_CRY.md) and the current candidate evidence before
any action. The panel can ship independently on Rules7 with War Cry unavailable.
Preserve the current corrected78-file frontend for rollback; do not substitute the
previous rejected audio build. Backend adapter6/Rules10 is a distinct capability,
not Rules9 clearance or ICRC-2. No production install/activation is authorised by
development or disposable tests. Pin the final Wasm, exact configuration and
source predecessor in a separate approval. Prepare/commit require the existing
paused/drained authenticated boundary; check old manifest/state/finance/cursors
before and after. Treat the Rules10 epoch commit as the compatibility stop point;
an old Rules7-only decoder/frontend is not an approved rollback even before the
next annotated input. After admission, use a compatible forward state-preserving
repair, never reinterpret the paid journal. The exact release decision and recovery procedure must accompany the
qualified artifacts; stop on any mismatch.

## 16 November2026 approved shared-panel installation

The owner-authorised79-file shared-panel frontend is now installed; see the
[actual deployment/acceptance record](../../evidence/B2Z/approved-action-panel-war-cry/deployment/REPORT.md).
Its exact frozen source/assets remain `.work/approved-panel-war-cry/frozen/frontend`,
JS c37ed0c363902e29443ba9eb1501c6b653873945bb63e7d92b341f8400f1085d,
inventory63cffcc2793a1855269c8b5cbcb8d01507d9cac5f056b7b8989939e83c13d45f.
No rebuild was used. Backend remains Rules7/module612ad0d…; War Cry/clearance
capabilities are not active. The prior78-file frontend at
`.work/approved-panel-war-cry/rollback/frontend` is the immediate frontend-only
rollback while Rules7 remains active; the deployment record contains all hashes
and the scoped restoration procedure. Earlier75-file rollback statements above
are historical, not current operator instructions.

A combined successor requires its own exact-source qualification and compatible
frontend approval before any later separately approved backend module/epoch
operation. Never activate standalone9 or10 as a shortcut, or deploy a changed
compatibility bundle under the completed79-file approval.

## Combined Rules11 development boundary

The approved79-file payment-panel frontend is installed separately; production
remains Rules7. The combined candidate and direct cutover are specified in
[B2Z_COMBINED_CLEARANCE_WAR_CRY_11.md](../specs/B2Z_COMBINED_CLEARANCE_WAR_CRY_11.md).
Do not use standalone Rules9 or Rules10 as an intermediate production shortcut.
The compatible frontend, exact normal backend module, preparation, epoch commit
and ordinary-operation resume require separate concrete owner decisions; see
[RELEASE_DECISIONS](../../evidence/B2Z/combined-clearance-war-cry/RELEASE_DECISIONS.md).
Preparation may already write a durable field unknown to the old strict Root
decoder. After preparation retain a tested compatible forward-recovery module;
after epoch commit no Rules7-only backend or frontend is a blind rollback target.
Never reset state, reverse the epoch or Ledger cursor, or reindex paid history.


## 16 November2026 frontend80 compatibility installation — current operator state

The separately authorised exact80-file frontend is now installed, with no build
or backend maintenance. See the [deployment and live acceptance report](../../evidence/B2Z/combined-clearance-war-cry/frontend80-deployment/REPORT.md).
JS `bc2872444e4574ae818983e2d7ede46f7ff0c4c2d71b198b9b821c344636321c`,
complete inventory `e8a9303538dbb2cc5028b21cf5ae97caacdb9c438497a35a567e30a9071a0c67`.
All79 public assets/certificates verify. Backend remains Rules7/module612ad0d…;
War Cry and clearance are inactive. Do not deploy the normal combined Wasm or
pause/prepare/commit/resume the backend under this completed frontend authority.

The current frontend-only rollback is the exact79-file c37ed0…/63cffc… release at
`.work/approved-panel-war-cry/rollback/frontend`. That path's older78-file set was
verified and renamed to sibling `frontend78-retained-before-frontend80-20261116`;
earlier current78 rollback statements above are historical. The80-file freeze is
`.work/combined-clearance-war-cry/frozen/frontend` and must remain separate.
Restore only a clean, rehashed complete rollback staging set using the scoped
observer assets procedure; then verify all78 public files, signed inventory,
fresh IC-v2 proofs, headers and Rules7 backend binding. Never invoke a builder
or change paid backend state to repair the frontend. No rollback was required.

This79-file rollback is appropriate only before a future Rules11 epoch. After
cutover use a separately retained qualified Rules11-compatible recovery frontend.
Remaining backend approvals and the durable-decoder/forward-recovery stop
conditions remain in RELEASE_DECISIONS; the frontend operation changes none of
them. Keep P09 FAIL and physical-device/audio limitations explicit.

## Isolated graphite/Deflector development — not a release operation

The visual work and numeric checkpoint live on `feature/b2z-graphite-deflectors`;
see [release decisions](../../evidence/B2Z/graphite-deflectors/RELEASE_DECISIONS.md).
Its staging/freeze is separate from `.work/s14/assets` and the deployed80-file
Rules11-compatible freeze/rollback. No production command is authorised by that
development brief. A rendered wedge or exact contact probe is not an authenticated
mechanic or supporting payment capability. No Deflector normal Wasm is qualified.
Do not use the unchanged Rules11 module as a Deflector release. Future numeric,
schema, source, migration, exact artifact and capability approvals remain separate.

## Four-direction Deflector successor — development only

See [the current mechanic](../specs/B2Z_DEFLECTORS.md) and
[numerical proof](../../evidence/B2Z/graphite-deflectors/boundary-deflector/NUMERICAL_PROOF.md).
This continuation has no production authority. Preserve Rules11 normal5ffb6cc2…
and graphite frontend25ac2af8…; do not overwrite their frozen directories.

A future candidate release requires independently qualified compatible frontend,
normal successor Wasm, exact Rules11 predecessor, schema7/adapter7 identity and
an approved decision register (heading mapping, minimum Deflector spacing, one-tick allowance,
0.1ICP and capacities). Current Europe remains Rules7. No direct Rules7→Deflector
shortcut is supported. Rules7→Rules11 is a separate owner decision and maintenance.

The current read-only European observation reports a stored segment allowance2
and effective Trickle publication1. The successor preparation requires stored
allowance1; it will refuse a larger allowance without silently changing settings.
Any future operating-setting change therefore needs separate owner approval and
its own qualified, explicit procedure. Disposable setup uses allowance1 before
recording the preserved Rules11 baseline; it does not establish production readiness.

Future prepare/drain/commit must use the existing controller architecture, healthy
source and required liquid resources, no competing transition, complete official
Index/ledger watermark, all old-adapter inputs completed, and the exact current
manifest. Recheck the manifest immediately before commit. Identical commit retry
is idempotent; changed/superseded/conflicting manifests must fail. No switch inside
an admitted batch. Schema6 projection of the migrated den1/empty-structure world
must equal predecessor bytes and preserve finance/cursor/journal/publication chain.
After the authenticated epoch, Rules11-only modules/frontends are unsafe blind
rollback targets. Recovery must preserve state and the new decoder; never reinstall,
reset, restore old world snapshots, reverse an epoch, reindex paid history or invent
refunds. No production upgrade/prepare/commit/funding is authorised by these docs.
