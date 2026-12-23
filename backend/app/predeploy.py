"""Railway pre-deploy step (see backend/railway.json).

Runs inside the new API image, on Railway's private network, before the new
version takes traffic:

1. ``alembic upgrade head`` brings the schema up to date.
2. ``app.seed`` adds catalogue products the database does not have yet.
   Existing products, prices and stock are the owner's and are never touched,
   so a change made in the console survives every deploy.

If either step fails the deploy stops and the previous version keeps serving.
"""

from __future__ import annotations

import asyncio
import subprocess
import sys

from app.seed import seed


def main() -> None:
    subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
    asyncio.run(seed())


if __name__ == "__main__":
    main()
