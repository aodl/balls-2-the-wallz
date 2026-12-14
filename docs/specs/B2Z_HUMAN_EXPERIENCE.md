# B2Z human experience

Production uses Rules20, Schema12 and Adapter12. The [optional Rules18 Pay and
Internet Identity contract](B2Z_RULES18_DELEGATED_PAYMENTS.md) extends the exact
manual wallet handoff below. Historical Rules7/9/11 qualification, capability
examples and candidate labels apply to their recorded releases. [Live status](../../STATUS.md)

The approved shared read-only panel/War Cry continuation supersedes older payment
row layouts and the routine visible fee row. See [the current contract](B2Z_WAR_CRY.md)
and its exact approved reference. Title/amount share row1; From left/To right share
row2; both dividers and three right-edge Copy controls align. Plain full-value
copying and a calm blue retention note remain mandatory. War Cry is gated by its
exact authenticated capability, never enabled on unsupported Rules7. The joint
quantity/cry editor reserves measured space in the actual visual viewport, wraps
the same instances when necessary, and retains gesture/focus locks. Extreme
visual/text zoom may reflow rows; ordinary portrait keeps the approved shared grid.

The current audio/onboarding/compact-actions owner brief supersedes older audio
preferences and Join/Build conflation. Affected contracts are UX-01/02/03/07/08/10/11/12:
one enabled-by-default sound-intent icon (subject to browser permission), explicit
returning-account entry to a compact territory fit with no selection/purchase,
the shared read-only exact wallet handoff and one quantity stepper beside
Fire's aimer. Financial authority, frozen copies, verified playback and Rules7/9
policy binding remain intact. Returning players should see their territory
between the header and lower camera and overview controls. Treat Cycles beside
pace as part of the header. On a compact island, the first zoom step must
keep the central owned structures in view. Current source qualification is recorded separately;
prior evidence qualifies only its recorded source, not this working continuation.


This is the normative human-interface contract. It supersedes the screen layout,
toolbar, dialog, reporting and live-pause requirements in earlier observer and
human-interface documents. Historical evidence remains evidence of its own release.
The fluid-player continuation supersedes the inspection dialog, legacy/hex UI,
instant camera commands, same-cell UI Moves and the previous waiting wording.
Canonical financial semantics and historical records remain unchanged.
The tactical continuation below additionally supersedes square-map orientation,
bright passing-tile highlights, the old .6-cell tail cap and unconditional hidden
observation suspension. The player-centred correction brief supersedes the former docked-panel, full-diamond
overview, east-facing display-zero and removed-minimap presentation requirements.
Those earlier release artifacts remain historical evidence.
The financial/game contract remains [B2Z_APPLICATION](B2Z_APPLICATION.md).

The owner's **12 November 2026 human-playtest correction** supersedes conflicting
older interpretations below. Selection highlights the full cannon and never
focuses; explicit navigation owns camera changes. Fire/Build accept bounded
near-cannon click/drag aiming. Ordinary angle/cell inputs and the persistent
follow dialogue are removed. A conspicuous 52px nonblocking spinner covers cold
acquisition and genuine catch-up, and truthful waiting when active balls have no
remaining verified coverage. Transient delivery retries automatically for as long
as necessary; integrity failures remain blocking. The toroidal minimap has no
canonical-cut border. Minimap clicks and drags use the current canvas position,
including when the HUD moves it without changing its dimensions. With the same
map cut and orientation, the same local point must reach the same world position.
Historical captures retain their own source identities.

Latest authenticated world/financial authority, authenticated historical playback,
missing coverage, delivery interruption, verification failure and optional public
telemetry are separate states. None is permission to calculate future gameplay.

## Contracts and regression map

| ID | Required behaviour | Maintained implementation / regression evidence |
| --- | --- | --- |
| UX-01 | Arena first; no declaration or compulsory dialog to observe. | `index.html`, `arcade.mjs`; integrated browser journey |
| UX-02 | Cannon click selects without camera movement; near-cannon aiming is direct, Move/Build choose tiles on the arena; no ordinary angle/cell fields. | `arcade.mjs`; contextual action browser matrix |
| UX-03 | One composer, stable toolbar anchored to its selected real cannon; compact global secondary views, no stacked dialogs or duplicate paths. | `shell.mjs`, `index.html`; navigation/focus browser journey and `verify_s14_deployment.py:locate_seam_action` |
| UX-04 | Cold startup plays a bounded retained authenticated interval without H+1; navigation and automatic delivery recovery retain session/clock/queue and useful coverage. | `app.mjs`, `observation-loop.mjs`; `ux-playback.test.mjs`, clock/queue browser journey, `warm-return.mjs` / `elastic-playback.test.mjs` / `tactical-polish.test.mjs`, `verify_warm_browser.py` and installed seam→Locate identity checks |
| UX-05 | Presentation never exceeds verified coverage. | `model.mjs`, pinned DTR clock; actual-clock, three-publication slow/wrap journey and authenticated delivery regressions |
| UX-06 | Prominent truthful acquisition/waiting feedback; delivery retries automatically, integrity blocks, operational/telemetry queries are independent; payment readiness is separate. | `experience-status.mjs`; status truth table |
| UX-07 | Verified backend principal/default account is the ordinary destination; historic legacy data remains compatible. | `identity.mjs`, `arcade.mjs`; destination derivation and clipboard bytes |
| UX-08 | Copies share one frozen amount/recipient/payer/memo/action binding. | `handoff.mjs`, `arcade.mjs`; edit, denial, manual copy and reload regressions |
| UX-09 | No transaction reporting/index entry; instructions are not payment evidence. | `handoff.mjs`; legacy migration, account history and browser absence assertions |
| UX-10 | Exact prices, fee, retention risk and restrictions at the handoff. | canonical `quoteV6`, `arcade.mjs:paymentWarning`, wallet panel; `payment-warning.test.mjs` and actual action-card narrow-screen/fee/legality checks |
| UX-11 | Accessible/reduced-motion UI retains essential live updates. | semantic panel, `shell.mjs`; keyboard, zoom, reduced-motion browser checks |
| UX-12 | Exact ownership at every zoom, non-repeating seamless torus, persistent overview and shared screen-heading/picking projection. | `camera.mjs`, `interaction.mjs`, `minimap-projection.mjs`, renderer/effects; `tactical-polish.test.mjs`, `verify_tactical_grid.py`, `verify_tactical_browser.py`, `rail_clearance_browser.py` and existing round-trip/payment/pointer checks |
| UX-13 | Paid state, scoping, financial integrity and authentication survive releases. | unchanged backend, certificate pipeline, scoped storage; release before/after identities and existing finance/security suites |

Every change to a control, flow, status label, payment handoff, renderer or playback
lifecycle must name affected UX IDs, update intentional changes here, and run the
corresponding regressions. A screenshot is not behaviour evidence.

## Screen and controls

The screen contains the arena, B2Z / quiet “on ICP”, one status button, account chip,
contextual Join or My cannons, a small camera group (Widest arena view, Zoom out/in),
a persistent bottom-right world map and a compact Cycles control next to game pace.
When available, show the management balance and the certified estimate of settled net
cycle decline together. On narrow displays the two values can occupy separate lines
within the same target. Burn-only, stale and unavailable observations retain their
own meaning and do not affect gameplay admission or payment preparation (UX-06/11/13).
Help is an entry in the secondary Account panel menu; it requires no declaration. No unavailable network selector, permanent action rail,
onboarding modal, live pause/restart/download controls or payment-report workflow.

Inspection and actions use one compact nonmodal contextual card anchored to the
selected visible cannon copy. A chosen Build site owns only the ghost and guide. The toolbar keeps its real
source cannon anchor, also during Move; hovered/proposed tiles never own controls. A first Join has no promised site and uses the compact global surface.
Account and its saved instructions use the existing workspace inside a native modal. Its header stays reachable and one form body scrolls within the visual viewport. The Field Guide, Welcome and Menu share the native reader. Technical Status uses the global workspace. No duplicated desktop/mobile composer or opaque docked slab.
The card flips/clamps around its anchor, excludes the aimer, camera controls,
cycles readout and minimap, and scrolls naturally once. If its anchor leaves view,
a small Locate cannon affordance replaces the detached card. Locate animates through the shared camera controller; the card becomes reachable
when its anchor returns, while clock/queue identity remains unchanged. Explicit Locate or
one precision-mode entry can focus/zoom; publications never repeatedly recenter.
Gameplay panels keep the board interactive. Account and the reading dialog isolate board, compass and camera input while open.
Close/Escape returns focus and removes a local preview, never saved instructions.

| Context | Control/result |
| --- | --- |
| Visitor | Observe; Account or Join requests a local sending-account declaration. |
| Account without cannons | Join → first-cannon instructions in the same panel; one included ball; automatic first site. |
| Own active cannon | Fire opens local heading/quantity editing; Move selects a canonically legal board cell; Build shows legal adjacent sites. |
| Own dormant cannon | Revive replaces Fire; brief expiry/restriction reason; canonical eligibility still applies. |
| Opponent cannon | Compact inspection only. |
| My cannons | Hidden without cannons; one smoothly focuses it; several open a compact chooser. |
| Widest arena view / zoom | Fixed orthographic projection, tight non-repeat zoom limit; pointer/pinch/buttons/Home/resize/restore all clamp consistently. Full-world overview belongs to the persistent minimap. |
| Minimap | Exact canonical map plus seam-clipped inverse-projected viewport polygons, selected/own cannon markers; tap/drag or keyboard arrows navigate without gameplay input. |
| Account | Sending declaration, Change/Forget, own cannons, saved instructions and recent verified account outcomes. |
| Close / Escape | Close panel/clear preview; no transfer cancellation or playback side effect. |

Hide irrelevant actions. Disable a relevant temporarily unavailable action with
one accessible concise reason. Never replace all explanations with disabled icons.
Cannon action icons have accessible names, tooltips and 44px targets; the
expanded prompt explains the task. Wallet Copy icons have exact accessible names, keyboard focus and practical hit areas.

## Fluid player experience (UX-02/03/04/05/07/08/10/11/12/13)

This section is the current camera/selection/composer contract. It intentionally
supersedes the older inspection-card heading/action rows and secondary technical
payment controls. Financial/authentication, exact ownership, no-repeat and
verified-only contracts are unchanged.

### Camera, shared territory focus and map

One `camera-controller.mjs` owns explicit Focus/My cannon/Locate, widest view,
zoom buttons/keys, map click/keys and double-click. `Camera` retains projection
and constraints. Interpolate position with 220–380ms smoothstep and logarithmic
scale, shortest torus periods and continuous no-repeat clamping. Replacement
starts at the current interpolated state. Direct pan/pinch and continuous high-resolution trackpad input cancel animation;
it never resumes later. Store only settled/debounced poses. Use frame timestamps,
not frame counts; hidden/frozen transitions cancel safely. Reduced motion makes
movement immediate. Keyboard viewport accommodation may be immediate.

Focus uses the same measured working composition as the disabled predicate:
roughly 64–88 scale according to viewport, a 50–64px physical silhouette, ≤76px
horizontal and 64px vertical composition tolerances, safe chrome/aim margins and
actual panel/map/control exclusion. A merely visible cannon 200px off composition
is not focused. Clicking a cannon selects and highlights immediately, preserving
centre and zoom and initiating no camera animation. Only explicit Focus or
intentional navigation reframes it. Focus/My cannon/Locate retain selection, drafts,
copied packets and clock/queue identity. Layout expansion never re-focuses on
each publication. Keyboard accommodation may be immediate.

Discrete zoom commands accumulate against the pending destination, never the
incomplete visual pose. Button/key zoom and discrete wheel notches share one
interruptible controller; wheel transitions use 130ms. High-resolution trackpad,
drag and pinch stay direct. Log scale, pointer/world anchoring, shortest torus
movement and tight non-repeat clamp remain. A maximum-zoom double-click is a true
no-op, preserving follow and selection. Replacement commands start at the current
interpolated pose; direct manipulation cancels the old destination permanently.

The player anchor uses compact ownership regions at relevant revisions, never a
per-frame million-cell scan. Small captures retain the map cut. Selected-cannon
relocation, owner/focal loss, >25-cell circular displacement on the 1000-cell torus,
more than half the focal area lost, account/selection/source changes or explicit
recenter invalidate it. Deterministic circular means and fallback handle seams and
ambiguous full-world centroids. The active map gesture freezes its own origin.
Minimap backing follows DPR up to 3, max dimension 512 and 262,144 pixels;
all coordinates/line widths and inverse picking stay in CSS/canonical units.

