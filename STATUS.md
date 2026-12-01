# B2Z current status

**1 December 2026.** PR #38 integrated the exact qualified Field Guide follow-up
tree `ff7644bfb3d6e91cf91ae57cae3290cb49d015c3` at `c0fed8f59996159e87b07f5f2082f6e96cd1e5d4`. The European frontend is installed for
controlled prelaunch owner review. [Production acceptance](evidence/B2Z/development-programme/RULES20_FIELD_GUIDE_FOLLOWUP_PRODUCTION_2026-12-01.md) · [Review package](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules20-field-guide-followup-2026-12-01)

| Role | Canister | Raw Wasm SHA-256 |
| --- | --- | --- |
| Installed Field Guide follow-up | `s2jxj-liaaa-aaaas-amynq-cai` | `b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee` |
| Immediate compatible Field Guide recovery | `s2jxj-liaaa-aaaas-amynq-cai` | `56e857026057109118d4e4be2502e16d338c84b2775c07aefccdfb5b86289d48` |
| Installed Rules20 backend | `s5ir5-gqaaa-aaaas-amyna-cai` | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

PR #40 integrated the exact compact-actions tree
`93e905e20a009a6a5ac3c62df157b23d768f1137` at
`8b8aeae917713fb2154b5ed8801e1b90dfcf2596`. The revised frontend-only
preflight passed on 1 December. The replica then rejected the install call
with **IC0207** and a reported **75.985B** frontend cycle shortfall. The
installed Field Guide follow-up and Rules20 backend remain active.
[Installation attempt](evidence/B2Z/development-programme/RULES20_COMPACT_ACTIONS_INSTALL_ATTEMPT_2026-12-01.md) · [Original preflight](evidence/B2Z/development-programme/RULES20_COMPACT_ACTIONS_PREFLIGHT_2026-12-01.md) · [Immutable candidate and recovery](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01)

At **13:23:48.058 UTC on 1 December 2026**, after verified staging cleanup,
the frontend held **488.090B** cycles against **203.820B** estimated freezing,
**165.729B** below freezing plus the existing **450B** allowance. The
observed frontend balance debit including cleanup was **170.710B**.
Backend liquid cycles were **1,274.779B**. Capped Trickle and open admission
were verified across the attempt. Certified delivery and independent replay
passed for the installed release. Compact-actions production acceptance
remains pending. [Permanent origin](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/)

The subsequent economics investigation reproduced the peak install limit
with a matched stable-memory fixture. It also confirmed zero snapshots and
zero staging chunks on both canisters. Its dated starting-balance options
and snapshot procedures leave the installed release position intact.
[Deployment economics and storage audit](evidence/B2Z/development-programme/RULES20_FRONTEND_DEPLOYMENT_ECONOMICS_2026-12-01.md)

The follow-up comparison measured a clean same-ID reinstall and immediate
fallback at an 863B disposable starting balance, with 75,890,688 fewer
billed stable bytes after the reinstall. The approved ordinary raw path
now has an executable 921B resource gate for its measured window. The clean
reinstall and incremental hosting have separate qualification requirements.
[Storage provenance and deployment paths](evidence/B2Z/development-programme/RULES20_FRONTEND_STORAGE_COMPARISON_2026-12-01.md)

The clean same-ID fallback passed signed HTTP on the known-good baseline,
reinstall and exact recovery, with browser account and saved-instruction
continuity and a fresh independent Rules20 replay. The operation-specific
gate remains short on both canisters at the latest recorded observation.
Incremental hosting remains a development item. Production continues to
serve the installed Field Guide follow-up.
[Clean reinstall qualification and hosting decision](evidence/B2Z/development-programme/RULES20_CLEAN_REINSTALL_QUALIFICATION_2026-12-01.md)

Historical integrated audio P09 remains FAIL. Physical-device pacing, listening,
colour usability, owner authentication, additional platform lifecycle paths and
newcomer observation remain open.

## Qualification for the historical combined installation

- Capped-Trickle backend `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d`.
- Developer frontend `be06c1aa6d8234b6b69075bc875873846c1c16e7252521799a032bc5f423c298`, with owner Full
  Speed controls and direct/composed-root verification.
