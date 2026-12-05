"""Integration checks using a temporary PostgreSQL cluster.

Run with FINANCEIQ_TEST_PG_BIN pointing to the PostgreSQL bin directory.
"""
import asyncio
import csv
import datetime
import os
import socket
import subprocess
import tempfile
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import AsyncMock, Mock, patch


@unittest.skipUnless(os.getenv("FINANCEIQ_TEST_PG_BIN"), "Set FINANCEIQ_TEST_PG_BIN")
class DashboardRecoveryTest(unittest.TestCase):
    def test_late_startup_schema_compatibility_and_selected_months(self):
        bin_dir = Path(os.environ["FINANCEIQ_TEST_PG_BIN"])
        with tempfile.TemporaryDirectory(prefix="financeiq-tests-") as temp:
            data = str(Path(temp) / "data")
            with socket.socket() as server:
                server.bind(("127.0.0.1", 0))
                port = server.getsockname()[1]

            def pg(command, *args):
                exe = bin_dir / (command + (".exe" if os.name == "nt" else ""))
                subprocess.run([str(exe), *args], check=True, timeout=240)

            pg("initdb", "-D", data, "-U", "financeiq_test", "-A", "trust", "--no-sync",
               "-c", "max_connections=12", "-c", "shared_buffers=16MB")
            env = {
                "DATABASE_URL": f"postgresql+psycopg2://financeiq_test@127.0.0.1:{port}/postgres?connect_timeout=2",
                "FINANCEIQ_SECRET_KEY": "temporary-integration-test-key",
                "OPENAI_API_KEY": "",
            }
            for account in ("ADMIN", "DEMO", "ALEX", "JORDAN"):
                for field in ("EMAIL", "PASSWORD"):
                    env[f"FINANCEIQ_{account}_{field}"] = ""
            with patch.dict(os.environ, env, clear=False):
                self.exercise_database(pg, data, temp, port)

    def exercise_database(self, pg, data, temp, port):
        from fastapi.testclient import TestClient
        from sqlalchemy import text
        from sqlalchemy.engine import make_url

        # Prevent both application modules from reading local configuration.
        with patch.object(Path, "is_file", return_value=False), patch.object(Path, "exists", return_value=False):
            from Backend.app import main
            from Backend.app.database import engine
        self.assertEqual(engine.url, make_url(os.environ["DATABASE_URL"]), "Use a fresh Python process.")

        running = False
        try:
            with patch.object(main, "_schema_retry_seconds", 0.05), patch.object(main, "_schema_startup_retries", 1):
                with TestClient(main.app) as client:
                    self.assertEqual(client.get("/health").status_code, 503)
                    # Let the bounded background retry finish before starting PostgreSQL.
                    async def wait_for_retry():
                        await asyncio.wait_for(main.app.state.schema_retry, timeout=15)

                    client.portal.call(wait_for_retry)
                    pg("pg_ctl", "-D", data, "-l", str(Path(temp) / "postgres.log"),
                       "-o", f"-h 127.0.0.1 -p {port}", "-w", "start")
                    running = True
                    for _ in range(20):
                        if client.get("/health").status_code == 200:
                            break
                        time.sleep(0.05)
                    else:
                        self.fail("Readiness did not recover after PostgreSQL started")

                    def signup(email):
                        response = client.post("/auth/signup", json={
                            "email": email, "password": "test-password", "full_name": "Test User"
                        })
                        self.assertEqual(response.status_code, 200)
                        return {"Authorization": "Bearer " + response.json()["access_token"]}

                    headers = signup("august@example.test")
                    other = signup("other@example.test")
                    for session, date, txn_type, amount in [
                        (headers, "2026-08-01", "Income", 1000),
                        (headers, "2026-08-31", "Expense", 250),
                        (headers, "2026-09-01", "Income", 200),
                        (headers, "2026-09-12", "Expense", 300),
                        (other, "2026-08-01", "Income", 9000),
                    ]:
                        row = {"date": date, "transaction_type": txn_type, "amount": amount, "category": "Test"}
                        self.assertEqual(client.post("/transactions", headers=session, json=row).status_code, 200)

                    for month, expected in [(8, (1000, 250, 750, 75, 2)), (9, (200, 300, -100, -50, 2)),
                                            (10, (0, 0, 0, 0, 0))]:
                        response = client.get("/analytics/month-summary", headers=headers,
                                              params={"year": 2026, "month": month})
                        self.assertEqual(response.status_code, 200)
                        summary = response.json()
                        self.assertEqual((summary["year"], summary["month"]), (2026, month))
                        self.assertEqual(tuple(summary[key] for key in
                                               ("income", "expenses", "balance", "savings_rate", "transaction_count")), expected)
                    for params in [{"year": 2026}, {"year": 2026, "month": 13}]:
                        self.assertEqual(client.get("/analytics/month-summary", headers=headers, params=params).status_code, 422)

                    with engine.begin() as connection:
                        connection.execute(text("ALTER TABLE transactions RENAME COLUMN notes TO test_notes"))
                    self.assertEqual(client.get("/health").status_code, 503)
                    with engine.begin() as connection:
                        connection.execute(text("ALTER TABLE transactions RENAME COLUMN test_notes TO notes"))
                        connection.execute(text("ALTER TABLE transactions ALTER COLUMN amount TYPE text"))
                    self.assertEqual(client.get("/health").status_code, 503)
                    with engine.begin() as connection:
                        connection.execute(text("ALTER TABLE transactions ALTER COLUMN amount TYPE numeric USING amount::numeric"))
                    self.assertEqual(client.get("/health").status_code, 200)
                    self.assertEqual(client.get("/database-test").json()["transaction_count"], 5)
                    self.exercise_transactions(client, headers, other, engine)
                    self.exercise_goals_and_access(client, headers, other, engine)
        finally:
            engine.dispose()
            if running:
                pg("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")

    def exercise_transactions(self, client, headers, other, engine):
        from sqlalchemy import text

        sample = os.environ.get("FINANCEIQ_TEST_STATEMENT")
        if sample:
            with open(sample, encoding="utf-8-sig", newline="") as file:
                rows = [dict(row, transaction_type=row["type"], notes=row["description"])
                        for row in csv.DictReader(file)]
            self.assertEqual(len(rows), 72)
        else:
            rows = [{"date": "2025-01-07", "transaction_type": "Income", "amount": 800, "category": "Salary"}]
        response = client.post("/transactions/bulk", headers=headers, json={"transactions": rows})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["imported"], len(rows))
        response = client.post("/transactions/bulk", headers=headers, json={"transactions": rows})
        self.assertEqual(response.json()["skipped"], len(rows))
        recent = client.get("/transactions/recent", headers=headers, params={"limit": 1000}).json()
        imported = [row for row in recent if row["date"].startswith("2025-")]
        self.assertEqual(sorted(row["date"] for row in imported), sorted(row["date"] for row in rows))
        months = client.get("/analytics/available-months", headers=headers).json()
        self.assertEqual(sum(month["count"] for month in months if month["year"] == 2025), len(rows))
        january = client.get("/transactions/recent", headers=headers, params={"year": 2025, "month": 1}).json()
        self.assertTrue(january and all(row["date"].startswith("2025-01-") for row in january))
        totals_by_category = client.get("/analytics/categories", headers=headers, params={"year": 2025, "month": 1}).json()
        self.assertAlmostEqual(sum(item["total_spending"] for item in totals_by_category),
                               sum(item["amount"] for item in january if item["transaction_type"] == "Expense"))
        for kind in ("Income", "Expense"):
            self.assertEqual(sum(row["amount"] for row in imported if row["transaction_type"] == kind),
                             sum(float(row["amount"]) for row in rows if row["transaction_type"].lower() == kind.lower()))
        tx = imported[0]
        route = "/transactions/" + tx["transaction_id"]
        edited = dict(tx, category="Edited")
        self.assertEqual(client.put(route, headers=other, json=edited).status_code, 404)
        self.assertEqual(client.delete(route, headers=other).status_code, 404)
        self.assertEqual(client.put(route, headers=headers, json=dict(edited, date="2025-02-30")).status_code, 422)
        self.assertEqual(client.put(route, headers=headers, json=edited).json()["transaction"]["category"], "Edited")
        self.assertEqual(client.delete(route, headers=headers).status_code, 200)
        self.assertEqual(client.delete(route, headers=headers).status_code, 404)
        with engine.connect() as db:
            archived = db.execute(text("SELECT record FROM archived_transactions WHERE transaction_id = :id"),
                                  {"id": tx["transaction_id"]}).scalar_one()
        self.assertEqual(archived["category"], "Edited")
        self.assertEqual(archived["user_id"], tx["user_id"])

        invalid = client.post("/transactions/bulk", headers=headers, json={"transactions": [
            {"date": "2025-02-30", "transaction_type": "Income", "amount": 10},
            {"date": "2025-02-28", "transaction_type": "Income"},
            {"date": "2025-02-28", "transaction_type": "Expense", "amount": 0}
        ]}).json()
        self.assertEqual((invalid["failed"], invalid["imported"]), (3, 0))

    def exercise_goals_and_access(self, client, headers, other, engine):
        from sqlalchemy import text
        from Backend.app.auth import create_access_token, hash_password

        goal = {"name": "Emergency fund", "target_amount": 5000, "current_saved": 500, "target_date": "2028-12-01"}
        self.assertEqual(client.post("/goals", headers=headers, json=dict(goal, target_amount=0)).status_code, 422)
        created = client.post("/goals", headers=headers, json=goal)
        self.assertEqual(created.status_code, 200)
        self.assertEqual(created.json()["progress_percent"], 10)
        route = "/goals/" + created.json()["goal_id"]
        self.assertEqual(client.put(route, headers=other, json={"current_saved": 2000}).status_code, 404)
        self.assertEqual(client.put(route, headers=headers, json={"current_saved": 2000}).status_code, 200)
        credentials = {"email": "august@example.test", "password": "test-password"}
        self.assertEqual(client.post("/auth/login", json=dict(credentials, password="wrong")).status_code, 401)
        token = client.post("/auth/login", json=credentials).json()["access_token"]
        login = {"Authorization": "Bearer " + token}
        self.assertEqual(client.get("/goals", headers=login).json()[0]["progress_percent"], 40)
        self.assertEqual(client.delete(route, headers=login).status_code, 200)
        self.assertEqual(client.get("/goals", headers=login).json(), [])
        profile = client.get("/auth/me", headers=login).json()
        expired = create_access_token(profile, expires_in_seconds=-1)
        self.assertEqual(client.get("/analytics/summary", headers={"Authorization": "Bearer " + expired}).status_code, 401)
        self.assertEqual(client.get("/admin/system-stats", headers=headers).status_code, 403)
        self.assertEqual(client.post("/auth/admin-demo-login", json=credentials).status_code, 403)
        self.assertEqual(client.get("/admin/system-stats").status_code, 401)
        password_hash, salt = hash_password("admin-test-only")
        with engine.begin() as db:
            db.execute(text("""
                INSERT INTO users (user_id,email,hashed_password,salt,role)
                VALUES ('ADMIN01','admin@example.test',:hash,:salt,'admin')
            """), {"hash": password_hash, "salt": salt})
            db.execute(text("""
                INSERT INTO users (user_id,email,hashed_password,salt,role)
                VALUES ('U036','demo@example.test',:hash,:salt,'user')
            """), {"hash": password_hash, "salt": salt})
        self.assertEqual(client.post("/auth/admin-demo-login").status_code, 422)
        admin = client.post("/auth/admin-demo-login", json={
            "email": "admin@example.test", "password": "admin-test-only"
        }).json()
        self.assertEqual(admin["user"]["role"], "admin")
        admin_headers = {"Authorization": "Bearer " + admin["access_token"]}
        self.assertEqual(client.get("/auth/me", headers=admin_headers).status_code, 200)
        legacy_admin = create_access_token(admin["user"], session_kind=None)
        self.assertEqual(client.get("/admin/system-stats", headers={"Authorization": "Bearer " + legacy_admin}).status_code, 401)
        demo = client.post("/auth/demo-login").json()
        demo_headers = {"Authorization": "Bearer " + demo["access_token"]}
        self.assertTrue(client.get("/auth/me", headers=demo_headers).json()["is_demo"])
        self.assertEqual(client.get("/analytics/summary", headers=demo_headers).status_code, 200)
        self.assertEqual(client.post("/transactions/bulk", headers=demo_headers, json={"transactions": []}).status_code, 403)
        self.assertEqual(client.post("/goals", headers=demo_headers, json=goal).status_code, 403)

        chat = client.post("/ai/chat", headers=headers, json={"message": "What was my income in August 2026?"})
        self.assertEqual(chat.status_code, 200)
        self.assertEqual(chat.json()["data_points"]["total_income"], 1000)
        self.assertIn("August 2026", chat.json()["reply"])
        exact = client.post("/ai/chat", headers=headers, json={"message": "What did I spend on 2026-08-31?"})
        self.assertEqual(exact.json()["data_points"]["total_expense"], 250)
        self.assertEqual(client.post("/ai/chat", headers=headers, json={"message": "Show 2025-02-30"}).status_code, 422)
        forecast = client.get("/analytics/expense-prediction", headers=headers)
        self.assertEqual(forecast.status_code, 200)
        self.assertGreaterEqual(forecast.json()["predicted_next_month_expense"], 0)
        self.assertEqual(client.get("/analytics/unusual-expenses", headers=other).json()["status"], "insufficient_data")