### Balls, gesture priority and verified-only following

`ball-presentation.mjs` supplies displayed positions to renderer, picking and
following; stationary coverage reuses the cached point array. Following requires
no account and opens no payment/cannon dialog. Selection highlights a ball and
shows the selected Ball and current-heading mode. Stop following keeps selection; Clear selection and Escape release it; keyboard B cycles current balls, and Enter
selects the centre object. Any arena click away from that ball stops follow
immediately while preserving the current camera pose and delivering the click
to its intended action. A repeated click on the same ball preserves follow. Initial acquisition pans smoothly without
changing zoom. Tracking then uses a 32px deadband and damped correction only when
the verified playhead changes. It stops at coverage end, resumes with new coverage,
unwraps seams, and never predicts future motion. Destruction, identity/reset,
another object, manual pan/pinch or an explicit camera target exits. Zoom buttons
may retain follow. Identity is never persisted across browser sessions.

Placement/captured gestures have priority. Otherwise displayed ball/cannon hit
areas use the actual projection and deterministic physical depth: larger
x+y+height is nearer this fixed camera. Occluded balls cannot steal cannon hits;
practical core/halo targets remain bounded. Overlays exclude arena interaction.

Mouse pairs use a 400ms/7px arena-only double-click window. Cannon and ball
selection/follow entry are immediate; tile actions and placement commitment defer for this
window. At activation capture an immutable canonical cell, selected cannon and
origin cell, mode/context generation, source/world identity, verified revision and
gesture sequence. At commitment revalidate that original cell without sampling
its old pixel. An explicitly selected invalid destination remains the proposed
cell and disables wallet Copy. The saved instruction history retains prior
copied packets. Touch and keyboard activate immediately. A double-click cancels
pending tile actions or placement and replaces follow with 1.65× zoom about the clicked world point.
At maximum zoom it changes no camera state. Fields, wallet values, buttons and map
never participate. Fire and a valid Build ghost own clicks/drags within their
bounded screen-space aiming vicinity; outside that vicinity empty terrain pans
and does not change heading. Move tile selection has priority. Two touches
cancel aiming and immediately permit pinch/pan. Pointer ownership never changes
merely because a drag crosses the vicinity boundary. The small contextual delay prevents an attempted zoom from
first changing a paid destination or memo; it is not a universal selection delay.

### Toolbar and one progressive instrument section

Collapsed selection is one row: **Focus / Fire or Revive / Move / Build / Close**.
No visible Cannon # heading or inspection wall. Identity/island facts remain
accessible metadata/history. Opponents expose Focus/Close only. Icons have 44px
hit areas, names/tooltips, visible focus and pressed/expanded state. Relevant
disabled actions give concise accessible reasons. Close deselects; collapse retains
selection/draft. Switching icons replaces one lower section, never a stacked dialog.

Prompts: **Aim & Pay**, **Move & Pay**, **Build, Aim & Pay**. Pay is
an external-wallet intention, not a transaction button. Fire retains its ball
quantity stepper. Angle numbers, tile IDs and eligible-site dropdowns are absent
from the ordinary pane and cannot be hidden payment inputs. Explicit local
proposal state owns heading/destination/quantity; the memo is the precise readout.
Build chooses an eligible neighbour and aims its ghost. First Join places
automatically and retains a compact accessible direction pad, including exact
keyboard adjustment.
Only exact amount, principal, canonical text memo, compact payer, Copy controls
and short retention information appear in the ordinary handoff; the wallet network fee is explained in Help. Legacy/hex DOM and
native-copy references are removed, while underlying validation/history bytes stay.

Smoked glass uses controlled local translucency and 7px blur, with a solid
unsupported/reduced-transparency/forced-colour fallback. A fixed 44px-slot toolbar
keeps all control rectangles stationary during expansion. A single measured-height/opacity
transition grows the body beneath it in 180ms; reduced motion skips it. The body
has one natural scroll, normally ≥240px when content needs it at 320×640, capped
by actual free space and never below the existing 96px usable-scroll minimum.
When a new narrow-screen selection would put the toolbar over the cannon, place
the toolbar just below its actual body without moving the camera; keep that row
fixed through action expansion. A handled touch cannot activate newly revealed
controls through its later compatibility click. Narrow
layouts use a stable safe-area position and a useful source-cannon composition;
keyboard contraction may reduce space but must retain reachable financial fields
and focus. In a contracted narrow action or constrained text editor,
secondary camera/map chrome temporarily yields to give that one
scroll priority; it returns on blur/viewport recovery and remains available in
ordinary play. Observation is unaffected. No nested sliver, font/hit-target reduction or hidden financial warning
is acceptable. Amount/recipient/memo/payer use aligned rows and named copy icons;
Fire/Build use direct aiming and keyboard alternatives; Move/Build destinations
are selected on the arena. Only one prompt, restriction and applicable risk appear. ResizeObservers invalidate content/chrome measurements; camera frames use
cached geometry and side hysteresis, not repeated scroll-size measurement. Focus,
caret, one natural scroll and keyboard viewport access must survive publications.

UI Move preparation excludes the cannon's own cell, including keyboard selection:
**Choose a different tile**. Valid cell zero stays legal from elsewhere. Revalidate
on revisions, never silently replace a target, and retain old copied records as
history. This safeguard does not change `quoteV6` or the Ledger interpreter:
independent wallets can still submit same-cell commands accepted by the backend.
No on-chain rejection rule is claimed. All other legality/prices/memo bytes remain.

### Depth, effects and concrete implementation budgets

Selected cannons have a persistent dual-tone ground footprint independent of Move
or aim expansion. Hover is lighter; committed destinations are distinct ghosts.
The canonical preview barrel and 2px/4px guide agree at encoded precision. Guide
materials depth-test without writing depth; ground height .028 and start offset
.42 cell keep solid cannon geometry above it. It is no collision forecast or
canonical rotation. Build/selection overlays also respect depth.

Tile darkening is capped at 20%, ≤128 cells: a 450ms hold then linear fade over
the remaining 1.75s. Real movement refreshes the under-ball cell; earlier cells
decay without altering ownership/minimap. The tail retains real displayed path
adaptively (350ms–30s to target about 26 projected pixels (roughly 32px sampled extent, ≤1.2 cells through camera changes)), max 1.2 travelled cells/
64 points per ball, 8,192 points total and 4,096 balls, with .98 inner/.50 outer opacity. Merge only
short collinear actual travel, preserve reflection corners, and keep birth time
so merges cannot refresh arbitrarily old points. A >2-cell frame may retain only
a suffix of the actual displayed displacement when its verified vx/vy/x0/y0
trajectory is unchanged; otherwise clear it rather than inventing a reflection
chord. Tile sampling remains bounded at 32 steps per ball/frame. When motion stops, no new samples
are generated and all tails expire within 700ms (250ms final fade). Wide-view
displacement may remain too small; strengthen the steady core rather than invent
travel. New tests intentionally supersede the former fixed .35s default cap. Reflections/wrap follow actual displayed travel;
stops/camera movement produce none. Reset on discontinuity/epoch/context restore;
reduced motion suppresses optional effects. Atlas/minimap colours never change.
No new full-screen pass, global bloom or per-ball light. These are work budgets,
not hardware performance claims; record actual measurements with environment.

| Contracts | New regression evidence |
| --- | --- |
| UX-04/05/06 | `elastic-playback.test.mjs`, retained expiry-checkpoint test, `measure_elastic_playback.mjs`, controlled rendered returns, actual installed observer and genuine browser lifecycle evidence labelled separately |
| UX-04/05/11/12 | `fluid-experience.test.mjs`: intermediate camera frames, anchored zoom, cancellation, reduced motion, follow stop/resume and identity fencing |
| UX-02/03/12 | Stable circular territory anchor, exact shifted map round trips/atlas areas/footprint clipping; populated navigation/gesture journeys |
| UX-07/08/10/13 | `payment-warning.test.mjs` and actual action-card browser assertions cover Move/Build-specific warning, ordinary Fire/Revive/Join warning, Help fee disclosure and frozen-packet binding. Same-cell UI guard with legal zero, unchanged canonical helper, historic packets and exact modern wallet copies |
| UX-05/12 | Separate wake/tail expiry, shared ball projection/depth hits, GPU guide occlusion and persistent selection |
| UX-02/03/11 | Actual desktop/390/320 toolbar/glass/action/keyboard/focus tests and recorded populated journeys |

All six exact-source CI gates and a separate production approval remain required.
Local focused passes are not source qualification. Historical release evidence
is not rewritten or treated as qualification for changed executable inputs.

## Player-refinement acceptance and review (UXR-01..25)

`tests/js/player-refinement.test.mjs`, the maintained controlled-clock/player tests,
`tools/verify_refinement_browser.py` / `player_refinement_browser.py`, existing
fluid/payment/browser regressions and actual depth/grid comparisons protect these
requirements. Controlled fixtures are not certificate/physical-device evidence.

| Findings | Enforced requirement / regression |
| --- | --- |
| UXR-01 | Frozen canonical placement intent; pan/zoom/Focus/revision/mode/removal/double-click input journeys and exact memo or cancellation. |
| UXR-02/03/21 | Immediate selection without camera movement, explicit panel-aware Focus, disabled Focus after explicit settling; several cannon locations. |
| UXR-04/05/13/17 | ≥240px normal action area where free space permits, bounded by actual room with the 96px usable-scroll floor; fixed toolbar slots through expansion, source anchor independent of Build/Move destination; actual transitional/settled geometry. |
| UXR-06/14/15/16 | Pending zoom accumulation/reversal/clamp, wheel versus continuous input, immediate ball-follow entry, max-zoom follow no-op; actual input plus intermediate-frame unit tests. |
| UXR-07/08 | Real .01/.05/1 pace, bounded projected travelled length, hold/fade, stationary expiry, seam/reflection/context reset; before/after actual-speed media. |
| UXR-09/10/11/12/25 | One prompt, direct/keyboard aiming and tile selection, compact exact wallet rows/icons, risk and financial values preserved at ≥14px; fee information remains in Help, solid glass fallback, different Revive icon, accessible names and long-press/keyboard help above the toolbar, without obscuring the action prompt. |
| UXR-18/19 | Meaningful circular anchor invalidation; atlas cache/revision bounds and DPR 1/1.5/2/3 cap, same projected map inverse. |
| UXR-20/22/23/24 | Smaller visible 76px aim ring/22px handle with 44px hit area, quieter grid, exact square destination footprint, shared warm translucent cannon geometry, prominent truthful routine Waiting. |

Settled financial-readability assertions must wait for the actual finite panel
layout transitions before scrolling a value into view. Retain exact containment
and exact clipboard/amount/memo assertions; a fixed sleep or a relaxed boundary
is not a replacement. Test expansion separately at controlled intermediate times,
including a paused transition, so a settled-state check cannot silently run early.

Initial acquisition, warm return, certified backlog recovery and exhausted
verified coverage with active Balls use the same central 52px spinner and
**Catching up with on-chain activity...**. This includes Trickle. Verified
playback with usable coverage remains uninterrupted by background fetches.
The ring is static under reduced motion, nonblocking, and has no opaque
backdrop, percentage or countdown.
Protection, operator pause, idle and integrity failures use their own status.

Before accepting a frontend change, reviewers must check:

- Was any canonical target moved, lost, replaced or reinterpreted after the gesture?
- Is each icon/control understandable without permanent explanatory clutter?
- Do any controls move under the pointer when an action expands?
- Are all amount/recipient/memo/payer/fee/risk values reachable, legible and coherent?
- Does camera movement improve usable composition, with no repeated recentering?
- Are trails/wakes perceptible at actual supported pace and derived only from travel?
- Could any cosmetic/preview motion imply a confirmed gameplay/payment result?
- Are financial, certificate, copy-consistency and clock/queue contracts preserved?
- Were populated awkward layouts, transitions, keyboard/touch and reduced settings tested?
- Is work bounded without another observer, atlas, per-frame world scan or permanent UI?

## Accounts and wallet instructions

One input accepts canonical principal, ICRC textual account or checksummed legacy
AccountIdentifier. Explicit subaccount is advanced. Do not infer a principal from
an AccountIdentifier or treat a wallet's displayed owner as its actual sender.
Remember valid public declarations locally when available; storage failure does
not block use or claim persistence. Change and Forget are Account actions.