- [Standard](https://github.com/aodl/balls-2-the-wallz/actions/runs/46140060003),
  [financial](https://github.com/aodl/balls-2-the-wallz/actions/runs/46140060007) and
  [developer/prelaunch](https://github.com/aodl/balls-2-the-wallz/actions/runs/46140060023)
  passed. The latter ran all 28 named Rules20 installed cases, both exact
  transition paths, replay, frontend recovery and live telemetry consumers.
- Exact-hosted active Trickle phase comparisons were within **0.162%**
  of settled observations against the predeclared 5% target. Measured
  incremental cost was **1.703B cycles/day**. This is approximate
  settled net burn. Unknown external credits can understate gross burn.
  [Complete disposition](evidence/B2Z/development-programme/RULES20_COMBINED_RELEASE_2026-11-28.md).

The qualified direct-root fallback pairs the frozen Rules20 capped-Trickle
backend with the exact 92-asset developer frontend. It preserves the temporary
owner interface. The public frontend remains separately frozen.
[Verified fallback release](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-prelaunch-direct-2026-11-28).

## Qualified separate direct-root candidate

The [frozen production review candidate](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-recovery-2026-11-28)
contains the exact capped-Trickle Rules20 backend
`5c373613320ce733de51da958a1cf16f0e1febc8b788791afe0fc312d7c61a18`
and direct-root public frontend
`c029a5b5d52ba132dcc8981e98bf5445218cc75075a4dea8e6b37c5b6da2fc6c`.
All 13 release assets were downloaded back and checksum verified. The backend
uses pinned [DTR recovery source 1c7fa8b3](https://github.com/aodl/dtr/commit/1c7fa8b3bd2c3973a9dc6525b2fe8bb744f21e2e)
and exact vendored JavaScript package 0.16.0. Optional operational burn
telemetry is disabled in this release profile.

[Standard 46115172981](https://github.com/aodl/balls-2-the-wallz/actions/runs/46115172981),
[financial 46115172970](https://github.com/aodl/balls-2-the-wallz/actions/runs/46115172970)
and [developer/prelaunch 46115172920](https://github.com/aodl/balls-2-the-wallz/actions/runs/46115172920)
all passed on the exact source. The standard workflow's deliberately named
`BLOCKED production inventory (not a pass)` job remains an informational
production-authority boundary, not installed production acceptance. The
developer run executed **28/28** named
installed successor cases. The exact installed Rules19 executable was
reproduced in a disposable environment with a valid digit-leading grant
and later payment durably pending. The versioned DTR recovery boundary
retained their complete ordered prefix; Rules19-policy execution retired
them once, preserved historical publications and value, and allowed the
ordinary Rules20 transition. Independent JavaScript replay matched public
state, events and scores. Passage, corner, authenticated tariff and
interrupted/restart cases also passed.
[Exact release manifest](evidence/B2Z/development-programme/RULES20_RELEASE_MANIFEST_2026-11-28.json) ·
[Recovery proof](evidence/B2Z/development-programme/RULES20_OBSTRUCTED_RECOVERY.md) ·
[release and compatibility procedure](docs/operations/RULES20_RELEASE_PREPARATION.md) ·
[dated closeout](evidence/B2Z/development-programme/FINAL_QUALIFICATION_2026-11-28.md).

The combined Rules20 backend is active. The exact original premium developer
frontend is the same-ID recovery executable for the installed follow-up. The original combined frontend, prior paid Rules19
executables and direct-root candidate retain their release history.
[Installation and recovery](docs/operations/RULES20_RELEASE_PREPARATION.md).

## Independently qualified Rules19 telemetry

Separate telemetry source `21a35f7643611fd947ffe6a0bf431874c2387ed8`
uses the existing Rules19 backend lineage and an older DTR pin. Its exact
optional backend is `076b62a2e82123dccca9e73fa64471e071ed997b556cde6a0b07a42103910edd`;
the combined release uses a separately qualified Rules20 build. Active
Trickle on the standalone Rules19 hosted bytes estimated **395.617B/day** versus **396.930B/day** settled movement
(0.331% difference, below the predeclared 5% target), and the measured
matched incremental cost was **5.008B cycles/day**. Different Index phases,
a held response and refund, Full Speed, known credits, stale state and
restart were qualified in disposable cases. Live composed/direct-root
browser, maintained agent, read-only operator and genuine receipt acceptance
passed [developer/prelaunch 46118611056](https://github.com/aodl/balls-2-the-wallz/actions/runs/46118611056);
[financial 46118611068](https://github.com/aodl/balls-2-the-wallz/actions/runs/46118611068)
passed, and [standard 46118611065](https://github.com/aodl/balls-2-the-wallz/actions/runs/46118611065)
also passed its installed S14/million-cell and official Ledger/Index jobs.
The source-specific evidence update is published as `e928e973` on the
telemetry branch. The estimate measures approximate settled net decline
and is affected by unknown external credits.
[Concise telemetry manifest](evidence/B2Z/development-programme/CERTIFIED_BURN_QUALIFICATION_2026-11-28.json) ·
[full telemetry evidence](https://github.com/aodl/balls-2-the-wallz/blob/codex/certified-burn-integration/evidence/B2Z/development-programme/CERTIFIED_BURN_SELF_STATUS.md).

Owner physical-device review, actual owner sign-in, sustained Full Speed
throughput and wider-launch capacity remain separate. Automatic player
payouts and refunds are unavailable. [Outstanding work](ROADMAP.md) ·
[installed release retention](docs/operations/PRODUCTION_RELEASES.md).
