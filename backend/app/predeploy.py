"""Railway pre-deploy step (see backend/railway.json).

Runs inside the new API image, on Railway's private network, before the new
version takes traffic:

1. ``alembic upgrade head`` brings the schema up to date.
2. ``app.seed`` syncs the catalogue with the code: missing products and
   variants are added, existing ones get their names, copy, images, currency
   and prices from ``app/seed.py``. Orders, customers and stock already sold
   are never touched.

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
