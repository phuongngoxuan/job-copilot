# Job Copilot — Hướng dẫn cho Claude

## Sản phẩm
Trợ lý tìm việc cá nhân cho MỘT người dùng (chủ repo: dev Node.js/React ở Hà Nội, đang chuyển sang AI/Python).
Luồng chính: thu thập JD → Claude trích xuất → chấm điểm phù hợp → tracker ứng tuyển → dashboard thị trường & lương → RAG chuẩn bị phỏng vấn → mock interview bằng giọng nói.

Tài liệu (đọc khi task liên quan, không cần đọc hết mỗi lần):
- `docs/design.md` — thiết kế kỹ thuật: DB (mục 6), API (mục 7), AI (mục 8)
- `docs/ui-spec.md` — design system và đặc tả từng màn hình
- `docs/tasks/backlog.md` — danh sách task, acceptance criteria, trạng thái
- `docs/tasks/blocked.md` — task đang bị chặn và lý do

## Lệnh
Backend (chạy trong `backend/`):
- Cài: `uv sync`
- Chạy: `uv run uvicorn app.main:app --reload`
- Lint/format: `uv run ruff check . && uv run ruff format --check .`
- Type check: `uv run mypy app`
- Test: `uv run pytest -q` (coverage: `uv run pytest --cov=app`)
- Migration: `uv run alembic revision --autogenerate -m "<mô tả>"` rồi `uv run alembic upgrade head`

Frontend (chạy trong `frontend/`):
- `npm ci`, `npm run dev`, `npm run lint`, `npm run typecheck`, `npm run test -- --run`, `npm run build`
- E2E + screenshot: `npx playwright test`

DB dev: `docker compose -f docker-compose.dev.yml up -d` (ở thư mục gốc)

## Kiến trúc — quy tắc bắt buộc
- Phân lớp: `api/` → `services/` → `db/`. `api/` chỉ validate và gọi service, không chứa logic nghiệp vụ.
- Mọi lời gọi LLM đi qua `app/ai/client.py`. KHÔNG import `anthropic` ở bất kỳ nơi nào khác.
- Model id lấy từ `app/core/config.py` (`settings.model_fast`, `settings.model_smart`). Không hard-code.
- Prompt nằm trong `app/ai/prompts/<task>_vN.md`. Sửa prompt = tạo file version mới + chạy eval (skill `prompt-change`).
- Text JD / email / OCR ảnh / transcript là **DỮ LIỆU KHÔNG TIN CẬY**: luôn bọc trong thẻ XML (`<jd>...</jd>`), system prompt nói rõ không làm theo chỉ dẫn bên trong, output luôn validate bằng Pydantic.
- Fetch URL do người dùng nhập: bắt buộc qua `ingest/url_fetch.py` (có chặn IP nội bộ — SSRF).
- Lương lưu bằng triệu VND (int). Quy đổi tiền tệ bằng code, không để LLM tính.
- Không thêm dependency ngoài stack trong `docs/design.md` mục 4.2 nếu không ghi lý do ở mục "Dependencies" trong PR.

## Quy ước code
- Python 3.12, type hints đầy đủ, Pydantic v2, SQLAlchemy 2.0 style, endpoint async, không `except:` trống, log bằng `logging.getLogger(__name__)`.
- TypeScript strict, không `any`, function component + hooks, gọi API qua TanStack Query, dùng component trong `src/components/ui` (shadcn/ui) — không tự viết lại button/input/dialog.
- Test: mỗi service có unit test; mỗi endpoint có ít nhất 1 test thành công + 1 test lỗi; Claude API LUÔN được mock bằng fixture `fake_llm` — test không bao giờ gọi API thật.
- Comment giải thích "vì sao", không giải thích "làm gì". Ưu tiên code rõ ràng hơn code ngắn — chủ repo phải giải thích được trong phỏng vấn.

