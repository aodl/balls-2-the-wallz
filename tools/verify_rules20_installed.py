#!/usr/bin/env python3
"""Run the exact installed Rules19 through Rules21 cases on disposable PocketIC."""
import argparse
import json
from pathlib import Path
import subprocess

from profile_rules18_cost import checked_artifacts, harness
from verify_s09_local import execute, sha256, start_pocketic, stop_pocketic

INSTALLED = "b19e4ba3a11339b71dc20134bcfac525f63530461f11a593d7d880eb86b5bc90"
COMPACT = "b258ec234b9abd7db9e7b170c14e432b4d1ef2d9b2545632bddb58668a6095de"
RULES20 = "e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d"
SUCCESSOR = "rules21_reservoir_epoch"
# Disposable state preparation only. Never install these as release modules.
SUCCESSOR_PROFILES = {
    "c192dec15c8d5cc77f469c82d350d39851a91f1dd58ca394bde76fbd6c0cb859",  # retained profile
    "cc2daaeefee806d384ba5d6762611cfd40fc3159a31581bd0f1a9b2a88fc575d",  # remapped locked build
}
CAPPED_TRAP = "capped_callback_trap_recovers_through_fallback"
CAPPED_INDEX = ("capped_index_admission_precedes_publication", CAPPED_TRAP)
CASES = (
    "rules19_digit_leading_grant_wire_boundary",
    "rules19_multi_pending_recovery",
    "rules19_grant_revoke_recovery",
    "rules19_recovery_utc_boundary",
    "rules19_recovery_resource_protection",
    "rules19_reserved_stage_recovery",
    "rules19_partial_stage_recovery",
    "rules19_expired_delegation_recovery",
    "rules19_overdue_lifecycle_barrier_recovery",
    "rules19_prepared_recovery_later_arrival",
    "rules20_paid_epoch_and_recovery",
    "rules20_paid_construction_over_existing_balls",
    "rules20_paid_passage_restart",
    "rules20_paid_multiple_overlapping_balls",
    "rules20_paid_passage_topology_destruction",
    "rules20_installed_corner_restart",
    "rules20_installed_cannon_corner_restart",
    "rules20_installed_diverter_corner_restart",
    "rules20_paid_threshold_population",
    "rules20_paid_symbolic_population",
    "rules20_paid_diverter_inventory",
    "rules20_paid_midbatch_overflow",
    "rules20_paid_delayed_index_grace",
    "rules20_paid_interrupted_purchase",
    "rules20_paid_second_doubling_population",
    "rules20_paid_unrepresentable_population",
    "rules20_paid_first_exponential_grace",
    "rules20_paid_overflow_grace",
)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--installed", type=Path, required=True)
    parser.add_argument("--compact", type=Path, required=True)
    parser.add_argument("--profile", type=Path, required=True)
    parser.add_argument("--recovery", type=Path, help="same-epoch capped recovery Wasm for Rules21")
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--index-fixture", type=Path,
                        help="also exercise capped admission and trapped callback recovery in the default suite")
    parser.add_argument("--protection-probe", type=Path,
                        help="same-source disposable test-hooks module for resource-protection and purchase-interruption cases")
    parser.add_argument("--world", type=Path, required=True)
    parser.add_argument("--artifacts", type=Path, default=Path.home() / "dtr-s09-artifacts")
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--case", choices=(*CASES, *CAPPED_INDEX, SUCCESSOR), action="append")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--profile-checkpoints", action="store_true",
                      help="measure early, retained and protected Rules21 costs after successful cutover")
    mode.add_argument("--competition", action="store_true",
                        help="extend the Rules21 case with a valueless real-time browser and Ledger rehearsal")
    mode.add_argument("--competition-builds", action="store_true",
                      help="exercise valueless entry and Reservoir payments with fee-limited allocations")
    mode.add_argument("--competition-repeat", action="store_true",
                      help="allow three independent valueless Reservoir purchases after each entry")
    mode.add_argument("--competition-match", nargs="?", type=int, choices=(3, 8), const=3,
                      help="disposable match hours with the full action set (default 3)")
    args = parser.parse_args()
    builds = 3 if args.competition_repeat else int(args.competition_builds)
    competition = args.competition or builds > 0 or args.competition_match
    # Preserve the original nine minutes per witnessed action, plus the
    # same fixed allowance for the installed upgrade and recovery checks.
    play_seconds = 540 * 10 * (1 + builds) if competition else 0
    if args.competition_match:
        play_seconds = args.competition_match * 3600
    if (competition or args.profile_checkpoints) and args.case != [SUCCESSOR]:
        parser.error("competition requires the explicit Rules21 case")
    cases = args.case or (CASES + CAPPED_INDEX if args.index_fixture else CASES)
    if CAPPED_TRAP in cases and not (args.index_fixture and args.protection_probe):
        parser.error("capped callback recovery requires --index-fixture and --protection-probe")
    if {"rules19_recovery_resource_protection", "rules20_paid_interrupted_purchase"}.intersection(args.case or CASES) and not args.protection_probe:
        parser.error("the resource-protection and purchase-interruption cases require --protection-probe")

    successor = SUCCESSOR in (args.case or [])
    if successor and args.case != [SUCCESSOR]:
        parser.error("Rules21 requires the Rules20 installed module in its own invocation")
    if successor and (not args.recovery or sha256(args.recovery) in {RULES20, sha256(args.candidate), sha256(args.profile)}):
        parser.error("Rules21 requires a distinct compatible recovery module")
    installed = RULES20 if successor else INSTALLED
    if successor and (sha256(args.profile) not in SUCCESSOR_PROFILES
                      or sha256(args.world) != "25c2bb87e0ebeabd2f93bd4295e3296fb2e7ffba26b6a2c5cd3dc420f1bf3f10"):
        parser.error("Rules21 requires the pinned pre-cutover profile and paid-world fixture")
    out = args.output.resolve()
    out.mkdir(parents=True, exist_ok=False)
    if sha256(args.installed) != installed or sha256(args.compact) != COMPACT:
        raise ValueError("exact installed and prelaunch-predecessor hashes required")
    env = {
        **checked_artifacts(args.artifacts),
        "DFX_IDENTITY": "codex_local",
        # Start the published fixture before the seeded dormant-account
        # deadlines. Advance across UTC only in the individual test.
        "B2Z_PROFILE_FIXED_TIME_NS": "1795543283000000000",
        "B2Z_PROFILE_FIDUCIARY": "0",
        "B2Z_COST_COMPACT_WASM": str(args.compact.resolve()),
        "B2Z_COST_PROFILE_WASM": str(args.profile.resolve()),
        "B2Z_COST_WORLD": str(args.world.resolve()),
    }
    env["B2Z_COMPETITION_PROFILE"] = "1" if args.profile_checkpoints else "0"
    env["B2Z_COMPETITION_REHEARSAL"] = "1" if competition else "0"
    env["B2Z_COMPETITION_MATCH"] = "1" if args.competition_match else "0"
    env["B2Z_COMPETITION_BUILDS"] = str(builds)
    env["B2Z_REHEARSAL_SECONDS"] = str(play_seconds)
    if successor:
        env["B2Z_RULES20_CANDIDATE_WASM"] = str(args.installed.resolve())
        env["B2Z_RULES21_RECOVERY_WASM"] = str(args.recovery.resolve())
        env["B2Z_RULES21_CANDIDATE_WASM"] = str(args.candidate.resolve())
    else:
        env["B2Z_RULES20_INSTALLED_WASM"] = str(args.installed.resolve())
        env["B2Z_RULES20_CANDIDATE_WASM"] = str(args.candidate.resolve())
    if args.protection_probe:
        env["B2Z_RULES20_PROTECTION_PROBE_WASM"] = str(args.protection_probe.resolve())
    report = {
        "source": subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip(),
        "candidate_sha256": sha256(args.candidate),
        "installed_sha256": installed,
        "recovery_sha256": sha256(args.recovery) if successor else None,
        "profile_sha256": sha256(args.profile),
        "compact_sha256": sha256(args.compact),
        "world_sha256": sha256(args.world),
        "index_fixture_sha256": sha256(args.index_fixture) if args.index_fixture else None,
        "protection_probe_sha256": sha256(args.protection_probe) if args.protection_probe else None,
        "checks": [],
    }
    binary = harness(out, env)
    for case in cases:
        test = case if case in CAPPED_INDEX else f"rules18_cost::{case}"
        inputs = {}
        if case in CAPPED_INDEX:
            inputs["B2Z_S14_WASM"] = str(args.candidate.resolve())
        if case == CAPPED_TRAP:
            inputs["B2Z_S14_TEST_WASM"] = str(args.protection_probe.resolve())
            inputs["S14_SLOW_INDEX_WASM"] = str(args.index_fixture.resolve())
        case_out = out / case
        server = start_pocketic(env["POCKET_IC_BIN"], case_out, hard_ttl_seconds=1500 + play_seconds, idle_ttl_seconds=120)
        try:
            result = execute(
                case, [binary, "--ignored", "--exact", test, "--nocapture"],
                case_out, 1380 + play_seconds, {**env, **inputs, "POCKET_IC_SERVER_URL": server[3],
                                  "S14_DEPLOYMENT_OUTPUT": str(case_out / "evidence")},
            )
            if result["status"] == "PASS":
                transcript = (case_out / result["log"]).read_text()
                if "test result: ok. 1 passed;" not in transcript:
                    result.update(status="FAIL", reason="expected exactly one executed test")
            report["checks"].append(result)
            (out / "results.json").write_text(json.dumps(report, indent=2) + "\n")
            print(result["status"], case, flush=True)
        finally:
            stop_pocketic(*server[:3])
    return int(any(result["status"] != "PASS" for result in report["checks"]))


if __name__ == "__main__":
    raise SystemExit(main())
