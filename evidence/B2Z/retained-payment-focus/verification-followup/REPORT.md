# Retained Fire focus during verification delay

The wallet Copy buttons stay in the native tab order when the status is
“Verification delayed” and the action still has a prepared quote. They expose
their unavailable state and reference the visible waiting message. A closed or
invalid preparation and other unavailable states keep native disabling. The
side-lane placement, short-landscape breakpoint and focus scrolling from the
[placement review](../REPORT.md) are unchanged.

Copy amount, recipient and memo use the same click handler for pointer, Enter
and Space activation. It checks readiness and current financial authority
before requesting the clipboard. Native Copy of selected payment values uses
the same fence. About closes its exact transfer disclosure while unavailable.
The manual fallback and Save button keep native disabling and their existing
copy and instruction-key checks. Verification loss clears the fallback's
selected value. Chromium can otherwise retain a native textarea selection
after losing focus. The player can explicitly request a new copy after
recovery. A delayed clipboard denial opens the fallback without moving
focus from a player who has already tabbed away.
Signed Pay retains its independent verified packet, permission, journal and
transaction-binding checks. Recovery changes availability without focusing a
control or issuing a clipboard or signed payment request.

## Controlled Chromium

The populated fixture interrupted verification while Copy recipient was focused
and during the native keydown for the forward and reverse Tab paths. It repeated
the interruption, checked recovery in place and after deliberate navigation,
and verified that the manual fallback and its selected value disappeared.
Closing during an interruption kept focus where the Close action placed it.
The prior PR implementation sent focus to BODY. The corrected control retained
focus with `aria-disabled="true"`. Pointer, Enter and Space produced no
clipboard call while unavailable. Trusted native Copy was canceled and
exposed no payment values. The existing native guard can replace the clipboard
with empty text. The signed browser fixture exercises Enter at the readiness
transition with zero simulated Ledger sends and no saved intent.

| Prior PR candidate | Corrected candidate |
| --- | --- |
| ![Copy recipient lost focus](before-delay.jpg) | ![Copy recipient retains its focus ring](after-delay.jpg) |

Both captures use the same settled South-top retained draft and comparable
viewport crop. Payment fields and account identifiers are masked. [Matched
readiness trace](controlled-focus.json)

## Full observer with read-only European observations

The exact candidate frontend ran on loopback in a fresh Chromium profile with
only loopback asset reads and gateway GET, query and certificate-read traffic.
The same run completed the retained portrait → 812 × 375 → 844 × 390 East
route, all three wheel histories and all four rotations. All 30 native focus
steps, 450 control hit samples and 100 aim hit samples passed. The scrollport
was 112 px throughout the focus trace. The draft retained Cannon #1 and
`FIRE 1 40.45 3|EDGE REVIEW`. The final run stayed ready during the measured
focus steps. On the preceding focus-only candidate, an actual verification
delay began and ended while Copy memo held focus, and the control kept
focus through both transitions. An attempted final-application run ended
with a Chromium target crash before the focus trace. The completed isolated
run retained all four orientations. [Trace](full-observer.json)

The six disposable viewport journeys passed. Cold 667 × 375 South still
measured 147 px for Fire and 151 px for Move. The 320 × 640 portrait scrollport
exposed all 213 px in each action. The cold 844 × 390 North handle received the
first touch and passed drag and pinch. The keyboard roster and the 75.07 px
desktop edge Build proximity stayed intact. [Measured journeys](preserved-journeys.json)

## Approval boundary

The frozen stock application identity is
`30808e938a01a811a91cbda9fa40c25ca1ff39c4d7477d9caeb0338a7c137c5b`.
The immutable installed release reproduced
`a59fa6a6b652201136eff5a7329f8ded1453eb8b827cf99d26a1af444518635d`
as the compatible rollback. A separate production inventory read authenticated
that application as the active European frontend. The candidate changes four
stock representations against it, the JavaScript and stylesheet in identity
and gzip encodings. This follow-up changes only the two JavaScript
representations relative to the independently reviewed PR candidate.
[Changed representations](application-changes.json) · [Rollback inventory](rollback-inventory.json)

The installed S14 pause gate observes one snapshot with a fresh operational
pause, the “Game paused” status and a natively disabled wallet. An earlier
qualification stopped at the verification-delay interval because the locator
treated `aria-disabled` as native disabling. The corrected test still requires
the installed pause and payment cutoff before the controller can advance.
The existing Move journey now waits for the board tap to bind its chosen
destination before comparing the exact packet around the About dialog.
Copy can already be enabled for the initial destination during that tap.

Connected Edge has the independent review of the installed baseline. The
current candidate has no connected Edge observation. The desktop Cannon #1
pane's visual association with neighbouring Cannon #2 remains a separate
review item. R08, historical integrated audio P09 and headless-shell delayed
paste remain FAIL. Physical-device, owner authentication, paid lifecycle,
listening, colour usability, device pacing and newcomer acceptance remain
open. Production inventory remains BLOCKED as a broader acceptance gate.
