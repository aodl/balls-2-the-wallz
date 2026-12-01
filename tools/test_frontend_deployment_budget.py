"""Executable preflight boundaries for the frontend-only operation."""
from copy import deepcopy
from datetime import datetime, timedelta, timezone
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

import frontend_deployment_budget as gate


class ResourceGate(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        temp = Path(directory.name)
        self.pins = {}
        self.args = SimpleNamespace(
            frontend_window_seconds=1560, backend_window_allowance=12_239_199_960,
            storage_status=temp / "status.json", chunk_inventory=temp / "chunks.json",
            candidate=temp / "candidate.wasm", recovery=temp / "recovery.wasm", staged=False,
        )
        for name in ("candidate", "recovery"):
            getattr(self.args, name).write_bytes(name.encode())
            self.pins[name] = hashlib.sha256(name.encode()).hexdigest()
        replace_pins = patch.object(gate, "RAW_PINS", self.pins)
        replace_pins.start()
        self.addCleanup(replace_pins.stop)
        self.live = {
            "observed_at": datetime.now(timezone.utc).isoformat(),
            "frontend": {"cycles": "921000000000", "settings": {"freezing_threshold": "2592000"}},
            "backend": {"module_sha256": gate.BACKEND_PIN, "module_certificate_verified": True},
            "signed_status": {
                "run": {"running": True, "world_transition": False, "last_error": [],
                        "pace": {"mode": "Trickle", "supported_milli": 10, "admission_open": True,
                                 "performance_limited": False}},
                "source": {"binding_checked": True, "last_error": []},
            },
        }
        self.rehearsal = {
            "pins": self.pins, "disposable_stable_bytes": 75_890_688,
            "profiles": {"raw": {
                "candidate": {"shortfall": 1, "minimum_install_call_balance": 564_104_025_780,
                              "successful_install": {"debit": 15_047_293_555}, "cleanup": {"debit": 1_512_000}},
                "recovery": {"shortfall": 1, "minimum_start": 734_736_981_980},
                "candidate_stage": {"status": {"estimated_freezing": 264_092_313_780}},
            }},
        }
        self.budget = {
            "observed_raw_model_gap_cycles": 43_592_672, "frontend_freezing_cycles": 203_819_549_010,
            "frontend": {"raw": {"pair_projected_cycles": 920_510_360_879}}, "backend_margin_cycles": 1,
        }
        self.status = {"cycles": self.live["frontend"]["cycles"],
                       "idle_cycles_burned_per_day": 6_793_984_967,
                       "module_hash": [list(bytes.fromhex(self.pins["recovery"]))],
                       "memory_metrics": {"stable_memory_size": 75_890_688, "snapshots_size": 0,
                                          "wasm_chunk_store_size": 0}}
        self.store = []

    def check(self):
        self.args.storage_status.write_text(json.dumps(self.status))
        self.args.chunk_inventory.write_text(json.dumps(self.store))
        return gate.enforce(self.rehearsal, self.live, self.budget, self.args)

    def test_starting_boundary_and_separate_backend_gate(self):
        assert self.check()["passed"]
        self.status["cycles"] = self.live["frontend"]["cycles"] = 920_999_999_999
        assert not self.check()["passed"]
        self.status["cycles"] = self.live["frontend"]["cycles"] = 921_000_000_000
        self.budget["backend_margin_cycles"] = -1
        assert not self.check()["passed"]

    def test_staged_gate_reprices_remaining_recovery_and_binds_store(self):
        self.args.staged = True
        self.status["memory_metrics"]["wasm_chunk_store_size"] = 1_048_576
        self.status["idle_cycles_burned_per_day"] = 8_803_077_126
        self.store = [{"hash": list(bytes.fromhex(self.pins["candidate"]))}]
        self.status["cycles"] = self.live["frontend"]["cycles"] = 750_000_000_000
        assert self.check()["frontend_minimum_balance_cycles"] == 751_000_000_000
        assert not self.check()["passed"]
        self.status["cycles"] = self.live["frontend"]["cycles"] = 751_000_000_000
        assert self.check()["passed"]
        self.store *= 2
        with self.assertRaisesRegex(ValueError, "staged chunk"):
            self.check()

    def test_wasm_and_stale_observation_fence(self):
        bytes_before = self.args.candidate.read_bytes()
        self.args.candidate.write_bytes(b"changed")
        with self.assertRaisesRegex(ValueError, "payload differs"):
            self.check()
        self.args.candidate.write_bytes(bytes_before)
        age = timedelta(seconds=self.args.frontend_window_seconds + 1)
        self.live["observed_at"] = (datetime.now(timezone.utc) - age).isoformat()
        with self.assertRaisesRegex(ValueError, "refresh"):
            self.check()

    def test_storage_footprint_fence(self):
        current = deepcopy(self.status["memory_metrics"])
        for field, value, reason in (
            ("stable_memory_size", 0, "stable allocation"),
            ("snapshots_size", 1, "retained snapshot"),
            ("wasm_chunk_store_size", 1, "store must be empty"),
        ):
            self.status["memory_metrics"] = {**current, field: value}
            with self.assertRaisesRegex(ValueError, reason):
                self.check()


if __name__ == "__main__":
    unittest.main()
