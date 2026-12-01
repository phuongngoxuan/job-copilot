---
name: implement-task
description: Quy trình chuẩn để làm MỘT task trong docs/tasks/backlog.md từ đầu đến khi mở PR — chọn task, tạo branch, viết test trước, code, chạy checks, self-review bằng subagent, mở PR, cập nhật trạng thái. Dùng mỗi khi bắt đầu một task T-xxx, hoặc khi vòng lặp tự động yêu cầu "làm task tiếp theo".
---

# Làm một task

## 0. Chọn task
- Nếu được chỉ định T-xxx: dùng task đó.
- Nếu không: mở `docs/tasks/backlog.md`, chọn task ĐẦU TIÊN thoả mãn:
  `Status: todo` **và** `Owner: agent` **và** mọi task trong `Deps` đều `done`.
- Không có task nào thoả mãn → in `NO_TASKS_LEFT` và dừng.

## 1. Chuẩn bị
```bash
git switch main && git pull --ff-only
git switch -c feat/T-xxx-<slug-ngắn>
```
Đổi `Status: todo` → `Status: doing` trong backlog (commit cùng PR).

## 2. Hiểu task (≤ 5 phút)
- Đọc mục task: Mục tiêu, Files, Làm, Acceptance, Tests.
- Đọc các phần `docs/design.md` / `docs/ui-spec.md` được trích dẫn.
- Grep code hiện có để tái sử dụng — không viết lại thứ đã có.
- Nếu task quá lớn (> ~400 dòng): tách thành T-xxx-a/b trong backlog, làm phần a.

## 3. Test trước
Viết test cho TỪNG acceptance criteria (đặt tên test gợi nhớ criteria). Chạy → phải FAIL đúng lý do.

## 4. Code
- Theo quy tắc kiến trúc trong CLAUDE.md.
- Hook sẽ tự format + lint sau mỗi lần sửa file; lỗi nào báo về thì sửa ngay.
- Task UI: làm theo skill `ui-work`. Task sửa prompt: theo skill `prompt-change`.

## 5. Chạy toàn bộ checks
```bash
cd backend && uv run ruff check . && uv run ruff format --check . && uv run mypy app && uv run pytest -q
cd frontend && npm run lint && npm run typecheck && npm run test -- --run && npm run build
```
Fail → sửa nguyên nhân gốc. Tối đa 3 lần cho cùng một lỗi, sau đó theo quy trình BLOCKED (CLAUDE.md).

## 6. Self-review (bắt buộc)
- Gọi subagent `code-reviewer`. Task có frontend → gọi thêm `ui-reviewer`.
- Sửa mọi BLOCKER và MAJOR. MINOR: sửa nếu < 10 phút, còn lại ghi vào PR.
- Gọi lại reviewer. Tối đa **2 vòng**. Sau 2 vòng vẫn còn BLOCKER → quy trình BLOCKED.

## 7. Explain-back
Chạy skill `explain-back` để tạo mục giải thích + câu hỏi kiểm tra cho người dùng.

## 8. Commit, push, PR
```bash
git add -A
git commit -m "feat(T-xxx): <mô tả ngắn>"
git push -u origin feat/T-xxx-<slug>
gh pr create --title "T-xxx: <tiêu đề task>" --body-file <file body tạm> --label auto-merge
```
Body theo `.github/pull_request_template.md`, điền đủ mọi mục. Đổi status task → `review` (BLOCKED → `blocked`), commit cùng PR.
KHÔNG merge. GitHub sẽ chạy CI + AI review và tự merge nếu pass.

## 9. Theo dõi CI (tối đa 15 phút)
`gh pr checks <số PR> --watch`. CI fail → đọc log (`gh run view --log-failed`), sửa trên cùng branch, push lại. Áp dụng giới hạn 3 lần.

## 10. Kết thúc — in đúng MỘT dòng cuối cùng
- `DONE T-xxx PR#<số>`
- `BLOCKED T-xxx PR#<số> <lý do ngắn>`
- `NO_TASKS_LEFT`
