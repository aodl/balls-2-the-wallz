import unittest

from frontend_stock_migration_budget import CALIBRATED_WITHDRAWAL, installation_peak


class PeakTest(unittest.TestCase):
    def test_calibration_covers_withdrawal_refunded_in_the_same_round(self):
        leg = {"staging_debit": 1_000, "staged": {"estimated_freezing": 4_000},
               "install": {"debit": 125}, "installed": {"estimated_freezing": 6_000},
               "observed_execution_reservation": 125}
        self.assertEqual(installation_peak(leg, 12), (CALIBRATED_WITHDRAWAL + 5_012,
                                                     CALIBRATED_WITHDRAWAL + 4_012))

    def test_staged_budget_prices_new_memory_without_charging_staging_twice(self):
        leg = {"staging_debit": 1_000, "staged": {"estimated_freezing": 5_000},
               "install": {"debit": 130}, "installed": {"estimated_freezing": 1_000_000_000_000},
               "observed_execution_reservation": 140}
        self.assertEqual(installation_peak(leg, 10), (1_000_000_001_140, 1_000_000_000_140))


if __name__ == "__main__":
    unittest.main()
