Bạn đang chạy trong vòng lặp tự động (không có người trả lời câu hỏi).

Dùng skill `implement-task` để làm ĐÚNG MỘT task tiếp theo trong `docs/tasks/backlog.md`
(Status: todo, Owner: agent, mọi Deps đã done).

Quy tắc của phiên tự động:
- Không hỏi người dùng. Gặp chỗ cần người quyết định → quy trình BLOCKED trong CLAUDE.md.
- Không sửa file human-owned, không sửa `.claude/`, `.github/workflows/`, `CLAUDE.md`.
- Cần thêm dependency mới ngoài stack → BLOCKED (ghi rõ package và lý do).
- Kết thúc bằng đúng một dòng: `DONE T-xxx PR#n`, `BLOCKED T-xxx PR#n <lý do>`, hoặc `NO_TASKS_LEFT`.