Verify owner plus the default subaccount derives to the certified receiving
AccountIdentifier before showing principal-only instructions. A mismatch disables
preparation. Never substitute frontend/Ledger principals or a hard-coded address.
Nondefault receiving accounts require their complete ICRC representation.

The wallet panel exposes Amount (exact ICP), Send to (principal/default account),
Memo (canonical readable text), From (declared actual payer), Copy controls and
Fee information remains in Help; the superseded routine visible fee row is removed. Beneath the ordinary wallet fields, Fire,
Revive and automatic first-cannon Join show “Payments and unused ICP are kept;
no automatic refunds.” For Move or additional Build with an explicitly selected
destination (including valid cell zero), replace that generic warning with exactly:

> If another player claims your chosen tile before your action is processed, the action fails and your ICP remains spent.

Never show both warnings. Unchosen destinations do not expose a copyable packet
or this destination warning. Choose the warning from the current verified instruction packet. This is explanation of the
existing race/retention risk, not a change to on-chain eligibility or refunds.
The warning stays in the same natural panel scroll, without another disclosure.
The ordinary handoff has no legacy-address or hexadecimal-memo controls. Internal
AccountIdentifier/hex validation and historic records remain compatible. Display
heading is screen-relative; wallet memo direction remains canonical. Copy the
complete unchanged memo, never manually substitute the displayed angle.
No Prepare → Confirm → Report chain. Editing and wallet instructions share a panel.
Canonical quote helpers are the sole price/legality convenience implementation.
Partial quantity is described as “Up to N”; no guaranteed fulfilment or refund.

Every handoff captures the current complete proposal. Explicit target, action,
quantity, heading and annotation changes replace the displayed amount, recipient
and memo together. Account history retains the previous complete instruction as a
read-only record. Any payment already submitted to the Ledger is unaffected.

A denied copy shows exact selectable text and claims no success. A pending
clipboard result may save the old captured instruction only in history. It cannot
show stale manual Copy or success feedback on a newer proposal. Native selection,
manual fallback and button Copy all require current payment authority. An invalid
proposal has no copyable values. Closing or reloading retains scoped history.

Saved wallet instructions and verified account outcomes are separate. Manual Copy
does not submit a transfer. An old reported index is insufficient. Migrate those
records to unknown local history and never infer a receipt from amount, payer,
timing or an untrusted index. Optional signed Pay uses exact authenticated receipt
association through the bound transfer intent and Ledger block. Ledger confirmation
and verified game outcome remain distinct. Cached receipts are historical.

