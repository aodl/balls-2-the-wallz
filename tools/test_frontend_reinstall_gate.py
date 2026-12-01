"""Reinstall reconciliation and measured recovery bounds without any IC calls."""
from datetime import datetime, timezone
import hashlib
import tempfile
from pathlib import Path
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import frontend_reinstall_gate as gate


class CleanReinstallGate(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        paths = {name: Path(temp.name) / name for name in gate.RAW_PINS}
        for name, path in paths.items():
            path.write_bytes(name.encode())
        self.pins = {name: hashlib.sha256(path.read_bytes()).hexdigest() for name, path in paths.items()}
        replace = patch.object(gate, "RAW_PINS", self.pins)
        replace.start()
        self.addCleanup(replace.stop)
        self.args = SimpleNamespace(
            phase="pre-reinstall", window_seconds=1560, backend_window_allowance=12_239_199_960,
            prior_start=658_800_322_734, prior_shortfall=75_984_683_718, **paths,
        )
        self.state = {"cycles": 863_000_000_000, "idle_cycles_burned_per_day": 6_793_984_967,
                      "memory_metrics": {"snapshots_size": 0, "wasm_chunk_store_size": 0}}
        self.live = {
            "observed_at": datetime.now(timezone.utc).isoformat(), "settlement": {"settled": True},
            "frontend": {"id": gate.FRONTEND_ID, "module_certificate_verified": True,
                         "settings": {"freezing_threshold": 2592000}},
            "backend": {"id": gate.BACKEND_ID, "module_sha256": gate.BACKEND_PIN,
                        "module_certificate_verified": True},
            "signed_status": {"run": {"running": True, "world_transition": False, "last_error": [],
                                      "pace": {"mode": "Trickle", "supported_milli": 10, "admission_open": True,
                                               "performance_limited": False}},
                              "source": {"last_error": [], "binding_checked": True, "pending_records": 0}},
            "health": {"liquid_cycles": 1_272_000_000_000},
        }
        self.set_installed("recovery",gate.LEGACY_BYTES)
        self.prior = {"encoding": {"raw": {name: {"raw_sha256": value} for name, value in self.pins.items()}},
                      "same_id_rehearsals": {"raw": {"candidate": {"minimum_start": 734_741_413_780}}}}
        model = {"freezing_threshold_seconds": 2592000, "completed_pair_starting_balance_cycles": 863_000_000_000}
        for name, values in {
            "candidate": (203_817_070_320,264_092_460_960,170_638_896_000,185_689_219_555),
            "recovery": (145_654_310_550,205_929_701_190,170_631_472_000,181_317_499_477),
        }.items():
            pre,staged,debit,net = values
            model[name] = {"post_install_module": self.pins[name], "post_install_stable_bytes": 0,
                           "pre_upload_freezing_cycles": pre, "staged_freezing_cycles": staged,
                           "staging_and_observation_debit_cycles": debit, "net_cycles": net,
                           "admission_withdrawal_cycles": 300_011_722_000}
        self.evidence = {"pins": self.pins, "resource_model": model}

    def set_installed(self, name, stable):
        self.state["module_hash"] = [list(bytes.fromhex(self.pins[name]))]
        self.state["memory_metrics"]["stable_memory_size"] = stable
        self.live["frontend"]["module_sha256"] = self.pins[name]

    def gate(self, phase, chunks=None):
        self.args.phase = phase
        self.live["frontend"]["cycles"] = self.state["cycles"]
        return gate.affordability(self.live,self.state,chunks or [],self.prior,self.evidence,self.args)

    def test_clean_pair_and_separate_backend_bar(self):
        result = self.gate("pre-reinstall")
        self.assertEqual(result["rounded_cycles"],863_000_000_000)
        self.assertTrue(result["passed"])
        self.state["cycles"] -= 1
        self.assertFalse(self.gate("pre-reinstall")["passed"])
        self.state["cycles"] += 1
        self.live["health"]["liquid_cycles"] = gate.TRICKLE_REENTRY
        self.assertFalse(self.gate("pre-reinstall")["passed"])

    def test_failed_and_ambiguous_states_cannot_enter_recovery(self):
        restored = self.gate("reconcile")
        self.assertEqual(restored["action"],"verify_current_site_and_disposition_staged_chunks")
        self.assertFalse(restored["mutation_authorized"])
        with self.assertRaisesRegex(ValueError,"candidate_clean"):
            self.gate("pre-recovery")
        self.set_installed("candidate",gate.LEGACY_BYTES)
        self.assertFalse(self.gate("reconcile")["passed"])
        self.set_installed("candidate",0)
        self.assertEqual(self.gate("reconcile")["state"],"candidate_clean")
        self.live["frontend"]["module_sha256"] = self.pins["recovery"]
        self.assertFalse(self.gate("reconcile")["passed"])

    def test_staged_recovery_checks_exact_recovery_chunks(self):
        self.set_installed("candidate",0)
        self.state["idle_cycles_burned_per_day"] = 6_864_323_373
        self.state["memory_metrics"]["wasm_chunk_store_size"] = gate.CHUNK_BYTES
        rows = [{"hash": list(bytes.fromhex(self.pins["recovery"]))}]
        self.assertTrue(self.gate("staged-recovery",rows)["passed"])
        with self.assertRaisesRegex(ValueError,"chunk contents"):
            self.gate("staged-recovery",[{"hash":list(bytes.fromhex(self.pins["candidate"]))}])

    def test_reserve_protection_blocks_reinstall_but_allows_frontend_only_recovery(self):
        self.live["signed_status"]["run"]["pace"].update(mode="ReserveProtection", admission_open=False)
        self.live["health"]["liquid_cycles"] = 990_000_000_000
        with self.assertRaisesRegex(ValueError,"healthy capped Trickle"):
            self.gate("pre-reinstall")
        self.set_installed("candidate",0)
        result = self.gate("pre-recovery")
        self.assertTrue(result["passed"])
        self.assertIsNone(result["backend_required_cycles"])
        self.assertFalse(result["mutation_authorized"])
        self.state["cycles"] = result["rounded_cycles"] - 1
        self.assertFalse(self.gate("pre-recovery")["passed"])

    def test_recovery_can_use_certified_identity_without_authority_queries(self):
        self.set_installed("candidate",0)
        del self.live["signed_status"], self.live["health"]
        self.assertTrue(self.gate("pre-recovery")["passed"])
        self.live["backend"]["module_sha256"] = "unqualified"
        with self.assertRaisesRegex(ValueError,"compatible Rules20 backend"):
            self.gate("pre-recovery")


if __name__ == "__main__":
    unittest.main()
