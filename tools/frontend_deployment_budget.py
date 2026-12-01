#!/usr/bin/env python3
"""Calculate an observed frontend install/recovery budget without network access."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

BILLION = 10**9
TRICKLE_REENTRY = 1_250_000_000_000
FRONTEND_ALLOWANCE = 450_000_000_000
BACKEND_PIN = "e81268c53bb0937e4e3adc99f36b34da10cd5762419e2e61f48fb8595359ce1d"
RAW_PINS = {
    "candidate": "b584f43e650f4d91e79a7b8dfef7215a342f961d6b481be4394e160cb544b00d",
    "recovery": "b1065b7c17f2f4ff4ad9548fcc9432f1f1e6a1506e9122e2fe58f08275ca3aee",
}


def divide_up(numerator, denominator):
    return (numerator + denominator - 1) // denominator


def top_up(requirement, balance):
    return max(0, requirement - balance)


def management_int(value):
    return int(str(value).replace("_", ""))


def enforce(rehearsal, live, budget, args):
    """Gate the approved raw pair before upload and again with its staged chunks."""
    if args.frontend_window_seconds is None or args.frontend_window_seconds <= 0:
        raise ValueError("provide the measured remaining frontend operation window")
    if not args.backend_window_allowance:
        raise ValueError("provide a bounded backend consumption allowance")
    if any(path is None for path in (args.storage_status, args.chunk_inventory, args.candidate, args.recovery)):
        raise ValueError("provide both frozen Wasms and authenticated storage status and chunk inventory")
    observed = datetime.fromisoformat(live["observed_at"])
    age = (datetime.now(timezone.utc) - observed).total_seconds()
    if not 0 <= age <= args.frontend_window_seconds:
        raise ValueError("refresh the settled observation within the bounded operation window")
    run = live["signed_status"]["run"]
    source = live["signed_status"]["source"]
    if not (
        live["backend"]["module_certificate_verified"]
        and live["backend"]["module_sha256"] == BACKEND_PIN
        and run["running"] and not run["world_transition"] and not run["last_error"]
        and run["pace"]["mode"] == "Trickle" and run["pace"]["supported_milli"] == 10
        and run["pace"]["admission_open"] and not run["pace"]["performance_limited"]
        and source["binding_checked"] and not source["last_error"]
    ):
        raise ValueError("backend must be the certified Rules20 module with healthy capped Trickle")
    profile = rehearsal["profiles"]["raw"]
    if any("shortfall" not in profile[leg] for leg in ("candidate", "recovery")):
        raise ValueError("constrained two-leg evidence is required")
    if rehearsal["pins"] != RAW_PINS:
        raise ValueError("the gate is bound to the approved compact-actions raw pair")
    for name, path in (("candidate", args.candidate), ("recovery", args.recovery)):
        with path.open("rb") as payload:
            actual = hashlib.file_digest(payload, "sha256").hexdigest()
        if actual != rehearsal["pins"][name]:
            raise ValueError(f"{name} payload differs from frozen exact bytes")
    status = json.loads(args.storage_status.read_text())
    inventory = json.loads(args.chunk_inventory.read_text())
    metrics = status["memory_metrics"]
    management_hash = bytes(status["module_hash"][0]).hex()
    if management_hash != rehearsal["pins"]["recovery"]:
        raise ValueError("authenticated status does not match the current certified frontend")
    if management_int(metrics["stable_memory_size"]) != int(rehearsal["disposable_stable_bytes"]):
        raise ValueError("current stable allocation differs from rehearsal")
    if management_int(metrics["snapshots_size"]) != 0:
        raise ValueError("a retained snapshot requires resource and recovery review")
    elapsed_allowance = divide_up(management_int(status["idle_cycles_burned_per_day"])
                                  * args.frontend_window_seconds, 86_400)
    model_margin = budget["observed_raw_model_gap_cycles"]
    balance = management_int(status["cycles"])
    if abs(balance - int(live["frontend"]["cycles"])) > BILLION:
        raise ValueError("authenticated storage and settled frontend balance readings do not agree")
    if args.staged:
        with args.candidate.open("rb") as payload:
            chunks = {hashlib.sha256(part).hexdigest()
                      for part in iter(lambda: payload.read(1_048_576), b"")}
        stored = {bytes(row["hash"]).hex() for row in inventory}
        if (chunks != stored or len(inventory) != len(chunks)
                or management_int(metrics["wasm_chunk_store_size"]) != len(chunks) * 1_048_576):
            raise ValueError("staged chunk inventory differs from the exact candidate")
        candidate = profile["candidate"]
        installed_net = int(candidate["successful_install"]["debit"]) + int(candidate["cleanup"]["debit"])
        observed_staged = divide_up(management_int(status["idle_cycles_burned_per_day"])
                                    * int(live["frontend"]["settings"]["freezing_threshold"]), 86_400)
        modeled_staged = int(profile["candidate_stage"]["status"]["estimated_freezing"])
        corrected_pair = max(int(candidate["minimum_install_call_balance"])
                             + top_up(observed_staged, modeled_staged) + model_margin,
                             installed_net + int(profile["recovery"]["minimum_start"]) + 2 * model_margin)
    else:
        if inventory or management_int(metrics["wasm_chunk_store_size"]):
            raise ValueError("pre-upload chunk store must be empty")
        certified_freezing = budget["frontend_freezing_cycles"]
        corrected_pair = max(budget["frontend"]["raw"]["pair_projected_cycles"],
                             certified_freezing + FRONTEND_ALLOWANCE)
    required = divide_up(corrected_pair + elapsed_allowance, BILLION) * BILLION
    return {
        "phase": "staged" if args.staged else "pre-upload",
        "frontend_minimum_balance_cycles": required,
        "frontend_cycles": balance,
        "frontend_estimated_window_cycles": elapsed_allowance,
        "frontend_margin_cycles": balance - required,
        "backend_margin_cycles": budget["backend_margin_cycles"],
        "passed": balance >= required and budget["backend_margin_cycles"] >= 0,
    }


def budgets(rehearsal, live, prior_frontend, prior_shortfall, backend_window, cycles_per_icp):
    """The live raw rejection calibrates the matched disposable model's error."""
    if not live["settlement"]["settled"]:
        raise ValueError("a settled observation is required")
    if not live["frontend"]["module_certificate_verified"]:
        raise ValueError("verify the installed frontend certificate before using the budget")
    if live["frontend"]["module_sha256"] != rehearsal["pins"]["recovery"]:
        raise ValueError("the installed frontend must match the qualified recovery")
    profiles = rehearsal["profiles"]
    reconstructed_raw = prior_frontend + prior_shortfall
    drift = top_up(reconstructed_raw, int(profiles["raw"]["candidate"]["minimum_start"]))
    freezing = int(live["runway"]["frontend_freezing_estimate_cycles"])
    balance = int(live["frontend"]["cycles"])
    result = {}
    for name, profile in profiles.items():
        recovery_hash = rehearsal["encoding"][name]["recovery"]["delivery_sha256"]
        confirmed = profile.get("pair_boundary", {}).get("final", {})
        if confirmed.get("module_sha256") != recovery_hash:
            raise ValueError(f"{name} has no successful constrained install-and-recovery proof")
        single = int(profile["candidate"]["minimum_start"]) + drift
        # Charge the full observed model gap for both legs. The raw live
        # gap includes unknown rounding and timing between the observations.
        pair = int(profile["pair_minimum_start"]) + 2 * drift
        requirement = divide_up(max(pair, freezing + FRONTEND_ALLOWANCE), BILLION) * BILLION
        delta = top_up(requirement, balance)
        result[name] = {
            "single_projected_cycles": single,
            "pair_projected_cycles": pair,
            "starting_balance_target_cycles": requirement,
            "increment_to_target_cycles": delta,
            "indicative_icp_e8s_excluding_fees": divide_up(delta * 10**8, cycles_per_icp)
            if cycles_per_icp
            else None,
        }
    liquid = int(live["health"]["liquid_cycles"])
    return {
        "scope": "Observed diagnostic model. Recheck actual mainnet costs and authorization before staging.",
        "time": live["observed_at"],
        "reconstructed_raw_failure_starting_requirement_cycles": reconstructed_raw,
        "observed_raw_model_gap_cycles": drift,
        "frontend_balance_cycles": balance,
        "frontend_freezing_cycles": freezing,
        "frontend": result,
        "backend_liquid_cycles": liquid,
        "backend_window_allowance_cycles": backend_window,
        "backend_required_cycles": TRICKLE_REENTRY + backend_window,
        "backend_margin_cycles": liquid - TRICKLE_REENTRY - backend_window,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rehearsal", type=Path)
    parser.add_argument("settled_observation", type=Path)
    parser.add_argument("--failed-attempt-start", type=int, required=True)
    parser.add_argument("--replica-reported-shortfall", type=int, required=True)
    parser.add_argument("--backend-window-allowance", type=int, required=True)
    parser.add_argument("--cycles-per-icp", type=int, default=0)
    parser.add_argument("--enforce-raw", action="store_true", help="exit 1 if a production resource gate is short")
    parser.add_argument("--staged", action="store_true", help="check again with the exact candidate chunks staged")
    parser.add_argument("--frontend-window-seconds", type=int)
    parser.add_argument("--storage-status", type=Path)
    parser.add_argument("--chunk-inventory", type=Path)
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--recovery", type=Path)
    args = parser.parse_args()
    values = (args.failed_attempt_start, args.replica_reported_shortfall,
              args.backend_window_allowance, args.cycles_per_icp)
    if any(value < 0 for value in values):
        parser.error("cycle amounts must be nonnegative integers")
    if args.staged and not args.enforce_raw:
        parser.error("--staged requires --enforce-raw")
    rehearsal = json.loads(args.rehearsal.read_text())
    live = json.loads(args.settled_observation.read_text())
    result = budgets(rehearsal, live, *values)
    if args.enforce_raw:
        try:
            result["gate"] = enforce(rehearsal, live, result, args)
        except (ValueError, KeyError, IndexError) as error:
            parser.error(str(error))
    print(json.dumps(result, indent=2))
    if args.enforce_raw and not result["gate"]["passed"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
