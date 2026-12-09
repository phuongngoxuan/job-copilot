"""Run JD extraction on a text file against the REAL Claude API and print the result as JSON.

Usage (from backend/, needs ANTHROPIC_API_KEY and DATABASE_URL for the cost log):
    uv run python -m app.scripts.try_extract tests/data/jds/en_01_python_backend_usd.txt

Manual tool for eyeballing prompt changes — tests never run it against the API (they inject a fake).
"""

import asyncio
import logging
import sys
from collections.abc import Callable
from pathlib import Path

from app.ai.client import AIClient, get_ai_client
from app.ai.extract import PROMPT_VERSION, extract_job


async def run(path: Path, client_factory: Callable[[], AIClient] = get_ai_client) -> str:
    jd_text = path.read_text(encoding="utf-8")
    extraction = await extract_job(jd_text, client_factory())
    return extraction.model_dump_json(indent=2)


def main(argv: list[str]) -> int:
    if len(argv) != 1:
        sys.stderr.write("usage: python -m app.scripts.try_extract <jd_file.txt>\n")
        return 2
    logging.basicConfig(level=logging.INFO)
    if sys.platform == "win32":
        # psycopg async (used for the ai_calls cost log) can't run on the default Proactor loop.
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
    output = asyncio.run(run(Path(argv[0])))
    # JSON alone on stdout so it stays pipeable (e.g. to jq); the version note goes to stderr.
    sys.stderr.write(f"prompt: {PROMPT_VERSION}\n")
    sys.stdout.write(f"{output}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