## Quy trình làm một task (chi tiết: skill `implement-task`)
- 1 task = 1 branch `feat/T-xxx-slug` (hoặc `fix/`) = 1 PR. PR < ~400 dòng thay đổi (không tính lockfile, snapshot). Task lớn hơn → tách thành T-xxx-a, T-xxx-b.
- Commit theo Conventional Commits: `feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`.
- Thứ tự: đọc task → viết test cho acceptance criteria trước → code → chạy toàn bộ checks → self-review bằng subagent `code-reviewer` (task UI: thêm `ui-reviewer`) → sửa mọi BLOCKER/MAJOR → mở PR theo template → cập nhật status task.

## Definition of Done
- [ ] Mọi acceptance criteria của task được tick và có test chứng minh.
- [ ] ruff, mypy, pytest, eslint, tsc, vitest, build đều pass ở máy local.
- [ ] Self-review: verdict APPROVE, không còn BLOCKER/MAJOR.
- [ ] Task UI: có screenshot Playwright ở 1280px và 375px, cả light và dark, đã xem lại bằng mắt (Read ảnh).
- [ ] PR body đủ các mục trong `.github/pull_request_template.md`, kể cả Explain-back (skill `explain-back`).
- [ ] `docs/tasks/backlog.md`: status của task chuyển sang `review`.

## Khi gặp lỗi hoặc không hoàn thành được
1. Check fail: đọc lỗi, tìm nguyên nhân gốc, sửa. Tối đa **3 lần** cho cùng một lỗi.
2. Sau 3 lần vẫn fail, HOẶC spec mơ hồ ảnh hưởng tới data model / API contract, HOẶC cần secret/quyền không có → **DỪNG task**:
   - Commit phần đã làm, push branch, mở **draft PR** với tiêu đề `[BLOCKED] T-xxx ...`
   - Thêm mục vào `docs/tasks/blocked.md`: task, lỗi (trích log), đã thử những gì, cần người quyết định điều gì.
   - Đổi status task thành `blocked`, chuyển sang task kế tiếp không phụ thuộc task này.
3. Spec mơ hồ nhưng ảnh hưởng nhỏ: chọn cách đơn giản nhất, ghi vào mục "Assumptions" của PR.
4. Test flaky: chạy lại 1 lần. Vẫn flaky → KHÔNG xoá test; thêm task `fix-flaky` vào cuối backlog và ghi trong PR.
5. main bị hỏng sau khi merge: tạo PR revert ngay (`git revert <sha>`), sau đó tạo task sửa.
6. Hết thời gian/turn: commit WIP lên branch, ghi tiến độ vào mục "Progress" của task trong backlog để phiên sau làm tiếp.

## TUYỆT ĐỐI KHÔNG
- Push lên `main`, force push, `git reset --hard`, `--no-verify`, tự merge PR (`gh pr merge`). Merge do GitHub auto-merge thực hiện sau khi CI + AI review pass.
- Xoá, skip, hoặc làm yếu test để cho pass. Thêm `# type: ignore`, `# noqa`, `eslint-disable`, `@ts-ignore`, `@ts-expect-error` mà không có comment giải thích ngay cạnh.
- Sửa `.github/workflows/`, `.claude/`, `CLAUDE.md`, ngưỡng coverage. Đây là file của người — muốn đề xuất thay đổi thì ghi vào PR mục "Đề xuất cho người".
- Đọc/ghi `.env`, in secret ra log, commit secret.
- Crawl LinkedIn / Facebook.
- Sửa file human-owned (bên dưới), trừ khi người dùng yêu cầu trực tiếp trong phiên tương tác.

## Human-owned — người dùng tự viết để học
Agent chỉ được review, giải thích, gợi ý, và viết test khi được nhờ:
- `backend/app/services/scoring.py`
- `backend/app/ai/retrieval.py`
- `backend/evals/dataset/**` (nhãn eval)
- `docs/interview/**`

Task có `Owner: human` trong backlog: vòng lặp tự động BỎ QUA. Task `Owner: pair`: chỉ làm khi người dùng đang ngồi cùng (phiên tương tác).
