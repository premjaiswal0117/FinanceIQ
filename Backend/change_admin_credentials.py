"""Interactively change the existing local FinanceIQ administrator login."""

import re
import sys
from getpass import getpass
from pathlib import Path
from tempfile import NamedTemporaryFile

from sqlalchemy import text


def update_env(content, values):
    newline = b"\r\n" if b"\r\n" in content else b"\n"
    for key, value in values.items():
        assignment = f"{key}={value}".encode("utf-8")
        pattern = rb"(?m)^[ \t]*" + key.encode() + rb"[ \t]*=[^\r\n]*"
        content, count = re.subn(pattern, lambda _: assignment, content)
        if not count:
            if content and not content.endswith(b"\n"):
                content += newline
            content += assignment + newline
    return content


def write_env(path, content):
    with NamedTemporaryFile(dir=path.parent, delete=False) as stream:
        temp = Path(stream.name)
        stream.write(content)
    try:
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def main():
    if not sys.stdin.isatty():
        raise SystemExit("Run this command directly in an interactive terminal so password entry stays hidden.")

    from .app.auth import hash_password
    from .app.database import engine

    if engine.url.host not in {"localhost", "127.0.0.1", "::1"} or engine.url.database != "financeiq":
        raise SystemExit("This command only changes the local FinanceIQ database.")

    email = input("New administrator email: ").strip().lower()
    if len(email) > 255 or not re.fullmatch(r"[^@\s=\"']+@[^@\s=\"']+\.[^@\s=\"']+", email):
        raise SystemExit("Enter a valid email address.")
    password = getpass("New administrator password (at least 12 characters): ")
    if len(password) < 12:
        raise SystemExit("Choose a password with at least 12 characters.")
    if password != password.strip().strip('"').strip("'"):
        raise SystemExit("Choose a password without leading or trailing whitespace or quotes.")
    if password != getpass("Confirm new password: "):
        raise SystemExit("Passwords did not match. No changes were made.")

    env_path = Path(__file__).resolve().parents[1] / ".env"
    original = env_path.read_bytes()
    updated = update_env(original, {"FINANCEIQ_ADMIN_EMAIL": email, "FINANCEIQ_ADMIN_PASSWORD": password})
    digest, salt = hash_password(password)
    env_changed = False
    try:
        with engine.begin() as db:
            db.execute(text("SELECT pg_advisory_xact_lock(57163, 1)"))
            admins = db.execute(text("SELECT id FROM users WHERE role = 'admin' FOR UPDATE")).scalars().all()
            if len(admins) != 1:
                raise SystemExit("Expected exactly one local administrator. No changes were made.")
            admin_id = admins[0]
            occupied = db.execute(text("SELECT 1 FROM users WHERE LOWER(email) = :email AND id <> :id"),
                                  {"email": email, "id": admin_id}).first()
            if occupied:
                raise SystemExit("That email belongs to another account. No changes were made.")
            db.execute(text("UPDATE users SET email = :email, hashed_password = :digest, salt = :salt WHERE id = :id"),
                       {"email": email, "digest": digest, "salt": salt, "id": admin_id})
            write_env(env_path, updated)
            env_changed = True
    except Exception:
        if env_changed:
            write_env(env_path, original)
        raise SystemExit("The update could not be completed. Check that local PostgreSQL is running.") from None

    print("Administrator email and password updated. Sign in again with your new credentials.")


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        raise SystemExit("\nCredential change cancelled.") from None
