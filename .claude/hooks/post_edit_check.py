#!/usr/bin/env python3
"""PostToolUse (Edit/Write): format + lint NGAY file vừa sửa.

Bắt lỗi sớm nhất có thể: Claude nhận lỗi lint ngay sau mỗi lần sửa file,
thay vì phát hiện ở cuối task hoặc trên CI.
Exit 2 = gửi stderr cho Claude để nó sửa (file đã được ghi rồi, không rollback).
"""

import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

# Windows mặc định dùng cp1252 cho stdout/stderr → lỗi khi in tiếng Việt.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")



def run(cmd: list[str], cwd: Path) -> subprocess.CompletedProcess[str]:
    return subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=110)


def main() -> int:
    data = json.load(sys.stdin)
    raw = data.get("tool_input", {}).get("file_path", "")
    if not raw:
        return 0

    root = Path(os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd())).resolve()
    path = Path(raw).resolve()
    try:
        rel = path.relative_to(root).as_posix()
    except ValueError:
        return 0

    if rel.startswith("backend/") and path.suffix == ".py":
        uv = shutil.which("uv")
        backend = root / "backend"
        if not uv or not (backend / "pyproject.toml").exists():
            return 0
        run([uv, "run", "ruff", "format", str(path)], backend)
        run([uv, "run", "ruff", "check", "--fix", str(path)], backend)
        res = run([uv, "run", "ruff", "check", str(path)], backend)
        if res.returncode != 0:
            print(f"ruff còn lỗi trong {rel} — sửa trước khi làm tiếp:\n{res.stdout[-3000:]}", file=sys.stderr)
            return 2

    elif rel.startswith("frontend/") and path.suffix in (".ts", ".tsx"):
        npx = shutil.which("npx")
        frontend = root / "frontend"
        if not npx or not (frontend / "node_modules").exists():
            return 0
        res = run([npx, "eslint", "--fix", str(path)], frontend)
        if res.returncode != 0:
            print(f"eslint còn lỗi trong {rel} — sửa trước khi làm tiếp:\n{(res.stdout + res.stderr)[-3000:]}", file=sys.stderr)
            return 2

    return 0


if __name__ == "__main__":
    sys.exit(main())
