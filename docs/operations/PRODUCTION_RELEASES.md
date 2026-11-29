# European executable retention

The current European game serves the visual developer frontend over the
combined Rules20 capped-Trickle backend. The mobile corrective developer
build is the exact compatible same-ID frontend recovery executable.
[Production acceptance](../../evidence/B2Z/development-programme/RULES20_VISUAL_FRONTEND_PRODUCTION_2026-11-29.md) · [Live production gallery](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules20-visual-2026-11-29)

| Role | Qualified source | Exact raw Wasm SHA-256 |
| --- | --- | --- |
| Installed backend | `42190e82880bde75cb6517f7fa229fccf077aa8c` | `e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d` |
| Installed visual developer frontend | `83d5beffa730924145493f78c37a58ccdd11ad21` | `17245a8549b394485a78a160efdead0433be2baa2bb66cb6e74e9f461e2dae26` |
| Compatible mobile corrective recovery frontend | `54f5e1416982a373fbaea10d9732a9e7e3c69c4d` | `50d22892bc163b09b3d996ced62c7d0473fc27447762337c246a629414f3aa44` |

[Exact visual and recovery frontend executables and inventories](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-visual-2026-11-29) ·
[Combined backend and its recovery bundle](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-prelaunch-combined-2026-11-28)

The original combined developer frontend is retained with its historical
[mobile corrective installation record](../../evidence/B2Z/development-programme/RULES20_MOBILE_FRONTEND_PRODUCTION_2026-11-29.md).
[Visual qualification and budget](../../evidence/B2Z/development-programme/RULES20_VISUAL_REFINEMENT_2026-11-29.md)

## Qualified premium frontend candidate

| Role | Qualified source | Exact raw Wasm SHA-256 |
| --- | --- | --- |
| Premium developer frontend | `16036c3557e2f93c358e5ce02f25b3d77a41e04f` | `1b4ebe59347783f781267c974f6495b5cb3fefc019b8d668dd46791e9c843e04` |
| Immediate same-ID visual recovery | `83d5beffa730924145493f78c37a58ccdd11ad21` | `17245a8549b394485a78a160efdead0433be2baa2bb66cb6e74e9f461e2dae26` |

Candidate rehearsal measured **185.597B** for installation and **181.232B** for
recovery. The operating allowance is **450B** plus freezing.
[Immutable candidate and inventories](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-rules20-premium-2026-11-29) · [Visual review](https://github.com/aodl/balls-2-the-wallz/releases/tag/review/europe-rules20-premium-2026-11-29)

## Historical Rules19

The capped Trickle installation of 25 November 2026 and its compatible
same-epoch recovery pair are retained as public-safe executable bundles.
Both annotated tags identify the exact hosted build source. The binaries
were independently rehashed and both published ZIPs downloaded and matched
against the local bundle digests.

| Role | Qualified source | Retained raw SHA-256 |
| --- | --- | --- |
| Installed backend | `741dbf898ade58ed2fa3a064d8bbe1acb577ed4a` | `b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90` |
| Installed manufacturing frontend | `0855896239ba222892a372e6eeba22530fa59afc` | `1a22f9aca323738492db1df02acf021753b665dd468c9d3b916d23289057dff5` |
| Exact same-ID recovery for the manufacturing frontend | `741dbf898ade58ed2fa3a064d8bbe1acb577ed4a` | `2a6da764e4e7f63bf367bc6e55265df00a4714121019e895e67d0598521475ff` |
| Compatible recovery backend | `3f93d8b4c57f3c0ba752f3a8f6975e76069b9dc7` | `b258ec234b9abd7db9e7b170c14e432b4d1ef2d9b2545632bddb58668a6095de` |
| Compatible recovery frontend | same Rules19 public source | `48de515cac98524e02a60f48112d8a65ca05bc2cb497528227f22b9e0df855e1` |

- Historical manufacturing frontend once served at the permanent European origin. [Frozen executable and inventory](https://github.com/aodl/balls-2-the-wallz/releases/tag/candidate/europe-prelaunch-frontend-manufacturing-2026-11-26)
- Installed `prelaunch-trickle.wasm` and the previous embedded recovery frontend, including inventory and Candid/export evidence. [Capped Trickle bundle](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules19-prelaunch-trickle)
- Rules19 normal backend and embedded public frontend. This pair understands the committed compact epoch and omits the temporary controls. [Compatible recovery bundle](https://github.com/aodl/balls-2-the-wallz/releases/tag/production/europe-rules19)

```sh
gh release download production/europe-rules19-prelaunch-trickle -R aodl/balls-2-the-wallz
gh release download production/europe-rules19 -R aodl/balls-2-the-wallz
unzip europe-rules19-prelaunch-trickle.zip -d capped-trickle
(cd capped-trickle && sha256sum -c SHA256SUMS)
unzip europe-rules19.zip -d rules19-recovery
(cd rules19-recovery && sha256sum -c SHA256SUMS)
```

Compare raw Wasm hashes to the table and verify archive provenance with the
[machine-readable release inventory](../../evidence/B2Z/repository-consolidation/executables.json).
Keep the recorded Rules19/Schema11 and Adapter12 compatibility boundary.
An older Rules18 executable belongs to its historical epoch. A Wasm bundle
restores software. Preservation of stable state follows the
[same-canister procedure](B2Z_PRELAUNCH_TRICKLE.md) and separate authorization.

The complete developer Actions archives 15033641591 and 15031828103 were
also retained under the operator's local `b2z-release-evidence/repository-consolidation/`
directory. The permanent public bundles contain the required production
executables and selected provenance. Qualification and installation records
are under [capped Trickle acceptance](../../evidence/B2Z/prelaunch-trickle/PRODUCTION.md)
and [historical Rules19 trial](../../evidence/B2Z/rules19-compact-reservoirs/PRODUCTION_TRIAL.md).


The historical direct-root developer fallback and public-launch candidate
retain their separate tags. The current combined release preserves their
provenance and the original Rules19 pre-boundary executables.
