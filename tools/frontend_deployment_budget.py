#!/usr/bin/env python3
"""Calculate an observed frontend install/recovery budget without network access."""
import argparse
import json
from pathlib import Path

BILLION = 10**9
TRICKLE_REENTRY = 1_250_000_000_000
FRONTEND_ALLOWANCE = 450_000_000_000


def divide_up(numerator, denominator):
    return (numerator + denominator - 1) // denominator


def top_up(requirement, balance):
    return max(0, requirement - balance)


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
    args = parser.parse_args()
    values = (args.failed_attempt_start, args.replica_reported_shortfall,
              args.backend_window_allowance, args.cycles_per_icp)
    if any(value < 0 for value in values):
        parser.error("cycle amounts must be nonnegative integers")
    result = budgets(
        json.loads(args.rehearsal.read_text()), json.loads(args.settled_observation.read_text()),
        *values,
    )
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
