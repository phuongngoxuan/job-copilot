#!/usr/bin/env python3
"""Stop hook: không cho Claude kết thúc khi code đang đỏ.

Khi Claude định dừng mà working tree có thay đổi trong backend/ hoặc frontend/,
chạy các check nhanh. Nếu fail → exit 2: Claude bị yêu cầu làm tiếp và nhận log lỗi.
`stop_hook_active` = true nghĩa là Claude đã bị chặn một lần rồi → cho dừng để tránh
vòng lặp vô hạn; lúc đó Claude phải làm theo quy trình BLOCKED trong CLAUDE.md.

Tắt tạm (khi chỉ trao đổi, không code): khởi động claude với JC_SKIP_STOP_GATE=1.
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



def run(cmd: list[str], cwd: Path, timeout: int = 400) -> tuple[bool, str]:
    try:
        res = subprocess.run(cmd, cwd=cwd, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout)
    except subprocess.TimeoutExpired:
        return False, f"TIMEOUT: {' '.join(cmd)}"
    return res.returncode == 0, (res.stdout + res.stderr)[-2500:]


def changed_files(root: Path) -> list[str]:
    out = subprocess.run(["git", "status", "--porcelain"], cwd=root, capture_output=True, text=True).stdout
    files = [line[3:].strip() for line in out.splitlines() if line.strip()]
    # Thêm file đã commit trên branch nhưng chưa merge vào main
    diff = subprocess.run(["git", "diff", "--name-only", "main...HEAD"], cwd=root, capture_output=True, text=True).stdout
    return files + [f for f in diff.splitlines() if f.strip()]


def main() -> int:
    data = json.load(sys.stdin)
    if data.get("stop_hook_active") or os.environ.get("JC_SKIP_STOP_GATE") == "1":
        return 0

    root = Path(os.environ.get("CLAUDE_PROJECT_DIR", os.getcwd())).resolve()
    files = changed_files(root)
    checks: list[tuple[str, list[str], Path]] = []

    uv, npm = shutil.which("uv"), shutil.which("npm")
    if uv and any(f.startswith("backend/") for f in files) and (root / "backend/pyproject.toml").exists():
        b = root / "backend"
        checks += [
            ("ruff", [uv, "run", "ruff", "check", "."], b),
            ("mypy", [uv, "run", "mypy", "app"], b),
            ("pytest", [uv, "run", "pytest", "-q", "-x"], b),
        ]
    if npm and any(f.startswith("frontend/") for f in files) and (root / "frontend/node_modules").exists():
        f = root / "frontend"
        checks += [
            ("typecheck", [npm, "run", "typecheck"], f),
            ("lint", [npm, "run", "lint"], f),
            ("vitest", [npm, "run", "test", "--", "--run"], f),
        ]

    failures = []
    for name, cmd, cwd in checks:
        ok, out = run(cmd, cwd)
        if not ok:
            failures.append(f"### {name} FAIL\n{out}")

    if failures:
        print(
            "Chưa được kết thúc: có check đang fail. Sửa nguyên nhân gốc (tối đa 3 lần/lỗi), "
            "hoặc làm theo quy trình BLOCKED trong CLAUDE.md.\n\n" + "\n\n".join(failures),
            file=sys.stderr,
        )
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
