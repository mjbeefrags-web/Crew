"""Set up the three owners of CREW and retire the old admin account.

Usage (run it yourself against the database you mean; nothing runs on deploy):

    python -m app.crew_admins \\
        --youssef youssef@example.com --mohamed mohamed@example.com \\
        --islam islam@example.com --retire old-admin@example.com

Each owner's password is typed at a hidden prompt (12+ characters), so no
password is ever in the command, the shell history or a log. The old admin
is not deleted: it is switched off and demoted, so its audit history stays
readable and it can be switched back on if that was a mistake.
"""

from __future__ import annotations

import argparse
import asyncio
import getpass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import get_settings
from app.create_admin import create_admin
from app.models import User

OWNERS = ("youssef", "mohamed", "islam")


async def retire(email: str) -> bool:
    engine = create_async_engine(get_settings().database_url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as session:
            user = await session.scalar(select(User).where(User.email == email.strip().lower()))
            if user is None:
                return False
            user.is_active = False
            user.role = "customer"
            await session.commit()
            return True
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    for name in OWNERS:
        parser.add_argument(f"--{name}", required=True, metavar="EMAIL")
    parser.add_argument("--retire", metavar="EMAIL", help="old admin to switch off")
    args = parser.parse_args()
    for name in OWNERS:
        email = getattr(args, name)
        first = getpass.getpass(f"Password for {name} (min 12 characters): ")
        if first != getpass.getpass("Confirm: "):
            raise SystemExit("Passwords do not match.")
        address, created = asyncio.run(
            create_admin(
                email=email,
                password=first,
                first_name=name.capitalize(),
                last_name="CREW",
                role="owner",
                force=True,
            )
        )
        print(f"{name}: {'created' if created else 'updated'} as owner ({address})")
    if args.retire:
        done = asyncio.run(retire(args.retire))
        print(f"old admin {'switched off' if done else 'not found'}: {args.retire}")


if __name__ == "__main__":
    main()