Standards: [ICRC-1 accounts/memo](https://github.com/dfinity/ICRC-1/blob/main/standards/ICRC-1/README.md),
[canonical textual accounts](https://github.com/dfinity/ICRC-1/blob/main/standards/ICRC-1/TextualEncoding.md).
Standard support does not establish a wallet's UI compatibility; report actual
no-transfer wallet coverage separately.

### Read-only ownership inspection

Help offers Inspect ownership. Tap an object or tile, use Enter to inspect the
centre of the board, or press B in this mode to cycle through displayed Balls.
The status line reports a stable player ID and, when a sending account is
declared, its relation to that account. Expand Exact owner account to see the
canonical account. Cannons, Diverters, Balls, Reservoirs and separated territory
resolve through the displayed ownership state. This mode is informational and
uses no construction or payment action.

## Status and live lifecycle

One resolver drives indicator, details and preparation gating. Certified facts:
configuration, source/destination, entities and authenticated trajectory/time.
Operational observations: run/pace, health, treasury and source-worker queries.
Local facts: verified-delivery age/errors, clock/queue, visibility and renderer.
Do not describe operational telemetry as certified game state.

Precedence: authentication/render failure → unavailable/stale delivery → observed
operator stop/transition → source/processing error → protection (Refuelling only with actual pending treasury evidence)
→ empty/dormant idle → presentation resynchronising/waiting → advancing Slow/Live.
An unchanged head with a fresh valid certificate is not stale. A successful fetch
alone is not advancing motion. Retained verified motion may finish after a
producer stop; details explain that distinction. Acquisition/catch-up and
waiting use the exact labels above. Temporary delivery says **Temporarily unable
to reach the game. Retrying automatically.** Retain the trusted scene, remaining
verified intervals, camera, selection and drafts. Known stale authenticated heads
stay rejected without lowering the sequence floor. Transport failures retry with
500ms–30s exponential backoff/jitter and no permanent attempt threshold; the
application owns read-only retries (SDK transport retries are zero). Typed SDK
`SysTransient` replica rejections also retry, even over HTTP 200; arbitrary reject
text cannot downgrade a signature, binding or history failure. Failed
operational queries never retry faster than their normal two-second cadence; hidden
scheduling remains bounded at 15s observation / 60s operational refresh. Visible
return initiates an immediate fenced retry. Fresh certificates and successful
sequence/artifact admission are required for recovery; HTTP success alone is
insufficient. Unknown failures, invalid signatures/root/canister/artifact/history
conflicts remain blocking. **Unable to verify game data.** offers **Retry
verification**, which starts a new complete authenticated session, never merely
clears an error flag. An expired certificate is rejected and a fresh one requested;
future/bad certificates remain untrusted.

A small resolver debounces delivery labels (700ms entry, 1200ms minimum display)
without delaying financial safety transitions. A missed optional operational query
retains the previous state and its original age. It never independently announces
Reconnecting. Preparation still requires operational age <15s, observation age
<30s, valid binding and open healthy admission. Action rows, draft values and
copied packets retain fixed geometry; stale Copy controls disable without a new
Reconnecting paragraph. Top status has a fixed-height control; full detail is
available through it.

UX-03/06/12 sizing uses the natural action-content height and available viewport
space, never the interpolated height of an expanding body. Content mutations
(including instructions hidden and restored within one frame) invalidate cached
measurements and commit on a bounded animation frame even if ResizeObserver sees
no net size change. Readiness-only disabled/ARIA changes are not layout events.
Settling requires the intended body target, completed expansion/accommodation and
stable frames with no pending layout work; a finished transition alone is not
proof of correct sizing. Status-only transitions preserve action, destination,
quote bytes, scroll position, camera and panel rectangles throughout the change.
`verify_panel_geometry.py` exercises Fire/Move/Build at desktop, mobile, contracted
viewports and reduced motion, recording each frame without forcing private layout.

Public cycles are secondary: **Cycle data temporarily unavailable** when no valid
sample exists, without zero-second burn estimates or unavailable numeric prose.
The existing minute-scale monitor retires aborted/deadline operations, fences late
responses, retries with bounded backoff and recovers without refresh. Net/gross,
credits/refunds/reservations and runway caveats belong in advanced documentation.
No speculative countdown. Ordinary buffering does not close admission; missing
verification/configuration/source binding or real admission failure does.

Observation/status scheduling is independent of rendering and panels: bounded
single-flight operations, generation/abort fencing, backoff and teardown. Hidden
tabs may suspend. Returning refreshes verified information; a substantial gap uses
the authenticated recent-snapshot path rather than long fast-forward playback.
Retained-gap recovery remains bounded; no weakened continuity/anti-rollback.
Camera/valid selection survive; cosmetic history resets at discontinuities.

Planning reads latest verified state, while presentation advances separately.
It never recreates the clock or discards the queue. One usable complete low-rate
interval can start immediately. At Trickle, one tick still represents about 100
seconds of production scheduling; removing an extra interval cannot remove that
cadence. Idle terminal coverage drains without inventing future simulation.
Reduced motion suppresses cosmetics, not live updates. Old live-pause preferences
are ignored narrowly; replay controls/preferences remain separate.

## Projection, effects and budgets

Fixed orthographic isometric projection; game remains 2D. Drawing, picking, aim,
preview and camera share one invertible ground-plane mapping. Pointer headings
are computed in world space. Wrapped copies keep one logical identity. Use shortest
toroidal displacement; never change canonical coordinates/memos/physics precision.
The screen heading is 0 up, 90 right, 180 down, 270 left (clockwise). The pure
`headings.mjs` layer inverse-projects screen direction before encoding canonical
world centidegrees/u16. Screen 0 maps to world 225; screen 45 to world 255.
The guide/ghost use the final encoded heading. Existing cannon directions and
stored instruction angles retain their original canonical world meaning. Saved
packets restore their canonical text directly, never through a lossy display
round trip. Fire defaults to the selected cannon's direction; Join defaults up.
Intentional current drafts survive appropriate edits; unrelated contexts do not
inherit the old hard-coded 37.5°.

A restrained visual handle retains a 44px hit area. Fire/valid Build aiming also
owns a bounded 52–76px mouse / 60–88px touch vicinity at pointer-down. Clicking
sets heading, dragging updates continuously, and leaving that region never
changes ownership of the gesture. Outside it drags pan. Move always selects tiles;
inspection selects cannons. Two pointers permit pinch/pan immediately. Cancel,
freeze/visibility/context loss release input without committing a destination.

Handle arrows adjust one degree, Shift five degrees and Alt 0.01 degree; canvas
[ / ] also adjust heading. Join's compact direction pad supports the same keys.
For Move/Build, focus the arena: Alt+arrows traverse canonical cells and Enter
commits the highlighted cell after current legality checks. Ordinary arrows pan.
Canvas bracket keys use the same 1° / Shift 5° / Alt 0.01° adjustment when the
handle yields in a short viewport. No small-handle discovery or numeric form is
required for pointer aiming.
Build requires an explicit eligible site; first Join placement stays automatic.
A proposal invalidated by a verified revision remains at that canonical cell and
unavailable, never silently switches to another or to automatic placement.
Connected Balls counts friendly Balls on the Cannon’s connected territory. My cannon/My cannons is an icon with a 44px target and keyboard and touch explanations. Explicit roster and Account choices frame their Cannon, including after Ball follow. A fresh visit offers free exploration or the Field Guide before asking for a sending account. Remember the visit independently of the declaration. Menu can reopen Welcome.

Real, selected, Move and Build cannon bodies share base/turret/barrel/accent/muzzle
geometry and transforms. Selection overlays the full verified body in restrained
warm translucent gold with a dark contour. Ghosts use a more translucent yellow
material and dark edge. Move retains the source's verified heading; Build follows
the quantized draft. The destination border traces the canonical square tile,
projected as a regular diamond. Source and destination stay distinct. The minimap
retains ownership, viewport/markers and toroidal picking, with no fixed atlas-cut
outline. Guide clipping uses cached actual UI rectangles only on intersecting
rays; direction/memo never change. Intermediate grid contrast fades smoothly;
close tile targeting and genuine ownership boundaries remain legible. The existing
white-ball speed tails and tile wakes remain unchanged.

Matte shallow tiles, coherent ownership, volumetric bases/turrets/barrels and solid
spheres with shared lighting/contact shadows. Local aim uses a distinct short
ground guide. Balls have an unlit, tone-mapping-independent white core, shared soft white glow
and minimum ~2 CSS-pixel core at wide views. No perpetual bobbing. A tapered white tail and bounded darkened-cell wake use only actual displayed
travel. The authoritative lifetime, point-count, screen-extent and stopped-frame
budgets are specified in “Depth, effects and concrete implementation budgets”
above; the former fixed 350ms trail and squared 1,250ms wake are superseded.
Reset on backward/discontinuous time, resync/source/world change or graphics
restoration. Reduced motion removes tails/darkening while retaining white cores.

No million-object graph, million-cell per-frame scan, per-ball dynamic shadows or
unbounded effects. Share geometry/materials, instance visible tiles/entities, use
overview LOD and bounded cosmetic state. Cap DPR at 2 and the drawing buffer at one million pixels; explicit context loss/error,
recover renderer without replacing verified session; dispose resources on teardown.

Copy/layout budgets (dynamic addresses, prices and memos excluded):

| Surface | Budget / constraint |
| --- | --- |
| Permanent arena chrome | At most 20 words; one primary status, no technical paragraph. |
| Cannon inspection | At most 30 words plus contextual labelled actions. |
| Action restriction | One reason, normally at most 12 words. |
| Replacement choice | One inline choice, normally at most 18 words. |
| Ordinary wallet view | At most 65 static words, including the mandatory retention information; network-fee explanation stays in Help; one scroll. |
| Account declaration | At most 40 words before advanced detail/history. |
| Help | Secondary, at most 110 words. |
| Technical status/history | Disclosed; bounded source data/records, no default-arena paragraph budget. |

Financial warnings are explicit exceptions if more information is necessary; never
hide them to satisfy a count. Cards are at most 360 CSS px wide, bounded by viewport,
keyboard/safe-area space and navigation widgets. Financial values remain at least
14 CSS px and primary controls target 44 px. Critical text has restrained translucent
backing/contrast, not unreadable text floating directly over territory. During a short keyboard viewport, financial-field editing uses one bounded camera
accommodation after resize, while the redundant drag handle/player chooser yield
space to the focused field; the cannon/guide, minimap and cycles remain visible.
They restore when space/focus returns. No accommodation runs under an active pointer
or on publication updates. Account and
input nodes are retained across background updates, preserving selection/caret.
Latest-state previews never replace displayed authoritative entities or clocks.

For a square torus of side L and CSS viewport A×B, the actual projection's minimum
scale is `(1+1e-7) * max(A/(L√2), B/(L√(2/3)), min(A√2/L, B√6/L))`.
These are the limiting integer period translations; a slightly smaller scale admits
positive-area repetition. This is not a world-axis bbox or whole-diamond fit.
Bounded historical boards retain bounded fit semantics. Terrain fragments use
clipped viewport intersections; each logical entity chooses one projected visible
copy, shared by picking, shadows, guide and UI anchoring. Minimap footprint is the
actual inverse-projected quadrilateral, clipped/split at canonical seams.

`terrain-surface.mjs` creates one exact RGBA ownership/boundary atlas from compact
verified territory layout (4 MB for 1000²). Main shader and cached overview consume
this same raster/layout. Ownership colour is never centre-sampled into mixed blocks.
Fine anti-aliased procedural tile divisions fade at subpixel scale; real boundary
bits persist longer. Geometry is a continuous top plane per intersecting toroidal copy (a shallow box only for bounded historical boards),
not a million-object graph. Selected/eligible cells remain unit-size overlays,
independent of terrain detail. At imprecise zooms, Focus provides precision instead
of highlighting coarse blocks as legal. Ownership/palette revisions compare compact row runs and update dirty cells plus
edge neighbours in the persistent atlas, with at most 32 single-row GPU updates or one bounded full persistent-atlas upload for a larger change; camera movement/render frames do not scan or allocate the million-cell map.
The overview paints those same cached dirty rows (full exact regions on initialization),
not a second ownership model. A one-cell capture dirties at most three rows; no
million-cell buffer is allocated for an incremental capture.

Limits remain 4,096 instances per entity batch, 8,192 preview cells, 128 cosmetic
tiles, 4,096 short tails, at most 25 candidate world copies, DPR ≤2 / one million
drawing pixels. Geometry/materials are shared; no per-ball lights/shadow maps,
full-screen bloom or independent simulation clock. Resize buffers only when their
actual dimensions/DPR change. Texture/canvas memory is disclosed separately from
JS heap. All geometry/effects are presentation only.

## Tactical presentation and elastic verified return (UX-02/03/04/05/11/12)

The visual priority is luminous moving ball, selected/actively aimed cannon,
other real cannon, committed preview, meaningful ownership boundary, ordinary grid. CSS custom properties in `style.css` maintain surfaces, ink,
quiet text, accent, invalid and cannon material tokens; renderer reads its cannon
colours from those properties. Ownership colours remain the exact atlas palette.
Cards use smoked graphite glass, an 8px corner, fine highlight and modest local shadow.
Button feedback is 120ms; local aiming is immediate. No full-screen blur/scrim.
Amount is dominant, but recipient/memo/payer and the fee/retention warning remain
ordinary accessible content. Important text targets 4.5:1; disabled text remains
readable. Forced colours uses system pointers; reduced motion removes transitions.

| Input state | Resolution / presentation | Regression |
| --- | --- | --- |
| Empty / camera capture | Grab / grabbing, no pretend touch pointer | shell pointer journeys |
| Displayed cannon | Shared projected base/barrel hit, pointer + footprint contour; opponent inspection only | `interaction.mjs`, tactical tests/browser |
| Captured aim | Local reticle SVG, 14×14 hotspot, native crosshair fallback; gesture cannot pan | aim/pinch/cancel browser checks |
| Legal Move/Build hover | Disposable unit-cell contour + faint filled ghost; never changes quote | shared resolver + tactical browser |
| Chosen target | Persistent stronger contour + translucent ghost, never actual relocation | existing canonical selection/quote browser tests |
| Illegal hover / invalidated target | Cross/negative contour; retain target, block new unsafe copies | canonical revision/invalid-click checks |

Hover and activation use `resolveInteraction`; DOM surfaces win, then captured
input, placement, cannon inspection, camera. Hover is recomputed from one retained
pointer during visible rendering, without network calls or cell scans. Leave,
hiding, graphics loss and overlays clear it. Touch and keyboard do not need hover.
Card-side hysteresis avoids flipping while its current side still fits.

The minimap projects one canonical atlas into the same sqrt(3)-aspect diamond as
the arena. `diamondMap` provides exact forward/inverse transforms for ownership,
markers, seam-clipped viewport polygons and navigation. Transparent corners are
CSS-clipped and rejected by hit testing. A captured drag outside the diamond
retains its last valid point; it does not clamp to an unrelated corner. Arrow keys
move in projected screen directions. Width is 164px desktop / 124px narrow.

Grid footprint derivatives use continuous `ground` before wrapped lookup, not
`fwidth(mod(...))`. Torus geometry has no boundary skirt. Same-owner seams must be
compared at equivalent pixel phase; real boundary bits must remain visible.
GPU pixel comparisons, not a plausible shader edit alone, qualify a seam claim.

Local barrel orientation uses the final canonical encoded heading only for the
selected displayed cannon at the same planning cell. A latest-position difference
uses a separate ghost. Cancel/invalid heading removes the override; verified
`c.heading` is never written. A 2px light / 4px dark `Line2` guide has stable CSS
width. Its short ground direction is intent, not collision prediction.

Balls have unlit white cores and batched camera-facing depth-tested halos.
The bounded adaptive real-travel history and held/fading cell wake follow the
budgets above, with seam unwrapping and discontinuity resets. Overlaps never
accumulate in the ownership atlas or minimap. Stationary cores can glow, but
cannot generate travel.

Visible observation is due every 250ms (the worker additionally honours delivery
backoff); hidden-but-executing checks are due every 15s, operational refresh every
60s. Hidden rendering, pointer and optional-cycle work stops. There is one pipeline,
single flight per worker, finite scoped HTTP deadlines and normal certificate /
continuity / anti-rollback policy. No wake-lock or throttling workaround. Hidden
queues retain the most recent complete useful verified interval and trailing
checkpoints, using existing segment initial/final state, event data and players.
This explicitly supersedes the tactical two-second-tail policy: polling the same
head must not consume a remainder. After admitting a newer hidden interval the
application may discard older unseen visual history and move to the retained
interval's start, never its last two seconds. The same queue/clock objects remain;
8MiB/24-segment limits still apply. No duplicate world cache or independent verifier
is introduced. Receipts, quotes and account state use the latest authenticated
head regardless of displayed history. A byte-limit conflict may require retaining
only an authenticated checkpoint, honestly leaving no motion.

On return, an existing remainder resumes immediately; a newer retained complete
interval starts at its beginning, without replaying superseded history. Consumed
motion is never rewound or looped. With no unconsumed coverage, keep the last scene
and say Waiting for next update. Warm reconstruction occurs before a round trip;
fresh certificate/operational admission is still required for new instructions.
An intentional forward skip clears cosmetic history and reacquires a valid followed
ball through the same short toroidal camera transition, preserving zoom and local
controls/packets. Cold foreground startup chooses one complete retained authenticated
interval within the optional two-second bound and starts through the verified
resume path, without a compulsory future publication. Later admissions retain
the established jitter/buffer policy. Missing history chooses the latest snapshot
once; a late response can never rewind an already displayed world.
After a newer same-identity snapshot is authenticated, recovery retains useful
unconsumed verified coverage even before first playback. Otherwise retention
misses can repeatedly erase the buffer before startup completes. This recovery
uses the same clock/queue and verified-only interval path as warm return; it does
not change producer pacing or authenticate an unavailable span. When the retained remainder ends, adopt the already cached authenticated anchor,
including terminal expiry/checkpoint state, without waiting for another motion
publication. The next verified interval must match the explicit new source fence; presentation skips the missing span without
interpolating it. An epoch/source identity change uses the existing authenticated
recovery and invalidates incompatible following. Discard/reload does not trust a
stored scene as freshly authenticated.

One application policy (`elastic-playback.mjs`) estimates arrival from distinct
advancing certified heads, not repeated certificates or unchanged-head replies.
It retains eight interval-normalized cadence samples and requires two differences
(three distinct advancing observations). The median cadence is bounded below by
the publication duration at the actual supported pace. Confidence expires after
three observed periods plus twice the largest complete delivery duration in the
last eight distinct heads; insufficient or expired evidence falls back to nominal.
The delivery term covers a late request/catch-up window instead of declaring the
estimate stale merely because that request exceeds three short Normal periods.
A controlled actual-clock/player reproduction of a measured 22-second gap with
10.5-second prior delivery proves conservation while sufficient verified coverage
remains. This is advisory timing confidence, never certificate freshness or a
continuous-delivery promise. Pace/context changes
reset evidence. Estimate timestamps/periods are operational observations, never
certified predictions. Late arrival uses another estimated period as an uncertain
horizon and may conserve remaining coverage at the lower rate, eventually exhausting
it rather than promising infinite playback. The last valid pace hint may continue
presentation through an operational-query failure; it never authorizes payments.

Spendable verified ticks exclude the largest of the existing fast-mode reserve
(`buffer target − publication ticks`), maximum observed complete delivery-cycle
duration times nominal pace, and observed peak-to-peak arrival jitter times nominal
pace. Arrival jitter is the range of the last eight interval-normalized timings
between distinct advancing heads; unchanged heads do not extend or alter it.
The bounded window releases old jitter, and insufficient cadence still uses
nominal pacing. A real Lifeline reconnect gap of 20.3781 seconds exposed a stall
when only the 20-second median and .1985-second request duration were considered;
the observed .5193-second arrival spread supplies the missing presentation margin.
Using the largest avoids counting those margins repeatedly. This preserves Normal's
already qualified delivery headroom: a real 4.35s fetch exposed a stall when an
initial policy incorrectly accelerated through that reserve. Slow-mode startup
still needs only one complete interval; its legacy extra reserve is zero, and a
measured delivery margin never becomes a compulsory second-publication threshold.
Spendable ticks divided by estimated time until the next distinct head selects a
target of 0.5–1.5× nominal, with factor slew limited to 0.12 per wall second.
Large supported-tier changes clamp the effective presentation rate into the new
0.5–1.5 bounds immediately (zero means stopped); ordinary in-tier changes remain
smooth. Warm return re-bases the rate, not the clock, so a stale Normal rate cannot
consume a retained Trickle interval in one second. The pinned DTR clock still enforces the endpoint; its application-configured internal
rate is unity so the two adaptations do not multiply. No game speed, physics,
source timer or conservation threshold changes. Bounded intentional delay is
disclosed as Live/Slow · delayed when more than ten nominal wall seconds behind
the accepted head. That disclosure is secondary to error/protection/idle status
and does not itself prevent safe latest-head preparation. Actual network catch-up
and no-coverage waiting remain different states. Diagnostics distinguish producer
nominal/supported rate, effective presentation rate and retained-buffer bytes.

For a one-tick Normal stream, verification and delivery can take longer than a
single interval. Its presentation controller builds a short lead during the
speed-up and tapers the rate while verified coverage is thin. It uses only
distinct authenticated arrivals and the existing clock. An extended delivery
failure still runs out of verified coverage and enters the waiting state.
Payment readiness and the current authenticated head remain independent of the
short display delay.

Controlled canonical-player comparisons retain 80s of a .8-tick Trickle remainder,
versus about 2s with the deployed policy, and a complete 1-tick recent interval after
several hidden admissions. These are controlled clocks, not production/lifecycle
or continuous-delivery guarantees. The release report records exhaustion, delay,
byte bounds and real rendered/browser coverage separately. A frozen browser cannot
execute background checks, and exhausted verified coverage cannot produce motion.
Health replies retain request-start age and lifecycle generation; pre-hide replies
cannot become fresh after return. Certificate freshness uses actual certificate
time plus monotonic elapsed time. No authentication/freshness check is relaxed.
Frozen/BFCache pages disarm scheduling; resume re-arms once. Discard/reload follows
normal authenticated boot. Hidden/offline requests can be throttled or suspended;
there is no background freshness guarantee. Two tabs have bounded independent
readers; no new leader-election service is introduced. Measurements and actual
browser visibility coverage belong in the tactical release report, separately
from controlled-clock policy tests and hardware/device claims.

Adopted research principles: [Riot UI](https://www.riotgames.com/en/artedu/user-interface-design)
(task hierarchy), [Riot clarity](https://www.riotgames.com/en/news/valorant-shaders-and-gameplay-clarity)
(readability within performance constraints), [Ubisoft](https://news.ubisoft.com/en-us/article/3FpgxppxEUmS0dciV2vsY7/create-the-unknown-communicating-information-in-games-is-more-complicated-than-you-think)
(function before ornament), Xbox [contrast](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/102)
and [additional cues](https://learn.microsoft.com/en-us/xbox/accessibility/xbox-accessibility-guidelines/103)
(shape as well as colour). Lifecycle follows [Chrome](https://developer.chrome.com/docs/web-platform/page-lifecycle-api),
[visibility](https://developer.mozilla.org/en-US/docs/Web/API/Page_Visibility_API)
and [throttling limits](https://developer.chrome.com/blog/timer-throttling-in-chrome-88).
[Cursor](https://developer.mozilla.org/en-US/docs/Web/CSS/cursor),
[wide lines](https://threejs.org/docs/pages/Line2.html) and camera-facing halo
semantics use the pinned local Three/standard CSS facilities. No borrowed art/assets.

## Public operational cycles

The optional reader directly queries management canister `aaaaa-aa`, method
`canister_status`, with backend as argument and effective routing ID. It retains
mainnet root/query-signature verification and uses existing SDK Actor/Candid.
It does not query an invented method on the game actor or access `canister_metrics`.
The display requires public status visibility; verify the installed permission
read-only before release. Preserve unrelated settings; setting changes require
separate explicit approval. See
[status policy](../../config/europe-public-status.json) and [operator procedure](../operations/S14_OPERATOR.md).

Cycles displays the management response's total `cycles` balance. The
optional parenthetical daily estimate is reserved for a verified backend
measurement. European Rules20 certifies the estimate in the composed root.
Historical Rules19 deployments without this capability show the balance alone. The browser retains only its latest management balance
observation and fences pending requests on hidden return. The separate
reserved and idle cycles figures keep their original meaning.

One independent optional worker queries at 60 seconds, bounded exponential failure
backoff to 300 seconds, generation fencing, visibility reset and teardown.
A 12-second request deadline aborts only the dedicated telemetry SDK agent's query
and certificate-key fetches, including response bodies. SDK retries are disabled
for this optional read; the monitor owns retry/backoff. The SDK-supported one-target
memory key cache keeps the default five-minute TTL without waiting on IndexedDB.
The in-flight slot retires at the deadline even if the underlying transport does
not settle after abort. Late responses cannot publish samples or create a second
loop. Hiding/resuming generation-fences the old read and schedules one fresh
bounded attempt; no reload is required. Stop aborts telemetry and cannot resurrect
timers/results. Without a valid sample the compact display and ordinary error say
**Cycle data temporarily unavailable**. Valid values use bounded formatting and
an estimate only after the minimum real sample window. Reset causes, sample
age/window, idle/reserved values and net/gross caveats belong in advanced
verification diagnostics and this explanatory contract, never in ordinary errors.

Stale/collecting/unavailable are explicit, never fabricated zero. It cannot block verified observation, essential lab_status or
payment preparation. The superseded runtime_health frontend meter/await is removed;
backend endpoints, treasury accounting and pacing are untouched.

Primary references: [management interface](https://docs.internetcomputer.org/references/ic-interface-spec/management-canister/),
[abstract balance/routing semantics](https://docs.internetcomputer.org/references/ic-interface-spec/abstract-behavior/),
[status setting](https://docs.internetcomputer.org/guides/canister-management/settings/),
[execution version counter](https://docs.internetcomputer.org/references/ic-interface-spec/canister-interface/).

Performance targets (not claims): desktop 60 fps, physical phone 30 fps; measure
p50/p95 frame time, interaction delay, heap, draw/instance counts and verification
interference on populated journeys. Release report records measured budgets and
environments, including viewport versus physical-device limits. The release report must identify software-rendered VM measurements explicitly; a
mobile viewport or text-size emulation is neither a physical-phone nor native
browser-zoom pass. No maximum-world
qualification is inferred from a small fixture or an empty production screenshot.

Preceding minimal-isometric release baseline (8 November 2026, Chromium 153, software
ANGLE/SwiftShader VM, seven-second steady populated canonical fixture, no video):

| Viewport | Frame p50 / p95 | Draw CPU p95 | Visible tiles / draw calls |
| --- | --- | --- | --- |
| 1440×900 | 216.6 / 266.6 ms | 6.6 ms | 1,147 / 7 |
| 390×844 | 66.7 / 116.6 ms | 5.9 ms | 353 / 7 |
| 320×640 | 50.0 / 66.7 ms | 5.7 ms | 241 / 7 |

Measured JS heap was 13.5–13.8 MB; it excludes GPU/process memory. These software
results miss the frame targets and do not qualify a hardware desktop, phone or
maximum population. Geometry sharing, cached visible layout, bounded uploads,
no MSAA and the one-million-pixel cap are the measured design's detail limits.
Automation click-to-visible durations include Playwright/input/stability overhead
and must be labelled accordingly, not presented as isolated input-handler timing.
Keep raw measurements and fixture/source identities in the release evidence.

Player-centred review measurements (same software renderer, seven-second windows,
no video; these are observations, not hardware budgets met):

| Viewport / fixture | Frame p50 / p95 | Draw CPU p95 | JS heap | Visible entities / ground instances |
| --- | --- | --- | --- | --- |
| 1440×900, one cannon/ball | 83.3 / 116.6 ms | 6.5 ms | 15.96 MB | 2 / 1 |
| 390×844, one cannon/ball | 33.3 / 83.4 ms | 8.5 ms | 17.21 MB | 2 / 1 |
| 320×640, one cannon/ball | 16.7 / 33.4 ms | 5.0 ms | 17.05 MB | 2 / 1 |
| 1440×900, three cannons/balls at seam | 100 / 316.6 ms | 18.3 ms | 18.32 MB | 6 / 2 |
| 1440×900, cached fragmented terrain (no visible entities) | 16.7 / 16.7 ms | 0.4 ms | 17.66 MB | 0 / 1 |

The one-ball software frame measurements improve on the preceding baseline; draw
CPU is similar with added overview/glow/tails. The six-entity seam sample remains
slow and misses targets. No hardware smoothness or maximum-population claim follows.
Heap excludes GPU/process memory; the persistent 4 MB atlas, 1000² overview backing
canvas and GPU texture are separate bounded resources. A single-cell capture
reuses the atlas and uploads at most three rows / 12 KB. There is no repeated
million-cell raster reconstruction per frame. Automation click-to-visible
measurements (0.09–1.95 seconds in the small scenes; 1.38–1.70 seconds in the
six-entity sample) include browser input/stability scheduling and software rendering,
not just handler time. Hardware interaction latency remains unqualified.

The focused player regressions are `player-camera.test.mjs`,
`player-headings.test.mjs`, `player-terrain.test.mjs`, `player-motion.test.mjs`,
`public-cycles.test.mjs`, and `tools/player_playability_browser.py` called by the
existing populated HTTP browser harness. Existing playback, lifecycle, status,
quote, memo, handoff and authentication regressions remain required. The review
report records exact commands, scope, inputs and results rather than treating
synthetic fixtures as certified mainnet or physical-device evidence.

Installed camera/placement regressions (UX-04/12) must wait for deliberate camera
transitions to settle before assigning a test view or measuring a wheel anchor.
A predicate waiting for a committed destination is read-only: it must not open a
panel or press Locate, which intentionally cancels an uncommitted gesture. Keep
the exact cell/memo and continuous-playback assertions after that setup; a hidden
or merely enabled stale instruction field is not a successful preparation.

## Development, source qualification and production release

Local development may use focused assertions, synthetic fixtures and `--no-video`
for fast iteration or uncontaminated performance measurement. A focused pass is
not repository-wide source qualification or a substitute for visual review.

Source release qualification requires a reviewed clean source revision, an auditable
complete frontend manifest and all seven substantive exact-source standard gates in
[the verification workflow](../../.github/workflows/verification.yml):

1. Source conformance.
2. Native conformance.
3. Packaged DTR and clean consumers.
4. Runtime-lab Wasm.
5. Browser HTTP and Web Crypto.
6. S14 and million-cell installed-IC qualification.
7. Immutable frontend Wasm and content identity.

The [financial workflow](../../.github/workflows/delegated-payments.yml) adds two
substantive jobs. The [prelaunch workflow](../../.github/workflows/developer-speed.yml)
adds two for the temporary developer and capped Trickle build profiles.

A failed, skipped, cancelled or incomplete substantive gate blocks production
approval. “BLOCKED production inventory (not a pass)” is informational and supplies
no qualification. No renamed job, focused subset or unchanged-component assertion
waives the required hosted gates. Reuse evidence only with explicit executable
input/artifact identity justification; preserve original failures and qualifications.

Substantial visual changes also require a small actual-application visual review:
populated desktop, 390×844 and 320×640 screenshots and short desktop/mobile
recordings. Cover selection/aim dragging, Move/Build, coherent copy/replacement,
card close/reopen while motion continues, minimap/seams, and genuine waiting/resume.
Several journeys may share a recording. Keep captures tied to source/module/artifact
identities; synthetic/accelerated fixtures are not mainnet timing or certificate
proof. No generated mock-ups, empty-world-only review or assertion-only waiver.
Keep physical-device, native-keyboard, actual-wallet and hardware-GPU limits honest.
Software frame measurements are evidence, not a smoothness pass.

Production approval is a separate explicit authority after source qualification
and visual review. Follow the installed paid-game [operator procedure](../operations/S14_OPERATOR.md).
Retain the exact compatible recovery Wasm and asset inventory. Verify the installed
module, served assets, backend binding, CSP/security headers and paid-state
preservation for every authorized same-ID embedded frontend upgrade.
A source commit or controller access alone grants no production operation authority.

## Review checklist

- Reject unnecessary permanent controls, duplicated messages, ordinary developer
  concepts, hidden playback side effects, unsupported payment-success claims and
  unmeasured rendering complexity.
- Test the UX-01..13 matrix semantically: actual clock/queue, exact clipboard bytes,
  canonical legality, keyboard/focus, reduced motion, seams and context recovery.
- Keep payment, certificate/anti-rollback, source and financial assertions intact.
- Preserve published source/dependency/runtime provenance; evidence-only updates do
  not justify rebuilding a qualified runtime artifact.
- Record test environments, exact commands/conclusions and concrete release
  blockers in the release report. Temporary task authorization/status belongs in
  that report or operator procedure, not this product contract.


### Final visual closeout: composition, material and input modality

UX-03/11/12 retain the UXR interaction fixes above. The selected real cannon
owns the toolbar throughout Fire, Move and Build. While its visible contextual
strip is open, the redundant **My cannon** navigation is temporarily invisible
without collapsing its reserved chrome geometry. Close/offscreen navigation restores
it. A single composition command per action, committed site, viewport contraction
or explicit Locate keeps the source and preview in the usable narrow-screen band.
It uses the existing interruptible camera controller; pointer ownership wins,
angle edits and ordinary publications do not repeatedly recenter. Software-keyboard
accommodation may be immediate and reduce scale within the non-repeat limits.
The card retains one usable scrollport and stationary icon slots. Working-space
Focus checks the actual header safe area as well as the card exclusion.

Build and Move use the canonical cannon model in filled, depth-tested warm
translucent yellow with a dark contour and soft contact cue; no exposed mesh triangles. The ghost is local,
provisional and subordinate to the real solid cannon. Selection highlights the full source body; the chosen destination has an exact
square tile contour projected as a regular diamond; hover is faint, invalid remains crossed. Avoid duplicate inner markers
and opaque selected-tile fills beneath the ghost. No world, quote or memo changes.
Materials/geometries remain shared and are disposed once.

Mouse buttons retain native title hints. A click retaining DOM focus must not
leave the custom hint visible. Genuine keyboard focus shows a concise timed hint
with visible focus; activation/focus departure dismisses it. Touch long-press
(550ms) reveals the name/reason without activating the action, then expires within
2s. Cancel, view dismissal and mouse departure clear hints. Ordinary taps do not
leave floating labels; semantic names and 44px targets remain.

The exact ownership atlas/palette is unchanged. A uniform restrained lightness
factor, quieter zoom-filtered internal lines and shallow repeating edge relief
give the surface depth without fake ownership edges or noisy per-cell colours.
Continuous pre-wrap derivatives and separate ownership boundaries remain mandatory.
No new renderer pass, lights, blur or effects history is introduced. Glass receives
a restrained inset edge highlight; financial contrast and stable measured geometry
outrank transparency. Aim guide depth and the 44px interactive handle are retained.

Regressions: `player-refinement.test.mjs` tests bounded composition and toroidal
source/preview inclusion. `verify_visual_closeout.py` uses real component input at
1440×900, 390×844 and 320×640, four sites/headings, 430/300px keyboard contractions,
hint modality, exact payment/warning reachability and toolbar rectangles.
`verify_refinement_browser.py` retains UXR-01..25, and the existing tactical-grid,
fluid-depth and actual-speed motion checks protect the physical presentation.
Matched populated captures and recordings are required; emulated viewport/DPR and
SwiftShader evidence do not establish physical-device, hardware or genuine hidden-tab
coverage. All applicable substantive exact-source release gates remain required.

## Optional sound (UX-04/05/06/12)

The [audio contract](B2Z_AUDIO.md) adds silent-by-default, explicitly enabled
lossless music and viewport-filtered displayed-event effects. It does not change
any gameplay, financial, camera, fixed-toolbar or payment-panel contract. Audio
errors remain local to the sound controls; mute/unsupported audio cannot impede
verification, playback, input or copying. Preserve the supplied tempo and baked
transitions; adaptive level changes presence only. See the separate audio QA
record for measured gates and hardware/listening limitations.

## Territory-and-controls correction (14 November 2026)

This supersedes conflicting older control wording, without changing UX-01..13
financial/trust/playback boundaries. UX-04/05/12 zoom controls use the intended
bounded animation destination, with tolerance: at fit scale disable Zoom out and
Widest; at maximum disable Zoom in. Disabled activation must not interrupt follow.

UX-02/12 aiming hover and pointer-down use the same predicate. It includes the
visible projected shaft/head with practical stroke width, then Build-site priority,
then the bounded real/ghost vicinity. Foreground DOM controls own their input;
clipped guide portions do not acquire hits. A down-owned aim or pan never switches
mid-drag; pinch/cancel release follows existing policy. Shared heading quantization
continues to bind barrel, guide and canonical memo.

UX-02/03 clicked cannons retain hover-style ground/contour emphasis and the warm
full-body overlay. Cold loads restore account/navigation/camera preferences, not
active clicked selection. Explicit session selection survives tab return and clears
on close; selecting never Focuses automatically.

UX-07/08 Move is disabled while discovery is unresolved or proves no different legal
destination. Search is cached by verified world/rules/cannon, exhaustive when needed
and scheduled cooperatively. Its default is minimum wrapped Chebyshev distance,
then minimum cell index. Additional Build prefers legal cardinal sites around the
selected cannon, then nearest global eligible site and cell index. Opening selects
an explicit site immediately when available; it never promises first Join placement.
Revalidate the selected destination against new publications. An invalid quote
disables copying until a fresh valid proposal is available.

UX-12 Move adds a static gold arrow with dark underlay, using shortest wrapped
displacement and a bounded visible direction for distant targets. HTML panels may
occlude the arrow naturally. Its scene geometry is independent of controls. It is a relocation
proposal, not animation or a travel path. Build retains only its aiming guide.
Invalid/closed Move removes the arrow and provisional cannon.

UX-08/10 Move and explicit additional Build retain exactly: “If another player claims
your chosen tile before your action is processed, the action fails and your ICP
remains spent.” Under activated v9, contextual help may add: “A new enemy claim
within four cells can also invalidate the action.” Fees remain separate. See the
[rules-9 contract](B2Z_TERRITORY_CLEARANCE_9.md) for activation and historical safety.
The frontend must not present the new restriction as active under certified v7.

A legal proposed destination also has a small warm diamond marker on the existing
minimap, making a remote default discoverable without automatically selecting or
focusing a different real cannon. The marker is presentation only; existing exact
inverse minimap navigation remains unchanged. It is not an ownership boundary.

A Move proof may continue across newer authenticated heads only when every
Move-relevant fact is exactly equal (ownership, canonical player mapping,
anchors/accounts and selected activity, dimensions and active rule policy).
Motion/time-only publications do not restart an otherwise identical proof.
Financial quotes remain bound to the latest accepted head, not the cached proof's
original snapshot. Any relevant change invalidates the cache and keeps the action
unavailable until the new conclusion is established.
During a Rules20 tariff grace window, a complete quantity quote compares the
authenticated current and previous tariff. It uses the cheaper representable
full quote; an actual payment of that amount must receive the same tariff under
the interpreter's maximum-affordable-quantity rule. The receipt's immutable
Ledger block time remains authoritative if admission or execution is delayed.


## Unified sound, return entry and compact action continuation (14 November)

This section is the current UX-01/02/03/07/08/10/11/12 policy, superseding older
placement of quantity in the payment body and the shared Join/Build continuation.
The complete sound contract is [B2Z_AUDIO](B2Z_AUDIO.md): one enabled-by-default
sound intent, one mute icon, fixed safe full mix, unobtrusive browser activation,
automatic lifecycle recovery and event-time account-aware contact sound.

Join records a distinct generation-fenced return intent. Canonical exact sending
account/subaccount is resolved against the latest complete authenticated world,
including dormant cannons. Unknown/unavailable world means nonfinancial checking,
never inferred absence. Existing owner closes entry and smoothly fits compact
wrapped ownership (including disconnected regions); no NEW quote, purchase,
action or persistent cannon selection. Manual camera input, close or account
change cancels pending navigation. First-cannon absence enters automatic Join;
explicit Build remains an additional purchase. Ordinary cannon click never focuses.

The approved shared payment grid uses title/amount on row1, From + abbreviated
account/person control left and To + recipient/Copy right on row2. Shared dividers
and amount/To/memo Copy buttons align. Nonmodal full identity disclosures support
exact native selection; summaries never supply clipboard values. Amount excludes
the ICP suffix; financial text remains >=14px and prices/memos are never truncated.
Memo remains complete, payer changeable, calm blue retained-payment information
unchanged. Network fees remain real and separately explained in Help, with no
routine panel fee row. Copy feedback uses a stable accessible announcement.
Status-only changes disable unsafe copying without changing panel geometry.
Prompts: Aim & Pay (Fire/Revive), Move & Pay, Build, Aim & Pay (additional Build),
Join & Pay (automatic first placement, no promised site).

Fire/Revive count is one model-backed arena − N + editor, never a hidden input.
It requests up to1..64 under existing partial-fill semantics. It prefers cached
local positions behind the projected aimer, avoiding arrow/body/HUD/payment/map.
A measured reserved dock is mandatory when those positions fail, as specified below.
Hysteresis and pointer capture/focus keep its target stable through repeated edits.
Its full bounds, including disabled buttons, own input ahead of board gestures;
no aim, pan, target, follow or double-click zoom is triggered. Keyboard arrow
editing works on the widget. When the source is offscreen, the existing Locate
route remains explicit. No continuous camera accommodation is introduced.

Quantity and heading edits update the complete active proposal. Prior copied
instructions remain in Account history.
Changed payer/rules/world invalidates incompatible instructions; an old price
cannot be copied merely to preserve geometry. Default legal Move/Build targets,
active Rules7/Rules9 policy binding and exact risk warning remain unchanged. No
new four-cell guarantee is advertised while certified Rules7 remains active.

### Quantity availability closeout — supersedes opposite-arrow-only placement

For Fire/Revive, a visible source cannon always retains one usable, model-backed
quantity editor, independent of payment readiness. Opposite-arrow placement is a
preference. Exhausting its bounded local candidates selects a measured reserved
dock, never hides the editor. The same DOM instance, focus, quantity and bindings
survive every placement mode; no payment-form input or duplicate editor returns.

Fire reserves a measured control-rail rectangle immediately above the camera
controls before sizing the natural payment scrollport. Optional cycles telemetry
yields that rectangle; essential camera, sound and minimap controls remain usable.
Geometrically constrained views use that dock consistently; a wider view may float
near the aimer, retaining the reservation so fallback cannot resize the pane during aiming. Once docked it stays docked until a genuine action/viewport
change. The exact320×640/cell0/347.15° live regression must pass unchanged in camera
and a fully usable payment pane. Status-only changes retain zero panel drift and exact
payment values. Normal views preserve the existing240px-or-natural-content scrollport regression;
keyboard-contracted views preserve the existing96px usable minimum.

On Rules20, the compact Cycles control shows the full balance and available
rate on one line at 320px, clear of compass and camera hit targets. Its
detail retains the sample interval, age and net-balance explanation. In a
normal 320 × 640 Fire view, reserve the 240px-or-natural-content scrollport
before framing the source and aim on action entry. A status update leaves
both camera framing and panel geometry stable. The permanent regression in
`tools/verify_quantity_browser.py --mobile-correction` covers this composition
under UX-03/11/12 and UXR-04/05/13/17.

Keyboard-contracted views use a reserved safe-area strip computed from measured
fixed-control exclusions. The toolbar/payment pane cannot occupy that strip. For
exceptionally short visual viewports (<280 CSS pixels), quantity and Close share
one toolbar row; secondary chrome and other action icons yield until Close/Escape
restores them. On still smaller views scrolling uses the actual remaining space.
No touch target is shrunk. Camera changes occur only under established explicit
navigation/entry/real-resize accommodation, never because the heading changes.

Use cached editor/chrome measurements, safe-area insets and actual visual viewport
size/offsets. The complete editor footprint (including rounded corners and disabled
buttons) belongs to the editor, excluding aim/pan/placement/double-click gestures.
Pointer/focus/aim/pinch capture locks its physical target. A resize or cancellation
fences a pending release before relocation; no late click may edit quantity. A fresh
press/key remains usable. Decorative guide clearance may shorten on the same ray
at the actual control rectangle; heading and memo mathematics remain unchanged.
Audio masks use the actual editor rectangle, not a transparent reserved strip.

Close, Move/Build, inspection, follow, authoritative source removal and offscreen
Locate retain their established hide rules. Layout exhaustion is never a hide rule.
The retained canonical pose, native interaction/status/viewport matrix and complete
planner sweep run in `tools/verify_quantity_browser.py`, `tools/quantity_browser.py`
and `tests/js/quantity-dock.test.mjs`, including the normal public entry route.

### Combined clearance/War Cry compatibility

The existing approved shared read-only panel and measured editor dock remain the
visual contract. A distinct Rules11 compatibility candidate recognises both
capabilities only under the exact authenticated combined configuration; Rules7
continues bare commands, ordinary legality and no War Cry editor. At a rules
transition the copied packet's rules/capability identity becomes stale and copying
remains blocked until a coherent replacement is deliberately chosen. See
[B2Z_COMBINED_CLEARANCE_WAR_CRY_11.md](B2Z_COMBINED_CLEARANCE_WAR_CRY_11.md).

## Isolated graphite/Deflector development

The [visual system](B2Z_VISUAL_SYSTEM.md) changes materials and physical model
geometry while preserving the approved shared payment grid, exact wallet values,
whole-body selection, explicit Focus, stable toolbar and reserved launch editors.
Player accents resolve the real owner in the arena and the declared payer in the
pane; inspection cannot confer authority. Physical structures remain tile-sized
at every heading/zoom. Far markers are presentation, not enlarged occupancy.

The original graphite-only checkpoint did not implement an authoritative
Deflector. The [boundary successor](B2Z_DEFLECTORS.md) below now has deterministic
execution, real disposable Ledger purchases and authenticated replay/observer
evidence; final exact-source qualification is recorded separately. Rules7/11
still must not offer its unsupported memo or fabricate a redirect. Original
references remain immutable; actual candidate captures are labelled separately.

## Four-direction Deflector candidate (UX-02/03/05/07/08/10/11/12/13)

The [current Deflector contract](B2Z_DEFLECTORS.md) supersedes the old midpoint
proposal. The supporting certified successor adds one distinct wedge toolbar action,
legal default owned site, four snapped directions and `Deflect & Pay` in the approved
shared panel. Unsupported identities cannot prepare DEFLECT. The measured shared
floating/docked editor uses the same instances and authoritative local action model;
its full footprint excludes all board gestures. No quantity or War Cry for construction.
Heading changes cannot displace a focused/pressed editor. Preserve the cell0,
320×640/347.15° Fire quantity regression and zero status-panel drift.

Only verified events create actual structures or redirect displayed balls at their
exact boundary contact. Keep fixed tile-aligned bases, owner-coloured graphite
accents, existing instanced silhouettes and audio. Native fixture control evidence
is `tools/verify_boundary_deflector_browser.py`; it is not certified payment evidence.
Disposable official Ledger/Index and independent observer qualification is separate.

Deflectors protect their occupied tile from direct capture by any ball. Their
front/rear direction applies equally to friendly and enemy balls. Only cannons
anchor territory; friendly balls sustain cannon-bearing islands. A committed
loss of support destroys affected Deflectors with authenticated removal facts,
while a cancelled ownership transfer cannot apply discarded removals. Deflectors
have no dormant grace, revival, ball pool or free territory. Preserve these facts
in previews/help and distinguish direct protection from subsequent territorial
loss. Public trajectory inspection carries the exact shared denominator; a
numerator alone is not a schema7 position.


### Graphite delivery and presentation

Mainnet startup overlaps signed source, bound configuration and the bounded
authenticated opening interval. Startup chooses a snapshot or a retained
interval before the first useful view, and cancels the optional retained
queries when their deadline expires. After startup, steady polls fetch only the
signed observation and verify the certificate every time. A changed head still
needs the exact bound state, events and scores before acceptance. Operational
freshness and the verified payment gate are independent of visual playback.

Status-only changes update payment readiness without recomputing the quote or
placement. Arena aim motion composes the latest pointer sample at most once per
frame, or on release if it has not painted. Quantity locks and layout measurement
remain independent. The neutral graphite planes use local unlit owner-colour
strips and a restrained selected contour. Display-referred terrain texture
bytes keep their own palette. The render backing starts at the former one-million-pixel ceiling and uses
sustained foreground cadence to choose a lower fill budget on slow renderers
or raise it on capable renderers. The ceiling is 1.5 DPR and 2,073,600 pixels,
with MSAA off. The panel uses opaque shared graphite shading
and no backdrop filtering, while retaining forced-colour and reduced-motion
treatments and the existing payment axes.

#### Machined graphite instrument surfaces

The contextual rail, card frame and content well have distinct material depths.
The active action has a visible underline. A ready payment instrument adds a
small resolved-payer accent to the frame and exact price. Unavailable prices and
frame details use neutral ink. Information remains cyan, replacement decisions
and preparation warnings use warm ink, and rendering errors have a distinct
error treatment. Account, Help, status, roster, disclosure and arena controls
share the same raised and recessed material system. No new controls or panels
are part of this treatment.

The corner and seam are decorative, pointer-transparent, static, and never
contribute to geometry. Financial value rows, exact copying, editor reservations
and operational freshness keep their existing contracts. Forced colours uses
system outlines and removes decorative highlights. Reduced transparency uses
solid surfaces with shallower shadows.

#### Independent connectivity, playback and payment authority

The HUD distinguishes delayed verified playback, sustained delivery failure,
a stale accepted witness, unavailable operational confirmation, and a hard
verification failure. The centre indicator preserves the last verified arena
and controls during catch-up. An integrity error keeps its explicit Retry
verification action.

Only a verified witness for the complete accepted reference world can refresh
its 30-second authority. An older witness for that same root never replaces a
newer one. A signed newer head whose artifacts are incomplete fences quoting
until the observer authenticates and admits the new reference world.
Operational readiness retains its separate 15-second limit and lifecycle
generation fence. A single transport error does not withdraw evidence that
still satisfies both limits. Sustained delivery failure, known stale evidence,
unhealthy processing, protection, pause and integrity failure block handoff.

The three Copy controls and manual payment handoff carry the disabled state.
During a confirmed pause or refuelling, the price area repeats the pause
label, including **Game paused · low energy** for Reserve Protection.
Verification delays retain **Waiting for verification**. Connection
diagnostics stay in Game status.
From and To inspection, payer reassociation, local proposal editors, camera
and Close remain usable with the retained world. API, native and manual Copy
each recheck current authority at invocation and copy the current canonical bytes.

Steady unchanged-head reads follow the observed producer cadence, between
500 ms and 4 s. Trickle normally checks every 4 s and refreshes promptly on
observed producer progress or a visibility return. Reads accelerate toward
the existing freshness deadline. Retained history binding, DTR chain checks,
cryptographic expiry and bounded retry remain required.

The contextual rail and panel now share a thin neutral join, one clean outline
and a recessed lower inlay. Ready price and active action carry payer accents.
Status colours are neutral, cyan, amber or red by meaning, and the fixed HUD
area keeps routine status changes out of panel layout.


## Rules13 context structures (UX-02/03/07/08/10/11/12)

Only the exact authenticated Rules13 configuration enables these context menus.
An owned cannon opens Fire/Aim (or Revive) with Focus and Close still available.
Selection leaves the camera where it is. An owned empty tile opens Focus,
Build Cannon, Build Deflector and Close, and preserves the selected canonical
cell when opening a construction editor. An owned Diverter opens Reorient by default, with Focus, Move and Close
available. The current direction is disabled. Fresh Reorient requires a deliberate new facing. For current Move proposals, follow the account/source/action draft and nearest-legal destination policy under First visit and explicit navigation. An authenticated
heading change that makes a proposal a no-op clears it and requires a new
choice. Enemy inspection offers no owned commands.
Rules12 retains the existing construction route from the cannon toolbar.

An open destination picker takes precedence over passive tile selection.
Explicit Focus frames each context. Construction and relocation check active
ownership, occupancy, another friendly structure at distance 1–3, and enemy
clearance. Selected but ineligible sites disclose the reason. Deflector
directions use screen N/E/S/W while preserving physical diagonal headings.
Local proposals and authenticated structures remain visually distinct.
Existing payment readiness and exact clipboard contracts still apply.

## Rules13 experience continuation

Click the compass position where North should move. The action is relative to
the current orientation and a rapid subsequent click composes with the
intended cardinal endpoint. Rotation changes the projection, screen picking
and minimap together over 320 ms. Reduced motion
applies the endpoint immediately. Rotation keeps the focal point, zoom,
selection, payment draft and exact copied packet. Canonical direction labels
and memo bytes retain their North-up meaning in every view.

A selected Ball can display a pointer-transparent dashed world-space guide
along its verified displayed heading. Each selected Ball uses its canonical owner and
the territory in that same displayed world. The guide, including its stroke
and wings, stops inside the first neutral or foreign boundary, including
conservative corner crossings and toroidal seams. No guide extends from a
foreign starting tile. HUD and viewport clipping still apply. The guide describes the uninterrupted heading and includes no
predicted collision. Panning disengages follow while leaving the selected
heading available. Escape clears the selection and guide.

Owner-coloured grid lines use the same terrain atlas and antialiasing path as
the tile faces. Only the line shade changes with ownership. Neutral tiles keep
a neutral grid, and the renderer attenuates lines at overview zoom.

Wallet panels keep three aligned Copy controls and the reassociation control.
Their visible principal abbreviations are plain text. The full account remains
available in Account and the full recipient is accessible and copied exactly.
Fire and additional cannon construction show the requested ball count. The
title and construction terminology are player-facing. Stored protocol names
remain stable. The optional Shout editor retains Rules13's Fire and New
capabilities. Safety and retention information appears before wallet handoff.

An existing cannon's automatic Fire draft converts its binary heading to the
nearest circular centidegree before using the existing Ledger memo parser.
The rendered aim uses the heading decoded from those same canonical memo bytes.

The contracted editing layout may temporarily pan the view. Expansion restores
the previous camera pose for the same action if the player has left that
temporary pose untouched. The narrow payment layout gives the cannon's near
aiming area priority over the optional extra scroll height. Settlement keeps
at least the established payment scroll minimum and leaves the panel stationary
while a pointer gesture owns the arena.

After a compass turn, the narrow Rules13 card clears the newly projected aiming
area while the camera keeps its focal point. The player can begin an aim drag
and add a second touch to pinch. The gesture keeps the last deliberate aim and
does not change an already copied payment packet.

## Rules15 orbit and persistent cycle telemetry

Camera turns orbit around world up at the existing fixed incline. Rendering,
ground projection, inverse picking and the overview use the same azimuth.
Physical structures and canonical directions retain their world orientations.

The cycle button stays available during actions and viewport contraction. On
narrow screens the normal editor rail uses the actual overview and compass
control rectangles. A keyboard-contracted editor strip reserves its measured
space before the payment scrollport and cannon framing are calculated. The
previous pose is restored on expansion when the player has left the temporary
pose untouched.

### Rules15 interaction polish

UX-02/07/08 and UXR-01 distinguish an authoritative structure or owned tile
from its provisional action destination. Selecting an empty owned tile
opens Cannon Build by default under Rules15. An ineligible tile stays
selected with a reason and Copy unavailable. Build Diverter remains a
separate action on the same toolbar. Selecting a different empty owned tile
during a build changes the canonical site and restores the draft for that site.

UX-03 and UXR-03/21 anchor a Move panel to the chosen destination, including
Diverter Move. The source ID and explicit Focus continue to refer to the
authoritative structure. Moving the camera or hovering over a different tile
does not change the proposal. When the chosen destination leaves the view,
the same panel docks within reach, with a single scrollport. Re-entering the
view restores its proximity to the destination without moving the camera.

UX-11/12 preserve the world-space camera orbit. A direction's compass face
keeps its world label and colour and travels with the interpolated angle.
Its face may be smaller than its 44px hit target. Tile contours use the
picked torus copy and a screen-space stroke with dark underlay. At low zoom,
small centred markers identify cells whose projected polygons would be too
small to read. Invalid destinations carry a crossed treatment.

UX-10/12 ease the rotating upper into or out of a restored aiming context
without moving the fixed base. The rendered intermediate angle never
determines the draft heading, guide or quoted memo. Direct aim edits and
reduced-motion mode respond immediately. `verify_isometric_orbit.py
--interaction-polish` exercises these contracts with Chromium and Three.js.


## Rules16 owned-tile actions

The owned-tile toolbar adds Build Reservoir between Build Diverter and Close.
All five controls retain 44px targets. Build Cannon stays the initial default.
When a player chooses Build Reservoir, further tile selection during that
action keeps Reservoir mode. Reservoir eligibility uses the authenticated
Rules16 configuration and can differ from Cannon or Diverter eligibility.

## Rules17 tactical placement and Ball reference selection

UX-02 and UXR-01 use the authenticated action quote predicates. Owned tile
selection retains the player's explicit legal build choice. Without one,
Cannon is preferred, then Reservoir, then Diverter. A tile with no legal
construction action cannot open a construction plan. Hover during construction
only highlights sites for the active action. An illegal Move input preserves
the previous destination and packet. An authenticated change can invalidate
that packet, which disables Copy and removes the provisional structure.

UX-11 and UX-12 distinguish camera follow from a local selection of up to
three Ball IDs. A single Ball click replaces the selection and starts follow.
Ctrl or Meta toggles a Ball without camera travel. Adding a fourth replaces
the set with that Ball. Structure selection, Move planning and camera
navigation preserve the references. Escape and ordinary empty-terrain
selection clear them. A Ball removed from the verified displayed world
loses its guide. The pointer-transparent trajectory layer clips a valid
world-space guide to the visible arena from the original displayed Ball
position, including when its origin is offscreen. Traversal stops at the
first boundary using the existing stroke and corner clearance. If the
projected friendly run cannot fit a readable arrow, a 30 CSS-pixel
direction symbol sits beside the visible Ball. A small gap leaves the
Ball core visible. The symbol can move to the other side of the Ball
near an edge or HUD control while keeping its actual heading. This
local symbol may cross a territory edge. Offscreen selection is retained while the
Ball and its clipped guide are out of view. Stationary Balls have no
heading decoration. The existing accessible announcement follows selection.

UX-08 keeps the amount, recipient and memo from one verified proposal.
During a temporary verification interruption, the wallet Copy buttons for a
still-prepared action stay in the native tab order and expose their unavailable
state and reason. Pointer, keyboard and native Copy remain gated. Recovery
does not move focus or start a handoff. Verification loss clears an open
manual clipboard fallback and its selection. The action draft remains
available for a new explicit Copy after recovery.
Rules20 construction names the active type: Build Cannon, Build Diverter or
Build Reservoir. It retains the quantity and initial Ball request where applicable. These labels have no role in memo encoding or pricing. Activating the
currently selected legal construction mode retains its action and exact
cell. The existing Close/Escape action dismisses it. A Reservoir-only tile
opens its eligible payment directly, with the other actions' restrictions
available on their own controls. The quote and visual excavation refer to
the same exact canonical cell. Readiness-only changes preserve proposal
and panel geometry. The `verify_isometric_orbit.py --visual-refinement`
journey covers UX-02/03/08/11/12 and the installed Rules20 control profile.

## Cannon and Diverter construction feedback

The [manufacturing contract](B2Z_MANUFACTURING.md) governs presentation during
an explicit construction handoff and between a verified receipt and displayed
birth. Continue to use the existing placement, payment, and recovery contracts.

## Verified lead and renderer availability

UX-06 measures display lag separately from latest-head authority. An
admitted lead up to the current buffer target plus one whole publication
is expected. Subtract it in logical ticks, then convert excess to wall
seconds at the effective pace. Any authenticated head ahead of admitted
coverage counts towards excess. The existing ten-second excess budget
applies alongside explicit catch-up and warm-return flags. Diagnostics
retain total lag, admitted lead, the envelope and excess.

| Condition | Status / prominent waiting |
| --- | --- |
| Verified motion within the envelope | Trickle when the effective mode is Trickle, Slow for other slow modes, Live for Normal |
| Material excess or explicit catch-up | Playback delayed, with the central spinner if motion cannot advance |
| Cold startup or exhausted active coverage | Catching up with on-chain activity... |
| Sustained transport interruption | Connection delayed · retrying |
| Stale witness or pending authority | Verification delayed |
| Hard verifier error | Integrity error and retry action |
| Unfresh operation | Copy unavailable |
| Pause, transition, protection or idle | The corresponding state without the waiting spinner |

Certificate and operational freshness, admission, pending authority,
render availability and all other existing payment fences continue to
determine preparation. The display label has no payment authority.

The HTML shell measures the real canvas box during initialization and
resize, independently of renderer and world availability. WebGL startup
failure leaves readable Status, Account and keyboard Help. Context loss
fences the open proposal immediately. Successful context restoration
recovers its local state under current verified payment readiness.

The selected Ball uses a 2.1 CSS-pixel dashed stroke and solid arrow wings.
Clearance includes the 1.05px radius plus 1px of filtering allowance, in
world units through the conservative inverse projection. Only the
Ball-attached direction symbol is independent of territory clearance.

### Field Guide, tasks and constrained reading

Menu occupies the top-level player slot. Field Guide and Account are explicit
routes. Status, Cycles, speaker and the camera controls retain direct entry.
The six Guide chapters cover the objective, the arena, play, controls, payments
and waiting. Guide figures use the machine geometry and excavation depth.
Menu and Guide use one native modal reader. A single article scrolls beneath
persistent navigation. Escape closes the reader, returns focus to its opener
and preserves selected Balls and the current valid draft. Current verification
still governs the handoff. Account changes invalidate incompatible intent.

The action starts with the shared payment grid. Its object or proposed tile
and a 44px information button share the label cell. About opens the selected
action in the Field Guide, even when preparation is unavailable. The payment
controls keep one authoritative quantity and Shout editor. Every supported Shout uses the same external floating editor, including first Join,
both Move actions and a visible action awaiting fresh verification. Reserve
space outside the payment panel for a dock when world placement is unavailable.
Keep the same input, caret, composition and per-action value across viewport
changes. Recheck natural visibility and hit testing before any scroll or refocus.
Offscreen Fire continues to yield to Locate. Reservoir has no Shout. About shows the ordinary retention
warning for Fire, Revive and first Join, and the exact tile-risk warning for
a selected-site packet, including cell zero. Previews and saved plans convey
no purchase or reservation.

At normal 320×640, reserve the natural payment body up to 240px before composing
the aim lane. Include the quantity rail and real compass targets. The toolbar
can share a horizontal band with the speaker when both hit areas fit. At
320×350 retain the established Fire reading capacity of 116px when content
overflows. The panel can shrink to the actual content height. Desktop contextual placement favours
available reading height, including a dock, and retains a suitable side across
small camera movements. Exercise both roster entries and the desktop-to-phone
route with the populated Rules20 browser fixture.

Explicit Focus uses one readable real-source pose. Where a narrow Fire task
reserves the lower aiming lane, the Focus target and Already focused check
both use that lane. On first Cannon selection the complete 44px handle and its
aiming orbit must clear the payment pane, even when the pane already fits at
natural height. Use the space beside or above the floating editor. Check the
settled roster, Account and board routes before any resize or manual Focus,
including North. Pan and pinch immediately take ownership.

Each wallet Copy control confirms the field locally and keeps keyboard focus.
About discloses the separate Ledger fee and a collapsed Current transfer with
the canonical sending account, recipient, exact amount, complete memo and
verified network. A changed packet or authority fence closes the disclosure.
Native selection in that disclosure copies the selected text when current and
creates no history entry. Dedicated Copy keeps its exact single-field bytes.
The optional signed Pay control remains the actual signed submission.
Unavailable tile actions retain their legality checks and expose their current
specific reason on keyboard focus or a tap.

The Field Guide uses a desktop chapter rail and compact chapter picker. Start
here illustrates a Cannon, a moving Ball and an active island. Account offers
Your territory on demand from the latest verified financial reference world.
Active tiles count only owned islands containing a friendly Ball. Cumulative
area-time uses the account's exact rational world credits, with 1,024 units
per full arena per logical tick. The primary score rounds using integer
arithmetic to at most two decimals and marks approximation. Exact area-time
reveals the original numerator and denominator. Saved instructions and recent
outcomes remain available under their respective Account disclosures.

### Action workspace placement

UX-03/UXR-03/21 use the measured natural height at the workspace's current
width. Keep a valid full-height position. If a subject or control approaches,
try translating in the same lane, then another nearby lane, then a dock.
A full-height placement takes priority over a constrained one. Where the
viewport or required interaction clearances rule out a full-height panel,
keep a single scrollport and restore natural height when space returns.
In a short landscape wallet, try narrower clear side lanes when the ordinary
lanes cannot expose a payment row. After wheel scrolling, forward and reverse
Tab must reveal the focused 44px control and its identifying fields together.
The straight edges of the visible control must receive the pointer.
This placement alone does not move the camera. Explicit Focus, Locate and
the established mobile aiming composition still own camera changes.

A pointer press on workspace controls keeps their geometry until release.
A viewport change can cancel that press. The external Shout input keeps its
node, focus and draft while its placement adapts to the visible viewport.

### First visit and explicit navigation

A dismissible Welcome introduces free exploration and real-ICP Join. Menu can reopen it. Device dismissal survives forgetting a sending account. Account declaration owns a native form layer with one scroll area. Explicit roster, shortcut and Account navigation frame the chosen owned Cannon. Board selection preserves the camera. Move restores a valid account/source/action draft on entry or proposes the canonical nearest legal destination (wrapped Chebyshev distance, then cell ID). Pan, rotation and verified updates keep the site. Invalidated proposals retain the destination and close the handoff; an illegal tap preserves the draft. Focus frames the source and Locate destination frames an offscreen proposal. Reorient restores an explicit valid draft for the same Diverter, or proposes one clockwise canonical quarter-turn. Direct pointing, direction buttons and keyboard adjustments all save the chosen canonical facing across structure and action switches (UX-02/07/08 and UXR-01). Current and Proposed stay distinct across camera turns. An open proposal that becomes the current facing retains its direction and explains why preparation is unavailable. Static About remains reachable. Preparing either action never pays or reserves a tile.

An unchosen action keeps its subject, About and choice cue. Quantity and
structure counts belong to the current valid packet and clear on invalidation.
Forget account immediately restores blank entry fields, the normal Remember
default and input focus. Saved instructions and outcomes keep their normal
account-specific history. Welcome gives Explore primary emphasis. In Play,
the numbered spacing diagram measures cell centres from one emitter.

### Gameplay controls and hierarchy

Ordinary landscape retains the full aim target and camera navigation. Floating launch editors clear the rendered aim target, including when the measured rail needs an alternate dock. A narrow contracted viewport
or short active text editor keeps the single payment scrollport and floating draft. Keep the
aim orbit clear and prefer panes that clear nearby machines when natural height allows.
The left rail and Account list share model-derived symbols and owned structure entries.
Cannons retain their accessible ID and Connected Balls or Dormant state. Diverters show
their real ID and canonical facing. Reservoir entries use orthogonally connected physical
tiles, including across the seams, and show how many tiles the player owns. They open
inspection and frame the component without offering a paid action or assigning an ID.
Native launcher activation opens the roster and Escape returns focus. During Fire, the
aiming cue explains board input and the launchers remain an explicit structure switch.
Changing sources preserves each source's draft. On desktop a pointer-transparent leader
connects the pane to its selected source even when another structure is closer.
Wallet instructions and the optional signed Pay keep separate identities. The top-right HUD puts a compact cycles readout immediately before game pace. Status
details distinguish management total, approximate certified net-balance burn, freshness,
and authoritative driver operation. The reading pane clears the actual compass and
minimap hit targets. The HUD and structure rosters participate in measured placement.
The complete roster row and Close target fit after repeated layout passes. Game
status and Inspect ownership leave the rail accessible throughout reading and
disclosure changes. On short screens the ownership text scrolls above the
compass. A tap on an exposed tile replaces the previous inspected object
with that tile and its displayed owner without preparing a payment.
An off-screen source has its own reachable recovery control. Recovery retains
the source and its draft. Short landscape leaves a measured gap between the
rail and the camera controls as text size changes. Keyboard focus, hover and
touch hold reveal the current structure or Sound label. Releasing a hold
performs no activation.

In ordinary compact landscape, a prepared action must leave enough scrolling
space for a complete financial control and its identifying field. Check Fire
and Move after cold entry with the South orientation retained. Tab to each
wallet control and check its visible area. The projected heading must remain
legible locally at the aim handle even where a longer guide passes under the
workspace. Keyboard activation of the multi-Cannon launcher focuses its first
choice. The roster exposes its expanded state and remains nonmodal.

### Rules21 candidate — competitive progress and arena history

Under verified Rules21, the objective is to hold the most Reservoir tiles.
The account menu shows the declared player's current tile total and rank.
The standings include every registered funding account, including those with
zero holdings. Show the same player number and account colour as Arena
activity alongside the abbreviated account. Keep the full account in the
accessible name and identify the declared player with “You”.
Equal totals share competition rank (1, 1, 3). Account order
only stabilizes the display. Different islands and connected basins count
by tile. Neutral excavations count for nobody until claimed. Area-time and
territory remain available in Account. No rank creates a payout.

A successful enemy capture destroys each captured excavation, including tiles
in transferred fragments. The new owner gets ordinary terrain. Neutralisation,
same-owner relabels, cancelled attempts and rebounds leave the excavation in
place. Building costs exactly 10,000 e8s received, with the Ledger fee separate.
Earlier rules retain their own tariff and receipts. Close predecessor payment
preparations at the authenticated transition. Never automatically resubmit.

Arena activity opens from Menu. One read of up to 32 records uses the Index
and receiving account from the verified source. Refresh repeats that read.
An open, visible list follows advances of the verified source cursor, with
one read at a time. Quiet checkpoints require no query. On wide screens,
Keep on board moves that same collapsible list beside the arena. Reserve
the entire compass hit area plus the overview gap even when the list fills
its scrollport. Any enabled upper button must remain usable after rotation.
Return to
Menu on smaller screens. Show player numbers and account colours alongside
the sending account. Find a Cannon or Diverter only when the exact applied
receipt identifies it and its owner and location agree in the latest
verified world and the displayed frame. Navigation moves the camera without
selecting an action. Show Ledger position
and block time in UTC. The history is a bounded view, with possible gaps.
A valid incoming gameplay memo describes a request. Match its exact transfer
fields and position to a verified receipt before reporting the outcome.
Requests beyond the last processed position remain pending at the verified
head. Missing historical outcomes stay unknown. Show a Shout as plain text
only when the matching launch or action annotation agrees. No location jumps
are inferred from memos. Account approvals, treasury movements, autonomous
captures and other players' private wallet activity have no entries here.

Authority loss hides current standings and feed outcomes until fresh
verification. Query failures in the history drawer do not affect gameplay
verification or authorize a payment. Keep Close, keyboard return, and all
Menu routes reachable on narrow and short displays.
