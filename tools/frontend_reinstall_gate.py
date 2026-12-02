#!/usr/bin/env python3
"""Calculate the same-ID clean reinstall and recovery gates. No management calls."""
import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path

from frontend_deployment_budget import (
    BACKEND_PIN, BILLION, FRONTEND_ALLOWANCE, RAW_PINS, TRICKLE_REENTRY,
    divide_up, management_int, top_up,
)

FRONTEND_ID = "s2jxj-liaaa-aaaas-amynq-cai"
BACKEND_ID = "s5ir5-gqaaa-aaaas-amyna-cai"
LEGACY_BYTES = 75_890_688
CHUNK_BYTES = 1_048_576


def reconcile(live, status):
    metrics = status["memory_metrics"]
    stable = management_int(metrics["stable_memory_size"])
    observed = live["frontend"]
    if not observed["module_certificate_verified"] or observed["id"] != FRONTEND_ID:
        return "ambiguous"
    installed = bytes(status["module_hash"][0]).hex() if status["module_hash"] else None
    if observed["module_sha256"] != installed:
        return "ambiguous"
    if installed == RAW_PINS["recovery"] and stable == LEGACY_BYTES:
        return "baseline_with_legacy"
    if installed == RAW_PINS["candidate"] and stable == 0:
        return "candidate_clean"
    if installed == RAW_PINS["recovery"] and stable == 0:
        return "recovery_clean"
    return "ambiguous"


def require_settled(live, status, seconds):
    at = datetime.fromisoformat(live["observed_at"])
    if not (live["settlement"]["settled"] and 0 <= (datetime.now(timezone.utc) - at).total_seconds() <= seconds):
        raise ValueError("fresh settled authenticated observations are required")
    if abs(management_int(status["cycles"]) - int(live["frontend"]["cycles"])) > BILLION:
        raise ValueError("authenticated resources and settled balance disagree")


def require_backend_identity(live):
    backend = live["backend"]
    if not (backend["id"] == BACKEND_ID and backend["module_certificate_verified"]
            and backend["module_sha256"] == BACKEND_PIN):
        raise ValueError("the exact compatible Rules20 backend identity must be certified")


def require_candidate_admission(live):
    run = live["signed_status"]["run"]
    pace = run["pace"]
    source = live["signed_status"]["source"]
    if not (run["running"]
            and not run["world_transition"] and not run["last_error"]
            and pace["mode"] == "Trickle" and pace["supported_milli"] == 10
            and pace["admission_open"] and not pace["performance_limited"]
            and source["binding_checked"] and not source["last_error"]):
        raise ValueError("the unchanged Rules20 backend must have healthy capped Trickle and source admission")


def require_context(live, status, seconds, phase):
    require_settled(live, status, seconds)
    if phase != "reconcile":
        require_backend_identity(live)
        if not phase.endswith("recovery"):
            require_candidate_admission(live)


def check_inventory(status, inventory, payload):
    metrics = status["memory_metrics"]
    if management_int(metrics["snapshots_size"]):
        raise ValueError("a retained snapshot requires a new resource and recovery review")
    expected = set()
    if payload:
        with payload.open("rb") as stream:
            expected = {hashlib.sha256(part).hexdigest() for part in iter(lambda: stream.read(CHUNK_BYTES), b"")}
    if (expected != {bytes(row["hash"]).hex() for row in inventory}
            or len(inventory) != len(expected)
            or management_int(metrics["wasm_chunk_store_size"]) != len(expected) * CHUNK_BYTES):
        raise ValueError("authenticated chunk contents and billed bytes differ from the specified phase")


