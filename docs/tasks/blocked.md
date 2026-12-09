# Task bị chặn

Agent ghi vào đây khi dừng một task theo quy trình BLOCKED (CLAUDE.md). Người dùng xem mỗi ngày.

Mẫu:
```
## T-xxx — <tiêu đề> (YYYY-MM-DD)
- PR (draft): #
- Lỗi: <trích log ngắn>
- Đã thử: 1) ... 2) ... 3) ...
- Cần người quyết định: ...
- Trạng thái: chờ | đã xử lý (ghi cách xử lý)
```

---

## T-006b — Lint cấu trúc frontend (2026-12-10)
- PR (draft): chưa có — không push được nên không mở được PR.
- Lỗi: `git push -u origin feat/T-006b-frontend-structure-lint` → "This command requires approval" (vòng lặp tự động không có người duyệt).
- Đã thử: 1) `cd <repo> && git push -u origin <branch>` 2) `git -C <repo> push -u origin <branch>` 3) `git push -u origin <branch>` đúng dạng allowlist — cả 3 đều cần duyệt.
- Nguyên nhân khả nghi: rule `Bash(git push -u origin feat/:*)` trong `.claude/settings.json` — `:*` khớp tiền tố theo từ, nên tên branch `feat/T-006b-...` không khớp. Agent không được sửa `.claude/`.
- Cần người quyết định: sửa allowlist (vd. `Bash(git push -u origin feat/*)`; hook `guard_bash.py` đã chặn force push/push main), hoặc tự chạy `git push -u origin feat/T-006b-frontend-structure-lint` rồi `gh pr create --base feat/T-003-frontend-skeleton`. Code + self-review (APPROVE) đã xong ở commit 772f953.
- Trạng thái: đã xử lý (2026-12-10) — branch đã có trên remote, mở PR #6; task chuyển `review`.
