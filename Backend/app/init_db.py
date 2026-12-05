
"""
Database Schema Initialization for FinanceIQ.

Creates the application tables independently of ETL.
Optionally seeds development accounts using environment variables.
Preserves existing transaction rows.
"""

import os

from sqlalchemy import text
from .database import engine
from .auth import hash_password


_TEXT = {"character varying", "text", "character"}
_INTEGER = {"smallint", "integer", "bigint"}
_NUMBER = {"numeric", "real", "double precision"} | _INTEGER
_TIMESTAMP = {"timestamp with time zone", "timestamp without time zone"}
_REQUIRED_COLUMNS = {
    "users": {
        "id": _INTEGER, "user_id": _TEXT, "email": _TEXT, "hashed_password": _TEXT,
        "salt": _TEXT, "full_name": _TEXT, "role": _TEXT, "created_at": _TIMESTAMP,
    },
    "goals": {
        "goal_id": _TEXT, "user_id": _TEXT, "name": _TEXT, "target_amount": _NUMBER,
        "current_saved": _NUMBER, "target_date": {"date"}, "initial_monthly_target": _NUMBER,
        "created_at": _TIMESTAMP, "updated_at": _TIMESTAMP,
    },
    "transactions": {
        "transaction_id": _TEXT, "user_id": _TEXT, "date": {"date"},
        "transaction_type": _TEXT, "category": _TEXT, "amount": _NUMBER,
        "payment_mode": _TEXT, "location": _TEXT, "notes": _TEXT,
    },
    "archived_transactions": {
        "transaction_id": _TEXT, "user_id": _TEXT, "record": {"jsonb"},
    },
}


def schema_is_compatible(db):
    # Zero-row subqueries check column access and types without scanning transaction data.
    columns = [
        (f"pg_typeof((SELECT {name} FROM {table} LIMIT 0))::text", allowed)
        for table, required in _REQUIRED_COLUMNS.items()
        for name, allowed in required.items()
    ]
    types = db.execute(text("SELECT " + ", ".join(expr for expr, _ in columns))).one()
    return all(actual in allowed for actual, (_, allowed) in zip(types, columns))


def init_database():
    print("Connecting to PostgreSQL to initialize FinanceIQ tables...")

    with engine.begin() as connection:

        # 1. Create users table
        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS users (
                id SERIAL PRIMARY KEY,
                user_id VARCHAR(50) UNIQUE NOT NULL,
                email VARCHAR(255) UNIQUE NOT NULL,
                hashed_password VARCHAR(255) NOT NULL,
                salt VARCHAR(64) NOT NULL,
                full_name VARCHAR(100),
                currency VARCHAR(10) DEFAULT 'INR',
                role VARCHAR(20) DEFAULT 'user',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        connection.execute(text("""
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'user';
        """))

        print("Users table verified/created.")

        # 2. Create goals table
        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS goals (
                id SERIAL PRIMARY KEY,
                goal_id VARCHAR(50) UNIQUE NOT NULL,
                user_id VARCHAR(50) NOT NULL,
                name VARCHAR(150) NOT NULL,
                target_amount NUMERIC(12, 2) NOT NULL,
                current_saved NUMERIC(12, 2) DEFAULT 0.0,
                target_date DATE NOT NULL,
                initial_monthly_target NUMERIC(12, 2),
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
            );
        """))

        print("Goals table verified/created.")
        connection.execute(text("""
            DO $$
            BEGIN
                IF NOT EXISTS (
                    SELECT 1 FROM pg_constraint
                    WHERE conname = 'goals_owner_fk' AND conrelid = 'goals'::regclass
                ) THEN
                    ALTER TABLE goals ADD CONSTRAINT goals_owner_fk
                        FOREIGN KEY (user_id) REFERENCES users (user_id) NOT VALID;
                END IF;
            END $$;
        """))

        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS transactions (
                transaction_id VARCHAR(50) PRIMARY KEY,
                user_id VARCHAR(50),
                date DATE,
                transaction_type VARCHAR(20),
                category VARCHAR(100),
                amount NUMERIC,
                payment_mode VARCHAR(50),
                location VARCHAR(100),
                notes TEXT
            );
        """))

        connection.execute(text("""
            CREATE TABLE IF NOT EXISTS archived_transactions (
                transaction_id VARCHAR(50) PRIMARY KEY,
                user_id VARCHAR(50) NOT NULL REFERENCES users (user_id),
                record JSONB NOT NULL,
                archived_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        """))

    # Commit schema creation before optional development account seeding.
    with engine.begin() as connection:
        account_configs = [
            {
                "user_id": "ADMIN01",
                "email_key": "FINANCEIQ_ADMIN_EMAIL",
                "password_key": "FINANCEIQ_ADMIN_PASSWORD",
                "full_name": "System Administrator",
                "role": "admin"
            },
            {
                "user_id": "U036",
                "email_key": "FINANCEIQ_DEMO_EMAIL",
                "password_key": "FINANCEIQ_DEMO_PASSWORD",
                "full_name": "Alex Turner",
                "role": "user"
            },
            {
                "user_id": "U077",
                "email_key": "FINANCEIQ_ALEX_EMAIL",
                "password_key": "FINANCEIQ_ALEX_PASSWORD",
                "full_name": "Sarah Jenkins",
                "role": "user"
            },
            {
                "user_id": "U001",
                "email_key": "FINANCEIQ_JORDAN_EMAIL",
                "password_key": "FINANCEIQ_JORDAN_PASSWORD",
                "full_name": "Jordan Lee",
                "role": "user"
            }
        ]

        for config in account_configs:
            email = os.getenv(config["email_key"], "").strip()
            password = os.getenv(config["password_key"], "")

            # Skip accounts that have not been configured
            if not email and not password:
                continue

            # Do not create partially configured accounts
            if not email or not password:
                print(
                    f"Skipping account: configure both "
                    f"{config['email_key']} and {config['password_key']}."
                )
                continue

            existing = connection.execute(
                text("SELECT id FROM users WHERE email = :email"),
                {"email": email}
            ).fetchone()

            if existing:
                print(f"Account {email} already exists. No changes made.")
                continue

            pwd_hash, salt = hash_password(password)

            connection.execute(
                text("""
                    INSERT INTO users (
                        user_id, email, hashed_password,
                        salt, full_name, role
                    )
                    VALUES (
                        :user_id, :email, :hashed_password,
                        :salt, :full_name, :role
                    )
                    ON CONFLICT (email) DO NOTHING;
                """),
                {
                    "user_id": config["user_id"],
                    "email": email,
                    "hashed_password": pwd_hash,
                    "salt": salt,
                    "full_name": config["full_name"],
                    "role": config["role"],
                }
            )

            print(f"Configured account created: {email}")

if __name__ == "__main__":
    init_database()
