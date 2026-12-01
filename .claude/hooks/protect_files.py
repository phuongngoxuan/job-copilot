#!/usr/bin/env python3
"""PreToolUse (Edit/Write): bảo vệ file quan trọng.

- DENY: secret và "luật chơi" của agent (.claude/, workflows, CLAUDE.md) — agent không được
  tự nới lỏng hàng rào của chính nó.
- ASK: file human-owned (người dùng tự viết để học). Trong vòng lặp tự động (claude -p)
  "ask" = không ai trả lời = không được sửa.

Muốn tự sửa các file này cùng Claude: khởi động `claude` với biến môi trường
JC_ALLOW_GUARDED=1. Agent không tự đặt được biến này cho process của hook.
"""

import json
import os
import sys
from pathlib import Path

# Windows mặc định dùng cp1252 cho stdout/stderr → lỗi khi in tiếng Việt.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")


DENY_PREFIXES = (".claude/", ".github/workflows/")
DENY_EXACT = ("CLAUDE.md", ".pre-commit-config.yaml")
ASK_PREFIXES = (
    "backend/app/services/scoring.py",
    "backend/app/ai/retrieval.py",
    "backend/evals/dataset/",
    "docs/interview/",
)


def decide(decision: str, reason: str) -> None:
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": decision,
                    "permissionDecisionReason": reason,
                }
            },
            ensure_ascii=False,
        )
    )


def main() -> int:
    data = json.load(sys.stdin)
    raw = data.get("tool_input", {}).get("file_path") or data.get("tool_input", {}).get("notebook_path") or ""
    if not raw:
        return 0

    root = Path(os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd())).resolve()
    try:
        rel = Path(raw).resolve().relative_to(root).as_posix()
    except ValueError:
        decide("deny", f"File nằm ngoài repo: {raw}")
        return 0

    name = Path(rel).name
    if name.startswith(".env") and name != ".env.example" or name == "token.json":
        decide("deny", "Không được đọc/ghi file chứa secret.")
        return 0

    if os.environ.get("JC_ALLOW_GUARDED") == "1":
        return 0

    if rel in DENY_EXACT or rel.startswith(DENY_PREFIXES):
        decide("deny", f"{rel} là file của người (luật chơi/CI). Ghi đề xuất vào PR mục 'Đề xuất cho người'.")
        return 0

    if rel.startswith(ASK_PREFIXES):
        decide("ask", f"{rel} là file human-owned (người dùng tự viết để học). Cần người dùng đồng ý.")
        return 0

    return 0


if __name__ == "__main__":
    sys.exit(main())
