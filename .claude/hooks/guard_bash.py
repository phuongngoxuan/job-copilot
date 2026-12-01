#!/usr/bin/env python3
"""PreToolUse (Bash): chặn lệnh nguy hiểm.

Lớp phòng thủ thứ 2 sau `permissions.deny` trong settings.json — deny theo tiền tố
có thể bị lách bằng biến thể (vd. `git -C . push --force`), nên ở đây dùng regex.
Exit 2 = chặn lệnh; nội dung stderr được gửi lại cho Claude để nó biết vì sao.
"""

import json
import re
import subprocess
import sys

# Windows mặc định dùng cp1252 cho stdout/stderr → lỗi khi in tiếng Việt.
sys.stdout.reconfigure(encoding="utf-8")
sys.stderr.reconfigure(encoding="utf-8")


RULES: list[tuple[str, str]] = [
    (r"\bgit\b.*\bpush\b.*(\s--force(-with-lease)?\b|\s-f\b)", "Không được force push."),
    (r"\bgit\b.*\bpush\b.*(\s|:)(main|master)(\s|$)", "Không push lên main. Mở PR từ branch feat/ hoặc fix/."),
    (r"\bgit\b.*\breset\s+--hard\b", "Không dùng git reset --hard. Dùng git revert hoặc tạo branch mới."),
    (r"\bgit\b.*\bclean\s+-[a-zA-Z]*f", "Không dùng git clean -f."),
    (r"\bgit\b.*\b(checkout|restore)\s+(--\s+)?\.\s*$", "Không huỷ toàn bộ thay đổi trong working tree."),
    (r"--no-verify\b", "Không bỏ qua git hooks (--no-verify)."),
    (r"\bgh\s+pr\s+merge\b", "Agent không tự merge. GitHub auto-merge sẽ merge khi CI + AI review pass."),
    (r"\bgh\s+repo\s+(delete|edit|rename)\b", "Không thay đổi cấu hình repo."),
    (r"\bgh\s+api\b.*(-X|--method)\s*(DELETE|PUT|PATCH)", "Không gọi GitHub API dạng ghi/xoá."),
    (r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*\s+(/|~|\*|\.\s*$|\.\.)", "Lệnh xoá quá rộng."),
    (r"(curl|wget|iwr|Invoke-WebRequest)\b[^|]*\|\s*(sh|bash|python|iex|pwsh)", "Không chạy script tải từ internet."),
    (r"\b(cat|type|less|more|head|tail|Get-Content|gc)\b[^|;&]*\.env(\s|$|\.local|\.prod)", "Không đọc file .env."),
    (r"\bprintenv\b|\benv\s*$|\bGet-ChildItem\s+env:", "Không in toàn bộ biến môi trường (có thể lộ secret)."),
    (r"\bDROP\s+(DATABASE|SCHEMA)\b", "Không xoá database/schema."),
    (r"alembic\s+downgrade\s+base", "Không downgrade toàn bộ migration."),
]


def current_branch() -> str:
    try:
        return subprocess.run(
            ["git", "branch", "--show-current"], capture_output=True, text=True, timeout=5
        ).stdout.strip()
    except Exception:
        return ""


def main() -> int:
    data = json.load(sys.stdin)
    cmd: str = data.get("tool_input", {}).get("command", "")

    for pattern, reason in RULES:
        if re.search(pattern, cmd, flags=re.IGNORECASE):
            print(f"BỊ CHẶN bởi guard_bash: {reason}\nLệnh: {cmd}", file=sys.stderr)
            return 2

    # `git push` trần khi đang đứng ở main cũng là push lên main.
    if re.search(r"\bgit\b.*\bpush\b", cmd) and current_branch() in ("main", "master"):
        print("BỊ CHẶN: đang ở main. Tạo branch feat/T-xxx-... trước khi push.", file=sys.stderr)
        return 2

    # `git commit` khi đang ở main → bắt tạo branch.
    if re.search(r"\bgit\b.*\bcommit\b", cmd) and current_branch() in ("main", "master"):
        print("BỊ CHẶN: không commit trực tiếp trên main. Chạy `git switch -c feat/T-xxx-slug`.", file=sys.stderr)
        return 2

    return 0


if __name__ == "__main__":
    sys.exit(main())
