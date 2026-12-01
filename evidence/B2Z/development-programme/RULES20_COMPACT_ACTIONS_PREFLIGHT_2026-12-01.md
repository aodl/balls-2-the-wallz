# Compact-actions integration and European preflight

**Integrated. Installation blocked by the backend recovery reserve.** PR #40
merged source `c49ea162456f2d2d01f45f949e5797a4f268b81a` into master at
`8b8aeae917713fb2154b5ed8801e1b90dfcf2596`. The resulting Git tree equals the qualified
tree `93e905e20a009a6a5ac3c62df157b23d768f1137`. The existing Standard, Financial and Developer
workflows passed on the candidate source. [PR #40](https://github.com/aodl/balls-2-the-wallz/pull/40) · [Immutable candidate and qualification](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-compact-actions-2026-12-01)

| Role | Canister | Raw Wasm SHA-256 |
| --- | --- | --- |
| Frozen compact-actions candidate | `s2jxj-liaaa-aaaas-amynq-cai` | `b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d` |
| Installed Field Guide follow-up and immediate recovery for compact actions | `s2jxj-liaaa-aaaas-amynq-cai` | `b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee` |
| Installed Rules20 backend | `s5ir5-gqaaa-aaaas-amyna-cai` | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

Both candidate and recovery payloads and inventories matched the immutable
release checksum list. The release records 28 installed Rules20 cases and
direct and composed certificate-root verification. The same-ID disposable
rehearsal measured 185,690,739,555 cycles for upgrade and 181,319,019,477 cycles
for recovery. [Review ZIP](https://github.com/aodl/balls-2-the-wallz/releases/download/candidate/europe-rules20-compact-actions-2026-12-01/compact-actions-review.zip)

## Settled observation

The certified observation settled at **2026-12-01 12:49:26.927 UTC**. Authenticated
controller status and runtime diagnostics corroborated it. Cycle values below
are in whole cycles.

| Check | Observed cycles | Applicable requirement | Margin |
| --- | ---: | ---: | ---: |
| Frontend settled balance | 658,952,667,825 | 653,819,549,010 | +5,133,118,815 |
| Frontend authenticated management balance | 658,948,783,825 | 653,819,549,010 | +5,129,234,815 |
| Backend settled total balance | 1,355,943,760,073 | | |
| Backend authenticated management balance | 1,355,939,876,073 | | |
| Backend settled liquid balance | 1,291,011,032,543 | Strictly above 1,350,000,000,000 | −58,988,967,457 against the reserve |

The frontend requirement includes 203,819,549,010 estimated freezing cycles
plus the 450,000,000,000 installation and recovery allowance. The backend
runtime corroborated the settled liquid balance after 64,932,727,530
estimated freezing cycles. The backend needed **58,988,967,458 additional
liquid cycles** at that observation to strictly exceed its existing reserve.
Its 1T operating protection floor remained clear.

The command-scoped `codex_local` principal matched the existing controller.
Both canisters were running with the verified module identities, controller
lists and management settings. The shared maintenance lock was available and
both chunk stores were empty. Source binding was healthy, the controller
journal had no pending or staged work, and treasury was idle. The backend
remained in Adaptive Trickle at 0.01 ticks/s with open admission and no
Full Speed window. The certified source and backend runtime start matched the
prior production record. The preflight verified publication 22570 at source
frontier 40647923.

## Acceptance disposition

The backend gate stopped the operation before code upload or installation.
Production still serves Field Guide follow-up at the permanent player and
Internet Identity origin. Compact-actions live browser acceptance, matched
production captures, and post-install delivery and replay comparisons were
not run. The immutable candidate review contains the disposable results and
the exact recovery provenance. [Permanent player origin](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/) · [Installed Field Guide production record](RULES20_FIELD_GUIDE_FOLLOWUP_PRODUCTION_2026-12-01.md)

Historical integrated audio P09 remains FAIL. The earlier Chromium headless
shell delayed-paste failure and the successful retest are both retained in
the candidate review. Physical-device performance, listening, colour
usability, actual owner authentication, additional lifecycle paths and
newcomer comprehension remain open.