class UnitDashboardLogicTest(unittest.TestCase):
    def setUp(self):
        with patch.dict(os.environ, {"FINANCEIQ_SECRET_KEY": "isolated-test-key"}), \
                patch.object(Path, "is_file", return_value=False), \
                patch.object(Path, "exists", return_value=False):
            from Backend.app import main
        self.main = main

    def test_cooldown_and_health_recovery(self):
        from fastapi import HTTPException
        from sqlalchemy.exc import OperationalError
        from Backend.app.init_db import _REQUIRED_COLUMNS

        main = self.main
        db = Mock()
        types = [sorted(allowed)[0] for table in _REQUIRED_COLUMNS.values() for allowed in table.values()]
        db.execute.return_value.one.return_value = types
        with patch.object(main, "_schema_initialized", False), \
                patch.object(main, "_next_schema_attempt", 0), \
                patch.object(main, "init_database", side_effect=[OperationalError(None, None, OSError()), None]) as initialize, \
                patch.object(main, "monotonic", return_value=100) as clock:
            for _ in range(2):
                with self.assertRaises(HTTPException) as error:
                    main.health_check(db)
                self.assertEqual(error.exception.status_code, 503)
            self.assertEqual(initialize.call_count, 1)
            db.execute.assert_not_called()

            clock.return_value += main._schema_retry_seconds
            self.assertEqual(main.health_check(db), {"status": "healthy"})
            self.assertEqual(initialize.call_count, 2)

            types[-1] = "boolean"
            with self.assertRaises(HTTPException) as error:
                main.health_check(db)
            self.assertEqual(error.exception.status_code, 503)
            self.assertEqual(initialize.call_count, 2)

    def test_startup_retry_is_bounded_and_stops_on_success(self):
        main = self.main
        with patch.object(main, "_schema_retry_seconds", 0), \
                patch.object(main, "run_in_threadpool", new_callable=AsyncMock) as attempt:
            attempt.return_value = False
            asyncio.run(main.retry_startup_schema())
            self.assertEqual(attempt.await_count, main._schema_startup_retries)

            attempt.reset_mock()
            attempt.side_effect = [False, True]
            asyncio.run(main.retry_startup_schema())
            self.assertEqual(attempt.await_count, 2)

    def test_selected_month_query_parameters_and_derived_values(self):
        db = Mock()
        db.execute.return_value.fetchone.return_value = SimpleNamespace(income=200, expenses=300, tx_count=2)
        result = self.main.analytics_month_summary(2026, 8, {"user_id": "U151"}, db)
        query, parameters = db.execute.call_args.args
        self.assertIn("WHERE user_id = :user_id", str(query))
        self.assertIn("EXTRACT(YEAR FROM date) = :year", str(query))
        self.assertIn("EXTRACT(MONTH FROM date) = :month", str(query))
        self.assertEqual(parameters, {"year": 2026, "month": 8, "user_id": "U151"})
        self.assertEqual(result, {
            "year": 2026, "month": 8, "income": 200, "expenses": 300,
            "balance": -100, "savings_rate": -50, "transaction_count": 2,
        })

    def test_forecast_targets_next_calendar_month_with_old_history(self):
        db = Mock()
        db.execute.return_value.fetchall.return_value = [
            SimpleNamespace(date=datetime.date(2026, month, 1), amount=1000 + month)
            for month in range(1, 9)
        ]
        today = datetime.date(2026, 12, 2)
        clock = SimpleNamespace(date=Mock())
        clock.date.today.return_value = today
        with patch.object(self.main, "datetime", clock), patch.object(self.main.joblib, "load") as load:
            result = self.main.expense_prediction({"user_id": "U151"}, db)

        query, parameters = db.execute.call_args.args
        self.assertIn("date <= :today", str(query))
        self.assertEqual(parameters, {"user_id": "U151", "today": today})
        self.assertEqual(result["prediction_month"], "2027-01")
        self.assertEqual(result["history_through_month"], "2026-08")
        self.assertEqual(result["comparison_month"], "2026-07")
        self.assertFalse(result["history_includes_current_month"])
        self.assertEqual((result["method"], result["predicted_next_month_expense"]),
                         ("previous_month_baseline", 1008))
        load.assert_not_called()

    def test_forecast_uses_model_when_history_reaches_the_current_month(self):
        db = Mock()
        db.execute.return_value.fetchall.return_value = [
            SimpleNamespace(date=datetime.date(2026, month, 1), amount=1000 + month)
            for month in range(6, 13)
        ]
        clock = SimpleNamespace(date=Mock())
        clock.date.today.return_value = datetime.date(2026, 12, 2)
        model = Mock()
        model.predict.return_value = [1200]
        artifact = {"model": model, "features": ["month_number", "quarter"],
                    "model_is_better_than_baseline": True}
        with patch.object(self.main, "datetime", clock), \
                patch.object(Path, "is_file", return_value=True), \
                patch.object(self.main.joblib, "load", return_value=artifact):
            result = self.main.expense_prediction({"user_id": "U151"}, db)
        self.assertEqual(result["prediction_month"], "2027-01")
        self.assertTrue(result["history_includes_current_month"])
        self.assertEqual((result["method"], result["predicted_next_month_expense"]),
                         ("random_forest", 1200))
        self.assertEqual(model.predict.call_args.args[0].iloc[0].to_dict(),
                         {"month_number": 1, "quarter": 1})

    def test_forecast_with_one_or_no_history_months(self):
        db = Mock()
        db.execute.return_value.fetchall.return_value = [
            SimpleNamespace(date=datetime.date(2025, 2, 1), amount=120)
        ]
        result = self.main.expense_prediction({"user_id": "U151"}, db)
        self.assertEqual((result["method"], result["predicted_next_month_expense"]),
                         ("previous_month_baseline", 120))
        self.assertIsNone(result["comparison_month"])
        db.execute.return_value.fetchall.return_value = []
        empty = self.main.expense_prediction({"user_id": "U151"}, db)
        self.assertEqual(empty["status"], "insufficient_data")
        self.assertEqual(empty["prediction_month"], result["prediction_month"])

    def test_anomaly_detection_compares_same_category_and_excludes_rent_and_small_expenses(self):
        db = Mock()
        expenses = (
            [("Food", 500, "")] * 15
            + [("Food", 1500, ""), ("Food", 25, "")]
            + [("Utilities", 3000, "")] * 5
            + [(" Rent ", 16000, ""), ("Housing", 16000, "Monthly apartment rent")]
            + [("Travel", 25000, "")]
        )
        db.execute.return_value.mappings.return_value.all.return_value = [
            {"transaction_id": str(index), "date": datetime.date(2025, 1, 1), "category": category,
             "amount": amount, "payment_mode": "UPI", "location": "Online", "notes": notes}
            for index, (category, amount, notes) in enumerate(expenses)
        ]
        result = self.main.unusual_expenses({"user_id": "U151"}, db)
        self.assertEqual(result["detected_count"], 1)
        flagged = result["unusual_expenses"][0]
        self.assertEqual((flagged["category"], flagged["amount"], flagged["usual_amount"]), ("Food", 1500, 500))

    def test_anomaly_detection_reports_when_only_rent_has_enough_records(self):
        db = Mock()
        db.execute.return_value.mappings.return_value.all.return_value = [
            {"category": "Rent", "amount": 16000, "notes": ""} for _ in range(12)
        ]
        result = self.main.unusual_expenses({"user_id": "U151"}, db)
        self.assertEqual(result["status"], "insufficient_data")
        self.assertEqual(result["unusual_expenses"], [])

    def test_copilot_compares_two_owned_periods_and_handles_empty_months(self):
        from Backend.app.ai_copilot import handle_ai_chat
        from Backend.app.models import ChatMessageRequest

        db = Mock()
        db.execute.return_value.one.side_effect = [
            SimpleNamespace(count=2, income=1000, expenses=250),
            SimpleNamespace(count=1, income=None, expenses=400),
            SimpleNamespace(count=2, income=1000, expenses=250),
            SimpleNamespace(count=0, income=None, expenses=None),
            SimpleNamespace(count=2, income=1000, expenses=250),
            SimpleNamespace(count=1, income=None, expenses=400),
        ]
        db.execute.return_value.mappings.return_value.all.side_effect = [
            [{"key": "groceries", "label": "Groceries", "total": 250}],
            [{"key": "groceries", "label": "Groceries", "total": 400}],
            [{"key": "groceries", "label": "Groceries", "total": 250}],
            [{"key": "groceries", "label": "Groceries", "total": 400}],
        ]
        user = {"user_id": "U151"}
        comparison = handle_ai_chat(db, user, "Compare spending in August vs September 2026")
        self.assertIn("₹150.00 higher in September 2026", comparison["reply"])
        self.assertIn("Net cash flow ₹-400.00", comparison["reply"])
        self.assertIn("Groceries: ₹150.00 more", comparison["reply"])
        empty = handle_ai_chat(db, user, "Compare August 2026 and October 2026")
        self.assertIn("**October 2026:** No transactions recorded.", empty["reply"])
        self.assertNotIn("higher", empty["reply"])
        follow_up = ChatMessageRequest(message="What about groceries?", comparison_months=comparison["comparison_months"])
        reply = handle_ai_chat(db, user, follow_up.message, comparison_months=follow_up.comparison_months)
        self.assertIn("**August 2026:** ₹250.00", reply["reply"])
        self.assertIn("**September 2026:** ₹400.00", reply["reply"])
        self.assertEqual(reply["comparison_months"], comparison["comparison_months"])
        parameters = [call.args[1] for call in db.execute.call_args_list]
        self.assertTrue(all(item["user_id"] == "U151" for item in parameters))
        self.assertEqual(parameters[1]["end"], datetime.date(2026, 9, 30))

    def test_copilot_languages_and_provider_failure_fallback(self):
        import openai
        from Backend.app import ai_copilot

        context = {
            "currency_symbol": "INR ", "currency": "INR", "total_income": 1000,
            "total_expense": 250, "net_balance": 750, "savings_rate": 75, "tx_count": 2,
            "period_label": "August 2026", "latest_month": None, "monthly_history": [],
            "goals": [], "top_expenses": [],
            "categories": [{"category": "Rent", "total": 250, "count": 1, "percentage": 100}],
            "needs_vs_wants": {"total_needs": 250, "total_wants": 0, "needs_percentage": 100, "wants_percentage": 0}
        }
        for prompt, expected in [
            ("How much income?", "Your Income Summary"),
            ("Mera kitna kharcha hua?", "Your Spending Breakdown"),
            ("मेरी आय कितनी है?", "Your Income Summary"),
            ("माझे उत्पन्न किती आहे?", "Your Income Summary"),
            ("How much was my rent?", "Spending on Rent"),
            ("What is my balance?", "Net Cash Flow Balance"),
            ("Who built the pyramids?", "I can help with your FinanceIQ ledger")
        ]:
            with self.subTest(prompt=prompt):
                self.assertIn(expected, ai_copilot.generate_deterministic_answer(prompt, context))
        period = ai_copilot.resolve_period("income in August 2026")
        self.assertEqual(period[:2], (datetime.date(2026, 8, 1), datetime.date(2026, 8, 31)))
        with patch.dict(os.environ, {"OPENAI_API_KEY": "test-provider-key-not-used"}), \
                patch.object(openai, "OpenAI", side_effect=TimeoutError) as client, \
                patch.object(ai_copilot, "gather_user_financial_context", return_value=context) as gather:
            status = ai_copilot.get_ai_status()
            self.assertTrue(status["openai_available"])
            self.assertEqual(status["provider"], "builtin_analytics_engine")
            default = ai_copilot.handle_ai_chat(Mock(), {"user_id": "U151"}, "income", period=period)
            client.assert_not_called()
            self.assertEqual(default["provider"], "builtin_analytics_engine")
            answer = ai_copilot.handle_ai_chat(Mock(), {"user_id": "U151"}, "income", period=period, openai_opt_in=True)
            client.assert_called_once()
        self.assertIn("August 2026", answer["reply"])
        self.assertEqual(answer["provider"], "builtin_analytics_engine")
        self.assertEqual(gather.call_args.args[1:], ("U151", "INR", period))


if __name__ == "__main__":
    unittest.main()
