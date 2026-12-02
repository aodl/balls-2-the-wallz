# Floating Shout European production deployment · 2 December 2026

Floating Shout was installed at **08:34:45 UTC** by ordinary same-ID upgrade on `s2jxj-liaaa-aaaas-amynq-cai`. The permanent player and Internet Identity origin is [s2jxj-liaaa-aaaas-amynq-cai.icp0.io](https://s2jxj-liaaa-aaaas-amynq-cai.icp0.io/). The Rules20 backend on `s5ir5-gqaaa-aaaas-amyna-cai` resumed capped Trickle at **0.01 ticks/s** with open admission before staging. Production browser checks applied a read-only network policy. No gameplay payments were submitted.

| Role | Raw Wasm SHA-256 |
| --- | --- |
| Installed Floating Shout | `6b2c000f56e197c6f6b0d885ed639af5f495233b424f838eba915263c59a774b` |
| Immediate compatible Compact Actions recovery | `b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d` |
| Installed Rules20 backend | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |

## Integration and re-entry model

The application source is `181794350e57701d58e6f9771418fe6eee851477`, with tree `a813e9f0d032cffda6ee547d21c1818da02c0f30`. PR #48 integrated that tree at `40201cc9b945c6bd8bd096f370fd1096852d5d83`. The operational correction `bb68ecf7be742737a861cfcccc7301783a79fec6` merged through PR #51 at `2af7c9dfcde33a6462be419fb0238c2781bf6375`. The integrated operational changes preserved application build inputs. All **18 local resource tests** passed. The earlier unsuccessful and successful trials and the earlier funded hold remain in repository history. [Application integration](https://github.com/aodl/balls-2-the-wallz/pull/48) · [Operational integration](https://github.com/aodl/balls-2-the-wallz/pull/51) · [Frozen executable pair and inventories](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-floating-shout-2026-12-01) · [Earlier funded hold](RULES20_FLOATING_SHOUT_FUNDED_HOLD_2026-12-02.md)

The exact backend trials observed two unsuccessful starts at **1.332T** and two successful starts at **1.333T** settled-liquid cycles under the measured conditions. The latter is the empirical planning point. The planner used the larger of the callback-time re-entry and bounded active-window requirements, with the measured delay allowances. The active installation and acceptance window used for funding was **26 minutes**.

After both CMC notifications, the actual signed driver reported Trickle at 0.01 ticks/s and open admission at 08:31:47.471 UTC. Independent replay matched advancing authoritative heads **22877 and 22878** before staging. The backend code, configuration and protection thresholds stayed in force throughout.

## Funding and affordability

The certified conversion was **1,466,500,000,000 cycles per ICP**. The transfer fee was **0.0001 ICP** per transaction. The funded wallet had **1.01992392 ICP** before the operation and **0.96018617 ICP** immediately after. The additional debit was **0.05973775 ICP**, inclusive of fees, against this operation's standalone **0.075 ICP** ceiling.

| CMC notification | ICP before fee | Cycles credited | Ledger block |
| --- | ---: | ---: | ---: |
| Frontend | 0.00033168 | 486,408,720 | 40838083 |
| Backend | 0.05920607 | 86,825,701,655 | 40838085 |

| Authenticated observation, UTC | Frontend cycles | Frontend gate | Backend liquid cycles | Backend gate |
| --- | ---: | ---: | ---: | ---: |
| 08:33:46.423 before staging | 863,055,626,628 | 863,000,000,000 | 1,331,723,522,018 | 1,262,777,889,800 |
| 08:34:37.365 after staging | 692,375,846,900 | 692,000,000,000 | 1,331,716,174,947 | 1,262,368,342,050 |
| 08:35:11.876 after cleanup | 677,328,561,561 | 677,000,000,000 recovery | 1,331,012,889,937 | — |

Staging 75 exact chunks reduced the observed balance by **170,679,779,728 cycles** including elapsed burn. It added 78,643,200 bytes of staging storage and increased estimated freezing from **145,656,642,060** to **205,932,032,700 cycles**. The lowest sampled installer balance was **392,363,710,900 cycles**, a **300,012,136,000-cycle** temporary withdrawal from the staged balance. After settlement and cleanup, the observed staged-to-cleanup difference was **15,047,285,339 cycles**, including elapsed burn. The combined pre-staging to post-cleanup difference was **185,727,065,067 cycles**. Clean frontend storage was 156,224,039 bytes with zero stable bytes. Estimated freezing returned to **145,656,543,960 cycles**. The post-cleanup recovery headroom over the applicable rounded gate was **328,561,561 cycles**.

## Certified delivery

**PASS.** The direct gateway verification covered 92 assets, 99 GET representations, 92 bodyless HEAD replies and 28 routes, including encoded bytes, security headers, CSP, the branded 404 and rejection of an invalid certification proof. The installed module certificate matched the frozen executable. Live Chromium verified the composed backend publication on the same frontend origin. The independent verifier bound the operational burn certificate to the authoritative head.

## Live browser acceptance

- **Floating editor and resizing · PASS.** Cannon Move and Diverter Move retained the same external input, focus, text, selected range and exact draft memo across 320×640 → 320×350 → 320×640. The natural contracted input rectangle was 132×36 at (15, 123) on both routes. Hit tests were taken before repair. The tested desktop Move workspaces were 274px high. The contracted payment bodies remained independently scrollable at 111px for Cannon Move and 96px for Diverter Move. Fire, Join, Build Cannon, Build Diverter and Reorient also passed external input and draft checks. Reservoir exposed no Shout. Supported Revive and unusual invalidated action states are covered by the frozen disposable qualification.
- **Compact layout and exact clipboard · PASS.** Live Fire at 1528×892, 390×844 and 320×640 used a 214px natural reading body. The 320×350 contracted body retained 116px. The payment grid started 8px inside the body. The info control was 44×44 and matched the adjacent Copy control's treatment. All three dedicated fields pasted their exact value into a separate browser page. Full Chromium also pasted three exact native multi-row selections and exposed the manual fallback after a simulated clipboard refusal. The initial 390×844 automation run failed during fault injection because the browser harness returned the intentionally rejecting function. The corrected harness reran the complete viewport and passed. The historical Chromium headless-shell delayed-paste failure remains recorded separately.
- **Aiming and selection · PASS for exercised paths.** At 320×640 and 390×844, Cannon #2 Focus reached a useful scale with the aim handle reachable in all four orientations. The 320px view reached scale 64. Panning released the focused composition and explicit refocus restored it. Browser-native touch dispatch moved the live aim handle and transferred the gesture to pinch while keeping the quantity control stable. The Fire payment panel and exact bytes survived an advancing certified head at the same geometry.
- **Contextual About and authority · PASS.** The seven live Shout topics used a 24px action title and 17.92px subsection headings. The first practical instruction fit within the 223px contracted article. Reservoir opened its exact topic. Fire retained the exact draft through Back, Escape and focus return. An intentional browser-local connectivity interruption withheld Current transfer and disabled Copy while static About remained accessible. Verification recovery restored the current transfer. Revive's topic is covered by the frozen disposable qualification.
- **Reservoir and unavailable controls · PASS.** Live selection and repeat on the retained site opened the legal dry Reservoir preview. Keyboard and emulated touch exercised restricted-action explanations and guarded activation.
- **Ball headings and Account · PASS for observed states.** A moving selected Ball kept its attached heading through the zoom range. Four orientations, multiple selection, offscreen intersection and return, clipped corners and controls, and browser-emulated mobile pinch passed. The live scene contained no stationary or removed Ball to exercise. Account progress matched the latest verified frontier, including the grouped area-time estimate and exact ratio. Its figures were withheld on verification expiry and restored after reverification.
- **Speaker and Cycles · PASS for live control checks.** The speaker retained a 44×44 rectangle and went through starting, playing and muted states in full Chromium at all four sizes. Certified status and the compact Cycles line remained readable. This scope covers control stability and browser audio state. Historical integrated audio P09 remains FAIL.

The gallery contains naturally adaptive 1528×892 desktop and 390×844 mobile arena views, both contracted Move editors and a genuine-speed excerpt of the Cannon Move contraction. The excerpt crops the unused recorder margin and omits account setup. In the desktop session the canvas used 1308×764 for the arena still and 1160×677 during sustained Move drawing. The paired historical Compact Actions and installed Floating Shout 390×844 stills use the same 390×844 backing and camera pose at different certified heads. Liquid phase is uncontrolled. These are software-rendered production captures. The renderer and assets were carried forward from Compact Actions.

## Settled production closeout

At **08:43:50.531 UTC**, the frontend had **677,293,721,131 cycles** with zero stable bytes. The compatible recovery gate still passed at **677,000,000,000 cycles**, leaving **293,721,131 cycles** over the rounded requirement at that observation. The backend held **1,391,883,337,496 total cycles** and **1,326,950,609,966 liquid cycles** with a **64,932,727,530-cycle** freezing estimate. Both authenticated snapshot inventories and chunk stores were empty, with zero billed storage for either facility. Controllers and checked management settings matched the pre-funding observations.

The backend remained on the same certified Wasm and heap lifetime. The signed driver reported Adaptive capped to Trickle, effective 0.01 ticks/s, open admission and no Full Speed window. The verified source and receiving binding were unchanged. Source frontier **40,647,923**, cumulative received **108,100,000 e8s**, and the authorization hash matched throughout the retained and subsequent observations. The source journal was drained and the treasury idle. Its regular lease observations advanced while conversion and credit totals stayed equal.

Retained publication **22878** and its state, events and score bytes matched the pre-staging capture. Independent Rules20 replay reproduced state, events and scores for all six subsequent authoritative publications **22879–22884**. The additional operation closed without recovery. The exact Compact Actions recovery remains in the frozen candidate release.

[Immutable production evidence and gallery](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules20-floating-shout-2026-12-02) · [Trickle re-entry trials and tooling](RULES20_TRICKLE_REENTRY_2026-12-02.md)

## Owner review scope

Physical mobile keyboard and pinch, hardware frame pacing and thermal behaviour, actual listening, ownership colour usability, actual owner Internet Identity authentication, remaining browser lifecycle paths and genuine newcomer observation remain OPEN. The release is for controlled prelaunch owner review.
