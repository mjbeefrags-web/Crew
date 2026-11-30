"""Create or reset an administrator account.

Usage:
    python -m app.create_admin --email admin@crewww.local
    docker compose exec api python -m app.create_admin --email ...

Password is NEVER accepted on the command line (no process-arg exposure). It is
prompted interactively with hidden input + confirmation; never echoed; never
printed; hash not shown. Minimum 12 characters. Non-interactive bootstrap is
intentionally not provided to avoid secrets in argv/env logs. Re-running for an
existing account requires explicit ``--force`` (resets password + role in place;
no accidental promotion/demotion). Safe Owner bootstrap: ``--role owner``.
"""

from __future__ import annotations

import argparse
import asyncio
import getpass
import sys

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import get_settings
from app.core.rbac import Role, normalize_role
from app.core.security import hash_password
from app.models import User


def _prompt_password() -> str:
    first = getpass.getpass("Admin password (min 12 characters): ")
    second = getpass.getpass("Confirm password: ")
    if first != second:
        raise SystemExit("Passwords do not match.")
    return first


async def create_admin(
    *,
    email: str,
    password: str,
    first_name: str = "Store",
    last_name: str = "Administrator",
    force: bool = False,
    role: str | None = None,
) -> tuple[str, bool]:
    """Create (or force-reset) an admin. Returns (email, created)."""
    email = email.strip().lower()
    if len(password) < 12:
        raise SystemExit("Password must be at least 12 characters.")
    if "@" not in email:
        raise SystemExit("A valid email address is required.")

    settings = get_settings()
    engine = create_async_engine(settings.database_url)
    sessions = async_sessionmaker(engine, expire_on_commit=False)
    try:
        async with sessions() as session:
            user = await session.scalar(select(User).where(User.email == email))
            created = user is None
            if user is None:
                session.add(
                    User(
                        email=email,
                        password_hash=hash_password(password),
                        first_name=first_name,
                        last_name=last_name,
                        role=normalize_role(role or "admin"),
                        is_active=True,
                        email_verified=True,
                    )
                )
            else:
                if not force:
                    raise SystemExit(
                        f"{email} already exists. Re-run with --force to reset its password."
                    )
                user.password_hash = hash_password(password)
                if role:
                    new_role = normalize_role(role)
                    # Never leave zero active owners (last-owner invariant).
                    if (
                        normalize_role(user.role) == Role.OWNER.value
                        and new_role != Role.OWNER.value
                    ):
                        owners = (
                            await session.scalars(
                                select(User).where(
                                    User.role == Role.OWNER.value, User.is_active.is_(True)
                                )
                            )
                        ).all()
                        if len(owners) == 1:
                            raise SystemExit("Refusing to demote the final active Owner.")
                    user.role = new_role
                user.is_active = True
                user.email_verified = True
                user.first_name = first_name
                user.last_name = last_name
            await session.commit()
    finally:
        await engine.dispose()
    return email, created


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Create a Crewww administrator account.")
    parser.add_argument("--email", required=True, help="Admin email address")
    parser.add_argument("--first-name", default="Store")
    parser.add_argument("--last-name", default="Administrator")
    parser.add_argument(
        "--force",
        action="store_true",
        help="Reset password; role changes only if --role passed",
    )
    parser.add_argument(
        "--role",
        default=None,
        choices=["owner", "administrator", "admin", "operations", "content_manager", "support"],
        help="Safe bootstrap role. Use owner for the initial Owner.",
    )
    args = parser.parse_args(argv)

    password = _prompt_password()
    email, created = asyncio.run(
        create_admin(
            email=args.email,
            password=password,
            first_name=args.first_name,
            last_name=args.last_name,
            force=args.force,
            role=args.role,
        )
    )
    action = "Created" if created else "Updated"
    print(f"{action} admin: {email}")
    print("Sign in at /login, then open /admin.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
