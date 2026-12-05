import csv
import os
import runpy
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch


class DataCleaningTest(unittest.TestCase):
    def test_rejects_invalid_rows_and_resolves_conflicting_ids(self):
        columns = ["transaction_id", "user_id", "date", "transaction_type", "category",
                   "amount", "payment_mode", "location", "notes"]
        with tempfile.TemporaryDirectory(prefix="financeiq-etl-test-") as directory:
            raw = Path(directory) / "raw.csv"
            output = Path(directory) / "cleaned.csv"
            with raw.open("w", newline="", encoding="utf-8") as stream:
                writer = csv.writer(stream)
                writer.writerow(columns)
                for identifier, date, kind, amount in [
                    ("shared", "2025-02-01", "expense", 25),
                    ("shared", "2025-01-01", "expense", 20),
                    ("valid", "2025-02-02", "income", 500),
                    ("broken-date", "2025-02-30", "Expense", 30),
                    ("missing", "2025-02-01", "Expense", ""),
                    ("zero", "2025-02-01", "Expense", 0),
                    ("negative", "2025-02-01", "Expense", -5),
                    ("invalid-type", "2025-02-01", "Unknown", 5),
                ]:
                    writer.writerow([identifier, "U001", date, kind, "Food", amount, "UPI", "Online", ""])
            original = raw.read_bytes()
            with patch.dict(os.environ, {"FINANCEIQ_RAW_CSV": str(raw), "FINANCEIQ_PROCESSED_CSV": str(output)}):
                runpy.run_path(str(Path(__file__).with_name("03_Data_cleaning.py")))
            self.assertEqual(raw.read_bytes(), original)
            with output.open(newline="", encoding="utf-8") as stream:
                rows = list(csv.DictReader(stream))
            self.assertEqual([(row["transaction_id"], row["date"], row["transaction_type"]) for row in rows], [
                ("shared", "2025-01-01", "Expense"),
                ("valid", "2025-02-02", "Income"),
            ])
