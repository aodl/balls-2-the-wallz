from pathlib import Path
from tempfile import TemporaryDirectory
import json
import unittest

from quote_floating_shout_funding import BACKEND_PIN, funding_targets, tested_entry


class FundingQuote(unittest.TestCase):
    def test_measured_wake_and_operating_window_take_maximum(self):
        front, back = funding_targets(863_000_000_000, 1560, 8_190_955, 2_550_000,
                                      300_000, 30, 45, 170, 1_291_000_000_000)
        self.assertEqual(front, 863_073_500_000)
        self.assertEqual(back, 1_291_191_250_000)

    def test_longer_operation_does_not_spend_the_same_wake_reserve_twice(self):
        _, back = funding_targets(863_000_000_000, 8000, 8_190_955, 2_550_000,
                                  300_000, 30, 45, 170, 1_291_000_000_000)
        self.assertEqual(back, 1_250_000_000_000 + 8170*8_190_955 + 75*2_550_000)

    def test_open_driver_does_not_require_reentry_affordability(self):
        _, back = funding_targets(863_000_000_000, 1560, 8_190_955, 2_550_000,
                                  300_000, 30, 45, 170)
        self.assertEqual(back, 1_250_000_000_000 + 1805*8_190_955)

    def test_evidence_needs_actual_publications_and_index_reconciliation(self):
        def run(target):
            return dict(backend_sha256=BACKEND_PIN, automatic_trickle=True, published_segments=2,
                        source_binding_checked=True, source_calls=2, observations=[
                            dict(open_second=None, ending_source_in_flight=False, seconds=145,
                                 net_balance_movement_cycles=145_000_000, starting_settled_liquid_cycles=target-100_000_000),
                            dict(open_second=60, seconds=145, starting_settled_liquid_cycles=target)])
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'results.json'
            trials = [run(1_290_500_000_000), run(1_291_000_000_000)]
            path.write_text(json.dumps(dict(runs=trials)))
            self.assertEqual(tested_entry(path, 2_550_000), (1_291_000_000_000, 1_291_093_000_000))
            trials[1]['published_segments'] = 0
            path.write_text(json.dumps(dict(runs=trials)))
            with self.assertRaises(ValueError):
                tested_entry(path, 2_550_000)


if __name__ == '__main__':
    unittest.main()
