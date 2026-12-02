#!/usr/bin/env python3
"""Offline phase budgets from a completed exact-artifact stock migration rehearsal."""
import argparse
import json
from pathlib import Path

from frontend_clean_upgrade_gate import CALIBRATION, require
from frontend_deployment_budget import BILLION, TRICKLE_REENTRY, divide_up
from frontend_reinstall_gate import require_backend_identity, require_candidate_admission
from quote_floating_shout_funding import tested_entry

FLOATING_SHOUT = "6b2c000f56e197c6f6b0d885ed639af5f495233b424f838eba915263c59a774b"
# Measured raw chunked application install reservation plus ingress on the
# representative tariff, retained in the clean reinstall qualification.
CALIBRATED_WITHDRAWAL = 300_012_000_000
INSTALLS = ("migration", "normal_upgrade", "exceptional_restore")
BATCHES = ("publication", "css_publication", "third_publication", "compatible_rollback", "safe_expiry", "legacy_expiry")
CHAIN = (INSTALLS[0], BATCHES[0], INSTALLS[1], *BATCHES[1:], INSTALLS[2])
BOUNDARIES = (
    "embedded", "bootstrap_legacy", "new_application", "normal_serving",
    "compatible_rollback", "embedded_recovery", "trapping_bootstrap_preserved_root",
)


def installation_peak(leg, drift):
    staged = leg["staged"]
    install = leg["install"]
    stage = int(leg["staging_debit"])
    withdrawal = max(CALIBRATED_WITHDRAWAL, int(leg["observed_execution_reservation"]))
    installed_freezing = int(leg["installed"]["estimated_freezing"])
    call = max(int(staged["estimated_freezing"]) + withdrawal, installed_freezing + int(install["debit"]))
    return stage + call + drift, call + drift


def calculate(evidence, build, window, drift):
    require(window > 0 and drift >= 0, "invalid bounded time or calibration")
    require(window >= int(evidence["resource_window_seconds"]), "window is shorter than the completed operation")
    subnets = evidence["topology"]["subnet_configs"].values()
    configs = [row for row in subnets if row["subnet_kind"] == "Application"]
    require(len(configs) == 1 and configs[0]["cost_schedule"] == "Normal"
            and configs[0]["instruction_config"] == "Production"
            and evidence["certified_application_nodes"] == 13, "normal production-limit 13-node Application subnet required")
    require(all(evidence["boundaries"][name]["status"] == "PASS" for name in BOUNDARIES),
            "signed delivery or recovery boundary missing")
    require(evidence["invalid_http"] == [405, 405, 405, 400], "method fence missing")
    baseline = evidence["original"]["installed"]
    final = evidence["constrained_end"]
    assets = build["artifacts"]
    expected = (assets["bootstrap.wasm"], assets["serving.wasm"], FLOATING_SHOUT)
    require(int(baseline["memory_metrics"]["stable_memory_size"]) == 0, "baseline was not clean")
    require(baseline["module_sha256"] == final["module_sha256"] == FLOATING_SHOUT, "wrong embedded recovery")
    for name, digest in zip(INSTALLS, expected):
        phase = evidence[name]
        installed = phase["installed"]
        require(not phase["install"]["error"] and installed["module_sha256"] == digest
                and installed["settings"] == baseline["settings"], "rehearsal module or settings differ")
        require(all(int(installed["memory_metrics"][key]) == 0
                    for key in ("snapshots_size", "wasm_chunk_store_size")), "staging or snapshot residue")
    normal = evidence["normal_upgrade"]["installed"]
    require(int(normal["memory_metrics"]["stable_memory_size"]) > 0
            and final["memory_metrics"]["stable_memory_size"] == evidence["exceptional_start"]["memory_metrics"]["stable_memory_size"],
            "stable allocation or recovery inheritance differs")
    start = int(evidence["constrained_start"])
    require(0 < int(final["estimated_freezing"]) < int(final["balance"]) < start,
            "completed constrained chain unavailable")
    require("requires empty stable memory" in evidence["trapping_bootstrap"]["error"]["reject_message"],
            "missing state-preserving trap")
    spent = 0
    required = start
    phases = {}
    for name in CHAIN:
        leg = evidence[name]
        net = int(leg["net_cycles"])
        require(net >= 0, "invalid phase spend")
        if name in INSTALLS:
            peak, staged = installation_peak(leg, drift)
        else:
            peak = int(leg["peak_storage_projection"]) + drift
            staged = None
        required = max(required, spent + peak)
        phases[name] = {"net": net, "peak": peak, "staged_peak": staged}
        spent += net + drift
    settled_idle = max(int(evidence[name]["installed"]["idle_cycles_burned_per_day"]) for name in INSTALLS)
    elapsed = divide_up(settled_idle * window, 86400)
    return {
        "tested_starting_cycles": start,
        "modeled_required_cycles": divide_up(required + elapsed, BILLION) * BILLION,
        "measured_chain_net_cycles": start - int(final["balance"]),
        "window_seconds": window,
        "frontend_elapsed_allowance": elapsed,
        "reservation_calibration_cycles": CALIBRATED_WITHDRAWAL,
        "calibration_drift_per_phase": drift,
        "normal_serving_idle_cycles_per_day": int(normal["idle_cycles_burned_per_day"]),
        "exceptional_recovery_idle_cycles_per_day": int(final["idle_cycles_burned_per_day"]),
        "normal_serving_stable_bytes": int(normal["memory_metrics"]["stable_memory_size"]),
        "phases": phases,
        "mutation_authorized": False,
    }


def backend_budget(live, window, active_rate, reentry, protected_rate):
    require_backend_identity(live)
    require(active_rate > 0, "measured settled active burn rate is required")
    pace = live["signed_status"]["run"]["pace"]
    active_floor = TRICKLE_REENTRY + window * active_rate
    if pace["mode"] == "ReserveProtection":
        require(reentry and protected_rate > 0, "exact re-entry evidence and protected burn rate required")
        _, callback = tested_entry(reentry, protected_rate)
        return {"required_cycles": max(active_floor, callback), "ready": False}
    require_candidate_admission(live)
    return {"required_cycles": active_floor, "ready": int(live["health"]["liquid_cycles"]) >= active_floor}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in ("rehearsal", "build"):
        parser.add_argument(name, type=Path)
    parser.add_argument("--window", type=int, required=True)
    parser.add_argument("--backend-status", type=Path)
    parser.add_argument("--reentry", type=Path)
    parser.add_argument("--active-rate", type=int, default=0)
    parser.add_argument("--protected-rate", type=int, default=0)
    args = parser.parse_args()
    read = lambda file: json.loads(file.read_text())
    try:
        drift = int(read(CALIBRATION)["balances"]["observed_raw_model_gap_cycles"])
        result = calculate(read(args.rehearsal), read(args.build), args.window, drift)
        if args.backend_status:
            result["backend"] = backend_budget(
                read(args.backend_status), args.window, args.active_rate, args.reentry, args.protected_rate
            )
    except (ValueError, OSError, KeyError, TypeError) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2))


if __name__ == "__main__":
    main()