def affordability(live, status, inventory, prior, evidence, args):
    phase = args.phase
    require_context(live, status, args.window_seconds, phase)
    state = reconcile(live, status)
    if phase == "reconcile":
        action = {
            "baseline_with_legacy": "verify_current_site_and_disposition_staged_chunks",
            "candidate_clean": "verify_candidate_and_recalculate_recovery_if_required",
            "recovery_clean": "verify_recovered_site_and_empty_inventory",
            "ambiguous": "stop_and_reconcile_certified_module_settings_and_storage",
        }[state]
        return {"state": state, "action": action, "mutation_authorized": False, "passed": state != "ambiguous"}
    role = "recovery" if phase.endswith("recovery") else "candidate"
    expected_state = "candidate_clean" if role == "recovery" else "baseline_with_legacy"
    if state != expected_state:
        raise ValueError(f"{phase} requires {expected_state}, observed {state}. Reconcile before any mutation")
    if (evidence["pins"] != RAW_PINS
            or any(prior["encoding"]["raw"][name]["raw_sha256"] != RAW_PINS[name] for name in RAW_PINS)):
        raise ValueError("both sets of rehearsal results must identify the frozen raw pair")
    model = evidence["resource_model"]
    if any(model[name]["post_install_module"] != RAW_PINS[name]
           or model[name]["post_install_stable_bytes"] != 0 for name in RAW_PINS):
        raise ValueError("a completed same-ID reinstall and clean recovery must be measured")
    for name in RAW_PINS:
        with getattr(args, name).open("rb") as stream:
            if hashlib.file_digest(stream, "sha256").hexdigest() != RAW_PINS[name]:
                raise ValueError(f"{name} does not match the frozen Wasm")
    staged = phase.startswith("staged")
    check_inventory(status, inventory, getattr(args, role) if staged else None)
    threshold = int(live["frontend"]["settings"]["freezing_threshold"])
    if threshold != model["freezing_threshold_seconds"]:
        raise ValueError("the authenticated freezing setting differs from the rehearsal")
    idle = management_int(status["idle_cycles_burned_per_day"])
    freezing = divide_up(idle * threshold, 86400)
    ordinary = prior["same_id_rehearsals"]["raw"]["candidate"]["minimum_start"]
    drift = top_up(args.prior_start + args.prior_shortfall, int(ordinary))
    leg = model[role]
    measured_freezing = leg["staged_freezing_cycles" if staged else "pre_upload_freezing_cycles"]
    allocation_margin = top_up(freezing, measured_freezing)
    stage_debit = leg["staging_and_observation_debit_cycles"]
    remaining_stage = 0 if staged else stage_debit
    projected = (remaining_stage + leg["staged_freezing_cycles"]
                 + leg["admission_withdrawal_cycles"] + allocation_margin + drift)
    if role == "candidate":
        started_recovery = model["recovery"]
        recovery_peak = (started_recovery["staging_and_observation_debit_cycles"]
                         + started_recovery["staged_freezing_cycles"]
                         + started_recovery["admission_withdrawal_cycles"])
        remaining_net = leg["net_cycles"] - (stage_debit if staged else 0)
        projected = max(projected, remaining_net + recovery_peak + allocation_margin + 2 * drift)
    idle_window = divide_up(idle * args.window_seconds, 86400)
    precise = max(projected, freezing + FRONTEND_ALLOWANCE - (stage_debit if staged else 0)) + idle_window
    rounded = divide_up(precise, BILLION) * BILLION
    balance = management_int(status["cycles"])
    backend_bar = TRICKLE_REENTRY + args.backend_window_allowance if role == "candidate" else None
    backend_margin = int(live["health"]["liquid_cycles"]) - backend_bar if backend_bar is not None else None
    return {
        "state": state, "phase": phase, "precise_cycles": precise, "rounded_cycles": rounded,
        "measured_disposable_comparison_cycles": model["completed_pair_starting_balance_cycles"],
        "model_drift_per_leg_cycles": drift, "allocation_above_rehearsal_cycles": allocation_margin,
        "elapsed_consumption_cycles": idle_window, "rounding_contingency_cycles": rounded - precise,
        "frontend_balance_cycles": balance, "frontend_margin_cycles": balance - rounded,
        "backend_required_cycles": backend_bar, "backend_margin_cycles": backend_margin,
        "passed": balance >= rounded and (backend_margin is None or backend_margin >= 0),
        "mutation_authorized": False,
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("phase", choices=("pre-reinstall", "staged-reinstall", "reconcile", "pre-recovery", "staged-recovery"))
    for name in ("observation", "storage", "chunks", "ordinary-evidence", "reinstall-evidence", "candidate", "recovery"):
        parser.add_argument("--" + name, type=Path, required=True)
    parser.add_argument("--backend-window-allowance", type=int, default=0)
    for name in ("window-seconds", "prior-start", "prior-shortfall"):
        parser.add_argument("--" + name, type=int, required=True)
    args = parser.parse_args()
    if min(args.window_seconds, args.prior_start, args.prior_shortfall) <= 0:
        parser.error("inputs must use positive observed durations and amounts")
    if args.phase.endswith("reinstall") and args.backend_window_allowance <= 0:
        parser.error("candidate installation requires a positive measured backend window allowance")
    try:
        inputs = [json.loads(path.read_text()) for path in (args.observation, args.storage, args.chunks,
                  args.ordinary_evidence, args.reinstall_evidence)]
        result = affordability(*inputs, args)
    except (ValueError, KeyError, IndexError) as error:
        parser.error(str(error))
    print(json.dumps(result, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
