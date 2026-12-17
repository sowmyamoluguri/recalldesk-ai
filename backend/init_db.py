"""Standalone database initialization and demo seeding CLI script."""

from __future__ import annotations

import argparse
import asyncio
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from app.database import AsyncSessionLocal, init_db
from app.seed import seed_demo_data


async def main(sync_hindsight: bool) -> None:
    await init_db()
    async with AsyncSessionLocal() as db:
        result = await seed_demo_data(db, sync_to_hindsight=sync_hindsight)
        print(f"Database initialized. Seed result: {result}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Initialize RecallDesk SQLite DB and seed demo data.")
    parser.add_argument(
        "--sync-hindsight",
        action="store_true",
        help="Also push seeded demo customer facts into Hindsight memory banks.",
    )
    args = parser.parse_args()
    asyncio.run(main(sync_hindsight=args.sync_hindsight))
