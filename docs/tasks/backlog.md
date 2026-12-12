# Backlog — Job Copilot

> Đây là **kế hoạch thực thi** cho agent và người. Agent làm theo skill `implement-task`.
> Thiết kế kỹ thuật: `docs/design.md` (DB mục 6, API mục 7, AI mục 8). UI: `docs/ui-spec.md`.

## Cách đọc
- **Status:** `todo` → `doing` → `review` (đã mở PR) → `done` (đã merge) · `blocked`
- **Owner:** `agent` (vòng lặp tự động làm) · `human` (bạn tự làm để học — agent bỏ qua) · `pair` (làm cùng nhau trong phiên tương tác)
- **Size:** S (≤ 1 phiên agent) · M (1–2 phiên) · L (nên tách)
- Agent chọn task `todo` + `agent` đầu tiên có mọi Deps `done`. Thứ tự trong file = thứ tự ưu tiên.
- Mỗi task có **Acceptance** (điều kiện nghiệm thu) — mỗi dòng phải có test hoặc screenshot chứng minh.
- Agent cập nhật `Status` trong PR của chính task đó. Người cập nhật `done` khi PR merge (hoặc agent ở task kế tiếp).

---

## SPRINT P — Lập kế hoạch (01/12 – 01/12/2026)

### P-01 · Định hướng sản phẩm & plan đầu tiên
- **Status:** done · **Owner:** pair · **Deps:** — · **Size:** S
- **Làm:** chọn sản phẩm Job Copilot; thiết kế kiến trúc, DB, API, phần AI (structured output, RAG lai, eval), voice và RAG đa phương thức.
- **Kết quả:** `docs/design.md`

### P-02 · Review plan & plan hiện hành
- **Status:** done · **Owner:** pair · **Deps:** P-01 · **Size:** S
- **Làm:** review thẳng thắn (kỹ năng, domain AI, lương, dùng thật, mức production); 12 tiêu chí người dùng U1–U12; learning gates; lộ trình có tìm việc từ tuần 0 và tính lịch Tết.
- **Kết quả:** plan cá nhân (không nằm trong repo)

### P-03 · Hệ thống agent (harness)
- **Status:** done · **Owner:** pair · **Deps:** P-02 · **Size:** M
- **Làm:** CLAUDE.md; `.claude/settings.json` (allow/ask/deny); 4 hook (guard_bash, protect_files, post_edit_check, stop_gate) — đã chạy thử chặn đúng; subagent code-reviewer, ui-reviewer; skill implement-task, prompt-change, ui-work, explain-back; CI, AI review + auto-merge, eval gate; agent-loop.ps1; pre-commit.
- **Kết quả:** `.claude/`, `.github/`, `scripts/`

### P-04 · Spec thực thi + UI + roadmap trực quan
- **Status:** done · **Owner:** pair · **Deps:** P-03 · **Size:** M
- **Làm:** backlog có acceptance criteria; `docs/ui-spec.md` (design tokens, 12 màn hình); bản đồ hành trình và bảng task (nằm ngoài repo, sinh từ backlog này).
- **Kết quả:** `docs/tasks/backlog.md`, `docs/ui-spec.md`

---

## SPRINT 0 — Nền móng (02/12 – 13/12/2026)

### T-000 · Setup môi trường & GitHub
- **Status:** doing · **Owner:** pair · **Deps:** P-04 · **Size:** M
- **Làm:** (chi tiết lệnh trong plan cá nhân, mục 8.4) — Claude làm cùng bạn từng bước:
  1. ✅ Kiểm tra công cụ (02/12): có Python 3.13, Node 24, uv 0.13, Git 2.42, Docker Desktop 24.0, WSL2 + Ubuntu, ảo hoá đang chạy (hypervisor bật). Còn thiếu: GitHub CLI, pre-commit, Claude Code CLI. Lưu ý: ổ C còn ~26 GB (dữ liệu Docker nằm ở ổ C)
  2. `git init`, commit đầu tiên, `pre-commit install`
  3. `gh auth login` → tạo repo public `job-copilot` và push
  4. Secrets: `claude setup-token` → `CLAUDE_CODE_OAUTH_TOKEN`; API key Console (spend limit 10 USD) → `ANTHROPIC_API_KEY`
  5. Tạo 4 labels
  6. Settings web: Allow auto-merge, Auto-delete branches, branch protection cho `main`
  7. Thử hàng rào: yêu cầu agent push main / đọc .env / sửa CLAUDE.md → phải bị chặn
  8. Đo baseline U1: bấm giờ lọc 20 JD bằng tay (3 ngày)
- **Progress (08/12):** ✅ 1, 2, 3, 5, 6 xong (repo public, labels, branch protection, allow auto-merge, pre-commit hook). ⏳ 4 secrets chưa thêm → AI review chưa chạy được; lượt autorun dùng Stacked PR (xem `docs/tasks/autorun-plan.md`). ⏳ 7, 8 do người làm.
- **Acceptance:**
  - [ ] `claude`, `uv`, `node`, `docker`, `gh`, `pre-commit` chạy được
  - [ ] Repo GitHub public có các file trong thư mục này; `pre-commit install` đã chạy
  - [ ] Secrets: `CLAUDE_CODE_OAUTH_TOKEN`, `ANTHROPIC_API_KEY`
  - [ ] Labels: `auto-merge`, `ai-approved`, `ai-changes-requested`, `needs-human`
  - [ ] Branch protection main: bắt buộc PR, bắt buộc checks `backend`, `frontend`, `secrets`; bật "Allow auto-merge"

### T-001 · Khung backend FastAPI
- **Status:** review (PR #2) · **Owner:** agent · **Deps:** T-000 · **Size:** S
- **Files:** `backend/pyproject.toml`, `backend/app/main.py`, `backend/app/core/{config,logging}.py`, `backend/tests/test_health.py`, `.env.example`
- **Làm:** `uv init`; deps: fastapi, uvicorn[standard], pydantic-settings, sqlalchemy, psycopg[binary], alembic, anthropic, httpx; dev: pytest, pytest-asyncio, pytest-cov, ruff, mypy. Cấu hình ruff (line 110, rule E,F,I,B,UP,SIM) và mypy (strict cho `app/`). `GET /health` trả `{status, version, db}`. Config đọc: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `MODEL_FAST=claude-haiku-5-5`, `MODEL_SMART=claude-sonnet-5-5`, `APP_PASSWORD`, `AI_DAILY_BUDGET_USD=1.0`, `USD_VND_RATE`.
- **Acceptance:**
  - [ ] `uv run uvicorn app.main:app` chạy; `/health` 200; `/docs` hiển thị OpenAPI
  - [ ] ruff, mypy, pytest pass; CI job `backend` xanh
  - [ ] Log dạng JSON một dòng (time, level, logger, msg, request_id)

### T-002 · Database, migration, docker-compose dev
- **Status:** review (PR #4) · **Owner:** agent · **Deps:** T-001 · **Size:** S
- **Files:** `docker-compose.dev.yml`, `backend/app/db/{session,base}.py`, `backend/alembic/*`, `backend/tests/conftest.py`
- **Làm:** image `pgvector/pgvector:pg16`; migration đầu bật extension `vector`. Fixture `db_session` dùng DB test riêng, mỗi test chạy trong transaction rollback. `/health` báo `db: ok|error`.
- **Acceptance:**
  - [x] `docker compose -f docker-compose.dev.yml up -d` + `alembic upgrade head` chạy sạch; `downgrade -1` rồi `upgrade` lại được (verify trên Postgres native, máy này không chạy Docker)
  - [x] Test chứng minh 2 test liên tiếp không thấy dữ liệu của nhau
- **Ghi chú:** round 1 review: REQUEST_CHANGES (BLOCKER — test isolation không thực sự chứng minh được do fixture tự xoá bảng mỗi test). Đã sửa, round 2: APPROVE.

### T-003 · Khung frontend + design system nền
- **Status:** review (PR #5) · **Owner:** agent · **Deps:** T-000 · **Size:** M
- **Files:** `frontend/**`
- **Làm:** Vite + React 18 + TS strict; Tailwind; shadcn/ui init với token theo `ui-spec.md` mục 2 (light + dark); font Be Vietnam Pro; react-router; TanStack Query; sonner; lucide. Layout shell (sidebar + topbar) theo ui-spec mục 3, các trang rỗng có empty state. Theme toggle. Scripts: `dev`, `build`, `lint`, `typecheck`, `test` (vitest), Playwright config + `tests/visual/shell.spec.ts` chụp 4 ảnh. Proxy `/api` → backend.
- **Acceptance:**
  - [x] Sidebar đủ mục ui-spec 3; điều hướng được; thu gọn được; mobile thành drawer
  - [x] Light/dark đúng token; không có mã màu hex trong `src/**/*.tsx`
  - [x] lint, typecheck, test, build pass; `ui-reviewer` APPROVE 4 ảnh shell

### T-004 · AI client wrapper + nhật ký chi phí
- **Status:** review (PR #7) · **Owner:** agent · **Deps:** T-002 · **Size:** M
- **Files:** `backend/app/ai/client.py`, `backend/app/db/models.py` (bảng `ai_calls`), migration, `backend/tests/fakes.py`, `backend/tests/test_ai_client.py`
- **Ghi chú:** thực tế `fake_llm` ở `tests/conftest.py` và test ở `tests/ai/test_client.py` (rule kiến trúc T-006a). Review round 1: APPROVE (5 MINOR, đã sửa 4). Giá model trong config cần người xác minh.
- **Làm:** hàm `call(task, model, system, messages, tools=None, tool_choice=None, prompt_version, max_tokens)`; retry 3 lần (backoff 1s/2s/4s) với 429/5xx/timeout; timeout 60s; ghi `ai_calls` (token vào/ra/cache, cost tính từ bảng giá trong config, latency, success, error). Hỗ trợ `cache_control` cho system prompt. **Budget guard:** tổng chi phí hôm nay ≥ `AI_DAILY_BUDGET_USD` → raise `BudgetExceeded`. Fixture `fake_llm` trả response định sẵn theo `task`.
- **Acceptance:**
  - [x] Test: retry khi 529/timeout rồi thành công; hết retry → lỗi có thông điệp rõ
  - [x] Test: mỗi lần gọi ghi đúng 1 dòng `ai_calls` (cả khi lỗi)
  - [x] Test: vượt budget → `BudgetExceeded`, không gọi API
  - [x] Không file nào khác import `anthropic` (test grep)

### T-005a · Hạ tầng test: JD mẫu + helper chụp ảnh
- **Status:** review (PR #8) · **Owner:** agent · **Deps:** T-002, T-003 · **Size:** S
- **Files:** `backend/tests/data/jds/*.txt` (10 JD mẫu ẩn danh, VN + EN), `frontend/tests/visual/helpers.ts`
- **Ghi chú:** tách từ T-005 (08/12) — seed cần các bảng jobs/profile/stories/applications chưa tồn tại ở Sprint 0. Review round 1: APPROVE (2 MINOR + 2 NIT, đã xử lý). `shell.spec.ts` đã chuyển sang dùng `snap`; timeout Playwright 120s (dev server compile lần đầu chậm trên máy yếu).
- **Acceptance:**
  - [x] 10 file JD (≥ 4 tiếng Việt, ≥ 4 tiếng Anh, có JD ghi lương USD và "Thoả thuận")
  - [x] Helper Playwright `snap(page, name)` chụp 1280/375 × light/dark

### T-006a · Lint kiến trúc & cấu trúc backend
- **Status:** review (PR #3) · **Owner:** agent · **Deps:** T-001 · **Size:** S
- **Files:** `backend/tests/test_architecture.py`, `backend/pyproject.toml` (rule ruff)
- **Làm:** test bằng `ast` (stdlib) kiểm: thư mục/tên file, phân lớp import, `anthropic` chỉ ở `ai/client.py`, không hard-code model id, tên prompt `<task>_vN.md`, `noqa`/`type: ignore` phải có mã + lý do, thư mục cấp 1 của repo. Thêm rule ruff `N, T20, BLE, PGH, PT, RET, TID251`. Chi tiết: `docs/tasks/autorun-plan.md` mục 7.
- **Acceptance:**
  - [x] Mỗi quy tắc có ít nhất 1 test chứng minh nó bắt được vi phạm (dựng file vi phạm trong `tmp_path`)
  - [x] Code hiện tại pass; chạy trong `pytest` nên CI tự kiểm
- **Ghi chú:** round 1 review: REQUEST_CHANGES (MAJOR — relative import bỏ qua check phân lớp). Đã sửa, round 2: APPROVE. 1 MINOR còn lại (services/ai layer chưa cấm hết chiều import) ghi trong PR, để task sau.

### T-006b · Lint cấu trúc frontend
- **Status:** review (PR #6) · **Owner:** agent · **Deps:** T-003 · **Size:** S
- **Files:** `frontend/scripts/check-structure.mjs`, `frontend/scripts/check-structure.test.ts`, `frontend/package.json`
- **Làm:** script Node không dependency: tên file pages/components/hooks, `fetch` chỉ trong `src/api`, không hex trong `.tsx`, thư mục cấp 1 của `src/`; gắn vào `npm run lint`; thêm rule eslint `no-restricted-imports` nếu cần.
- **Acceptance:**
  - [x] Vitest chứng minh mỗi quy tắc bắt được vi phạm mẫu
  - [x] `npm run lint` chạy script; code hiện tại pass
- **Ghi chú:** review round 1: REQUEST_CHANGES (đã sửa ef891d5). Round 2: APPROVE; đã sửa thêm MINOR "isMain lệch khi có symlink → lint im lặng pass" và thêm test cho file `.ts` trong components. MINOR còn lại: `scripts/*.test.ts` chưa được `tsc` kiểm, eslint chưa lint `.mjs` (đề xuất cho người).
- **Progress (2026-12-10):** code + checks xong, commit 772f953 trên `feat/T-006b-frontend-structure-lint`. `git push` từng bị chặn vì cần người duyệt; phiên 2026-12-10 sau đó push được và mở PR #6 (base `feat/T-003-frontend-skeleton`).

---

## SPRINT 1 — Nhập & phân tích JD (14/12 – 27/12/2026)

### T-010 · Model `jobs` + skill normalizer
- **Status:** review (PR #9) · **Owner:** agent · **Deps:** T-002 · **Size:** S
- **Files:** `db/models.py`, migration, `services/skill_normalizer.py`, tests
- **Làm:** bảng `jobs` theo design mục 6.1 (+ `status` saved/ignored/new, `ingest_status` pending/done/failed). Normalizer ~80 alias (design 6.2), hàm `normalize(list[str]) -> list[str]` (lowercase, bỏ trùng, giữ thứ tự).
- **Acceptance:**
  - [x] Index GIN cho `skills_required`, `search_tsv`; trigger hoặc cột generated cập nhật `search_tsv`
  - [x] ≥ 15 test cho normalizer (ReactJS/React.js/react → react, Node/NodeJS → nodejs, k8s…)

### T-011 · Trích xuất JD bằng tool use (prompt v1)
- **Status:** review (PR #11) · **Owner:** agent · **Deps:** T-004, T-010 · **Size:** M
- **Files:** `ai/schemas.py`, `ai/extract.py`, `ai/prompts/extract_jd_v1.md`, tests
- **Làm:** theo design mục 8.2. Tool `save_job_extraction` từ schema Pydantic, `tool_choice` bắt buộc. Validate lỗi → gửi lại 1 lần kèm lỗi. Quy đổi USD → triệu VND bằng code.
- **Acceptance:**
  - [x] Test với `fake_llm`: output hợp lệ → `JobExtraction`; output sai schema → retry 1 lần → vẫn sai → `ExtractionError`
  - [x] Test quy đổi: "Up to 2000$" → salary_max đúng theo `USD_VND_RATE`; "Thoả thuận" → null
  - [x] Script `uv run python -m app.scripts.try_extract tests/data/jds/01.txt` in kết quả (chạy tay với API thật)

### T-012 · Lấy nội dung URL an toàn (chống SSRF)
- **Status:** review (PR #10) · **Owner:** agent · **Deps:** T-001 · **Size:** S
- **Files:** `ingest/url_fetch.py`, tests
- **Làm:** httpx (timeout 10s, tối đa 3 redirect, giới hạn 2MB, chỉ http/https) + trafilatura. Resolve DNS và **chặn IP private/loopback/link-local/metadata** (kể cả sau redirect). Trang cần đăng nhập/trống → `FetchError("Hãy dán nội dung JD")`.
- **Acceptance:**
  - [x] Test chặn: `http://127.0.0.1`, `http://169.254.169.254`, `http://10.0.0.1`, `file:///etc/passwd`, redirect tới IP nội bộ
  - [x] Test trích text từ HTML mẫu

### T-013 · Service & API nhập JD
- **Status:** review (PR #13) · **Owner:** agent · **Deps:** T-011, T-012 · **Size:** M
- **Files:** `services/job_service.py`, `api/jobs.py`, `schemas/job.py`, tests
- **Làm:** `POST /api/jobs {text?|url?}`: chuẩn hoá text → sha256 → trùng thì trả 409 kèm id cũ → extract → normalize skills → lưu. `GET /api/jobs` (lọc: q, min_score, level, work_mode, skill, status, source; phân trang; sắp xếp), `GET /api/jobs/{id}`, `PATCH /api/jobs/{id}` (status), `DELETE`. Lỗi AI → vẫn lưu JD với `ingest_status=failed`, trả 202 kèm thông báo.
- **Acceptance:**
  - [x] Test mỗi endpoint (thành công + lỗi); trùng JD → 409
  - [x] Claude lỗi/hết budget → JD vẫn được lưu `failed`, có endpoint `POST /api/jobs/{id}/reanalyze`
  - [x] Text > 30.000 ký tự → 413
- **Ghi chú:** chưa chấm điểm (`final_score` null) vì `scoring.py` human-owned (T-021). Sort hỗ trợ `created_at`, `final_score`, `salary_max` (tiền tố `-` = giảm dần).

### T-014 · Chống prompt injection
- **Status:** review · **Owner:** agent · **Deps:** T-011 · **Size:** S
- **Files:** `ai/prompts/*`, `ai/guard.py`, `tests/test_prompt_injection.py`, `tests/data/jds/injection_*.txt`
- **Làm:** mọi dữ liệu ngoài bọc XML; system prompt nêu rõ coi là dữ liệu; `guard.py` phát hiện mẫu đáng ngờ ("ignore previous instructions", "bỏ qua hướng dẫn", "system:") → gắn red flag "JD chứa chỉ dẫn lạ" (không chặn).
- **Acceptance:**
  - [ ] 5 JD injection mẫu (VN + EN): output vẫn đúng schema, không chứa nội dung bị tiêm vào các trường; có red flag
  - [ ] PR có mục giải thích cách phòng thủ (để dùng khi phỏng vấn)

### T-015 · UI Inbox
- **Status:** review · **Owner:** agent · **Deps:** T-013, T-003 · **Size:** M
- **Làm:** theo ui-spec 4.2: bộ lọc (đồng bộ URL query), bảng, badge điểm, panel chi tiết bên phải, phím J/K/S/X/Enter, chọn nhiều + hành động hàng loạt, mobile dạng thẻ.
- **Acceptance:**
  - [x] Lọc/sắp xếp/phân trang hoạt động với dữ liệu seed; reload giữ bộ lọc (Playwright mock `/api/jobs` — seed DB là T-005b)
  - [x] Test vitest cho hook lọc; Playwright: lọc theo kỹ năng, mở panel bằng bàn phím
  - [x] `ui-reviewer` APPROVE

### T-016 · UI Thêm JD (text / URL)
- **Status:** review (PR #15) · **Owner:** agent · **Deps:** T-015 · **Size:** S
- **Làm:** ui-spec 4.3 (tab Ảnh để disabled "sắp có"). Phím `N`. Tiến trình theo bước. 409 → mở JD cũ.
- **Acceptance:**
  - [x] Playwright: dán text → thấy JD mới ở đầu Inbox; URL lỗi → thông báo gợi ý dán text

### T-017 · UI Chi tiết JD
- **Status:** review (PR #16) · **Owner:** agent · **Deps:** T-015 · **Size:** M
- **Làm:** ui-spec 4.4 (phần điểm thành phần hiển thị "—" cho tới khi có scoring).
- **Acceptance:**
  - [x] Red flag hover thấy trích dẫn; JD gốc thu gọn/mở; nút trạng thái hoạt động
  - [x] `ui-reviewer` APPROVE
- **Ghi chú:** chưa có ✓/✗ kỹ năng (cần profile T-020), lịch sử trạng thái đầy đủ (T-024), nút Đã apply/Chuẩn bị PV/Mock PV, khối "Phân tích phù hợp" (T-023). Dialog Thêm JD vẫn về Inbox (acceptance T-016).

---

## SPRINT 2 — Phù hợp, theo dõi, thị trường (28/12/2026 – 10/01/2027)

### T-020 · Profile API + UI Cài đặt (phần Profile)
- **Status:** todo · **Owner:** agent · **Deps:** T-013 · **Size:** M
- **Làm:** bảng `profile` (design 6.1), `GET/PUT /api/profile`; UI ui-spec 4.12 phần Profile: kỹ năng có mức 1–5 (autocomplete từ normalizer), lương, địa điểm, loại công ty, dealbreakers; dán CV text.
- **Acceptance:** [ ] Lưu/đọc đúng; validate lương > 0; kỹ năng được normalize khi lưu · [ ] `ui-reviewer` APPROVE
- **Tách** (PR > 400 dòng): T-020a (backend) + T-020b (UI).

### T-020a · Profile API (bảng `profile`, `GET/PUT /api/profile`, gợi ý kỹ năng)
- **Status:** review (PR #17) · **Owner:** agent · **Deps:** T-013 · **Size:** S
- **Acceptance:**
  - [x] Lưu/đọc đúng (GET khi chưa có hồ sơ trả hồ sơ rỗng; PUT ghi đè toàn bộ, chỉ 1 dòng)
  - [x] Validate lương > 0, mức kỹ năng 1–5 (422)
  - [x] Kỹ năng được normalize khi lưu (alias → tên chuẩn, gộp trùng)
  - [x] `GET /api/profile/skill-options` trả danh sách kỹ năng chuẩn cho autocomplete

### T-020b · UI Cài đặt — phần Profile
- **Status:** review (PR #18) · **Owner:** agent · **Deps:** T-020a · **Size:** M
- **Làm:** ui-spec 4.12 phần Profile, dùng API của T-020a.
- **Acceptance:** [x] Form lưu/đọc được, lỗi validate hiển thị · [x] `ui-reviewer` APPROVE

### T-021 · Chấm điểm rule-based — **BẠN TỰ VIẾT**
- **Status:** todo · **Owner:** human · **Deps:** T-020 · **Size:** M
- **Files:** `services/scoring.py`, `tests/test_scoring.py`
- **Làm:** theo design 8.3. Hàm thuần `score(job, profile, weights) -> ScoreBreakdown` (từng thành phần + tổng + lý do). Viết ≥ 10 test trước. Nhờ Claude review sau khi xong (không nhờ viết).
- **Acceptance:** [ ] 10 test pass · [ ] Bạn giải thích được mọi dòng · [ ] Dealbreaker → 0

### T-022 · Tích hợp điểm vào luồng JD + UI điểm thành phần
- **Status:** todo · **Owner:** agent · **Deps:** T-021, T-017 · **Size:** S
- **Làm:** gọi `scoring.score` khi tạo/phân tích lại JD và khi profile đổi (job nền chấm lại toàn bộ). UI chi tiết: biểu đồ điểm thành phần. Cài đặt: slider trọng số + xem trước 10 JD.
- **Acceptance:** [ ] Đổi profile → điểm cập nhật · [ ] Test tích hợp

### T-023 · Phân tích phù hợp bằng Sonnet
- **Status:** todo · **Owner:** agent · **Deps:** T-022 · **Size:** M
- **Files:** `ai/fit.py`, `ai/prompts/fit_analysis_v1.md`
- **Làm:** design 8.3: chỉ chạy khi rule_score ≥ 50; profile để trong system có cache; output `{score, strengths, gaps, advice, should_apply}`; final = 0.6 rule + 0.4 ai. UI: khối "Phân tích phù hợp".
- **Acceptance:** [ ] rule < 50 → không gọi LLM (test) · [ ] `ai_calls` cho thấy cache hit từ lần gọi thứ 2 (test với fake ghi nhận cache_control)

### T-024 · Tracker API
- **Status:** review (PR #19) · **Owner:** agent · **Deps:** T-013 · **Size:** S
- **Làm:** bảng `applications` + `application_events` (lịch sử đổi trạng thái); CRUD; `GET /api/applications/funnel` (số lượng + tỉ lệ chuyển đổi).
- **Acceptance:** [x] Mỗi lần đổi status ghi 1 event · [x] Funnel đúng với dữ liệu test

### T-025 · UI Tracker (Kanban)
- **Status:** tách thành T-025a → T-025b (PR < 400 dòng) · **Owner:** agent · **Deps:** T-024 · **Size:** M
- **Làm:** ui-spec 4.5: dnd-kit, optimistic update + hoàn tác, toggle bảng, phễu mini, cảnh báo > 14 ngày.
- **Acceptance:** [ ] Playwright kéo thẻ đổi cột, reload vẫn đúng · [ ] `ui-reviewer` APPROVE

### T-025a · UI Tracker — Kanban, kéo thả, hoàn tác
- **Status:** review (PR #20) · **Owner:** agent · **Deps:** T-024 · **Size:** S
- **Làm:** `/tracker` Kanban 7 cột; kéo thả đổi trạng thái (optimistic + toast "Hoàn tác"); thẻ: công ty, vị trí, điểm, số ngày ở trạng thái (đỏ > 14 ngày), bước tiếp theo + ngày; đổi trạng thái không cần kéo (bàn phím/mobile).
- **Acceptance:** [x] Playwright kéo thẻ đổi cột, reload vẫn đúng · [x] Hoàn tác đưa thẻ về cột cũ · [x] `ui-reviewer` APPROVE

### T-025b · UI Tracker — dạng bảng + phễu mini
- **Status:** review (PR #21) · **Owner:** agent · **Deps:** T-025a · **Size:** S
- **Làm:** nút toggle Kanban/Bảng (nhớ lựa chọn); phễu mini Saved → Offer với tỉ lệ chuyển đổi từ `GET /api/applications/funnel`.
- **Acceptance:** [x] Toggle giữ được sau reload · [x] Phễu hiển thị đúng số của API mock · [x] `ui-reviewer` APPROVE

### T-024b · Hoàn tác đổi trạng thái thật sự ở backend (phát hiện khi review T-025a)
- **Status:** todo · **Owner:** agent · **Deps:** T-025a · **Size:** S
- **Làm:** "Hoàn tác" ở Tracker hiện là một PATCH ngược lại: `status_changed_at` bị đặt về now (thẻ đang đỏ 20 ngày mất cảnh báo) và thêm 1 event, nên phễu "bước xa nhất từng đạt" đếm cả lần kéo nhầm (vd. lỡ kéo sang Offer). Đề xuất `POST /api/applications/{id}/undo`: xoá event cuối nếu tạo trong N phút, khôi phục status/`status_changed_at`/`applied_at`; UI T-025a chuyển sang gọi endpoint này. Đổi API contract → cần người duyệt thiết kế.
- **Acceptance:** [ ] Hoàn tác không để lại event · [ ] `status_changed_at` về giá trị cũ · [ ] Phễu không đổi sau kéo + hoàn tác

### T-025c · Bắt đầu theo dõi JD từ UI (phát hiện khi làm T-025a)
- **Status:** todo · **Owner:** agent · **Deps:** T-025a, T-017 · **Size:** S
- **Làm:** hiện chưa có chỗ nào trong UI gọi `POST /api/applications` → Tracker chỉ có dữ liệu qua API. Thêm nút "Theo dõi" / "Đã apply" ở chi tiết JD (ui-spec 4.4) tạo application; 409 `existing_id` → "Đã theo dõi" + link sang Tracker.
- **Acceptance:** [ ] Bấm nút → thẻ xuất hiện ở Tracker (Playwright) · [ ] 409 hiển thị trạng thái đã theo dõi

### T-026 · API thống kê + UI Thị trường
- **Status:** tách thành T-026a → T-026b (PR < 400 dòng) · **Owner:** agent · **Deps:** T-013 · **Size:** M
- **Làm:** `/api/stats/skills`, `/skills/trend`, `/work-mode`, `/company-type`, `/ai-cost`. UI ui-spec 4.6 + thẻ "Nên học tiếp".
- **Acceptance:** [ ] Test SQL với dữ liệu seed cho kết quả biết trước · [ ] `ui-reviewer` APPROVE

### T-026a · API thống kê thị trường + chi phí AI
- **Status:** review (PR #22) · **Owner:** agent · **Deps:** T-013 · **Size:** S
- **Làm:** `/api/stats/skills` (top 20, `owned`), `/skills/trend` (≤ 5 kỹ năng), `/work-mode`, `/company-type`, `/learn-next` (thẻ "Nên học tiếp"), `/ai-cost`. Lọc `weeks` (tuần lịch giờ VN) + `role` (chữ trong tiêu đề); chỉ đếm JD trích xuất thành công.
- **Acceptance:** [x] Test SQL với dữ liệu seed cho kết quả biết trước

### T-026b · UI Thị trường (`/market`)
- **Status:** review (PR #23) · **Owner:** agent · **Deps:** T-026a · **Size:** S
- **Làm:** ui-spec 4.6 dùng API của T-026a: lọc 4/8/12 tuần + vai trò; bar ngang top 20 (màu khác cho kỹ năng đã có); line xu hướng 5 kỹ năng; donut work mode; bar loại công ty; thẻ "Nên học tiếp" (`high_score_share` null → "chưa có JD điểm ≥ 65").
- **Acceptance:** [x] Playwright với API mock hiển thị đúng số · [x] `ui-reviewer` APPROVE

### T-027 · Lương thị trường + "Giá của bạn"
- **Status:** tách thành T-027a → T-027b (PR < 400 dòng) · **Owner:** agent · **Deps:** T-026, T-020 · **Size:** M
- **Làm:** `/api/stats/salary?level=&skill=` (P25/P50/P75, n); `/api/stats/my-market-rate` (lọc JD cùng level, khớp ≥ 50% kỹ năng của bạn). UI ui-spec 4.7 (chưa có phần đàm phán).
- **Acceptance:** [ ] n < 15 → cờ `low_confidence` · [ ] Chỉ tính JD có lương cụ thể · [ ] Test percentile

### T-027a · API lương thị trường + "Giá của bạn"
- **Status:** review (PR #24) · **Owner:** agent · **Deps:** T-026a, T-020a · **Size:** S
- **Làm:** `GET /api/stats/salary?level=&skill=` (tổng + từng level: P25/P50/P75, n, `low_confidence`); `GET /api/stats/my-market-rate?level=` (JD có ≥ 50% kỹ năng yêu cầu nằm trong profile). Profile chưa có cột level → `level` là query param.
- **Acceptance:** [x] n < 15 → cờ `low_confidence` · [x] Chỉ tính JD có lương cụ thể · [x] Test percentile

### T-027b · UI Lương (`/salary`)
- **Status:** review (PR #25) · **Owner:** agent · **Deps:** T-027a · **Size:** S
- **Làm:** ui-spec 4.7 (chưa có đàm phán): box/bar P25–P75 theo level, lọc kỹ năng; thẻ "Giá thị trường của bạn" với chọn level (luôn gửi `level`), n và cảnh báo "ít dữ liệu" khi `low_confidence`; so với `salary_expect_min` của profile.
- **Acceptance:** [x] Playwright với API mock hiển thị đúng P25/P50/P75 và n · [x] `low_confidence` → cảnh báo · [x] `ui-reviewer` APPROVE

### T-027c · Tương phản badge "Cân nhắc" (phát hiện khi làm T-027b)
- **Status:** todo · **Owner:** agent · **Deps:** T-015 · **Size:** XS
- **Làm:** `scoreBand` (`frontend/src/lib/format.ts`) dùng `text-warning` trên nền sáng (~2,6:1 < 4,5:1, ui-spec 3). Đổi chữ sang `text-foreground` trên nền `bg-warning/15` như badge "Ít dữ liệu" ở trang Lương.
- **Acceptance:** [ ] Badge "Cân nhắc" đạt ≥ 4,5:1 ở light và dark (ảnh Playwright Inbox)

### T-028 · Trang Hôm nay + Tiến độ của tôi (KPI)
- **Status:** tách thành T-028a → T-028b → T-028c (PR < 400 dòng), cả 3 đã review · **Owner:** agent · **Deps:** T-025, T-027 · **Size:** M
- **Làm:** ui-spec 4.1 và 4.11. Ghi sự kiện để đo KPI (design.md mục 16): thời điểm JD vào → thời điểm bạn ra quyết định (lưu/bỏ qua); quyết định so với gợi ý `should_apply`.
- **Acceptance:** [ ] Mỗi KPI trong design.md mục 16 có số hiển thị (hoặc "chưa đủ dữ liệu") · [ ] `ui-reviewer` APPROVE

### T-028a · Ghi quyết định triage + API KPI
- **Status:** review (PR #26) · **Owner:** agent · **Deps:** T-024, T-027a · **Size:** S
- **Làm:** bảng `job_status_events` (mỗi lần đổi status JD ở Inbox, kèm snapshot `suggested_apply`); `GET /api/stats/kpi?weeks=8` trả U1–U12: value, target, met, sample_size, sparkline theo tuần, hoặc `reason` = `insufficient_data` / `not_tracked`.
- **Acceptance:** [x] Mỗi KPI U1–U12 có số hoặc lý do (test service + API) · [x] Đổi status JD ghi đúng 1 event, gửi lại cùng status không ghi

### T-028b · Trang Hôm nay (`/`)
- **Status:** review (PR #27) · **Owner:** agent · **Deps:** T-028a · **Size:** S
- **Làm:** ui-spec 4.1: 4 thẻ KPI (JD mới từ hôm qua, rất hợp ≥ 80, PV sắp tới, apply tuần này) click được → trang đã lọc; "Nên xem hôm nay" top 5 theo điểm (chưa có điểm → mới nhất), Lưu/Bỏ qua; "Việc cần làm" từ `applications.next_date` 7 ngày tới; "Kỹ năng thiếu hay gặp" từ `/api/stats/learn-next`. Thêm API nếu cần (vd. `GET /api/today`).
- **Acceptance:** [x] Playwright với API mock hiển thị đúng 4 KPI và danh sách · [x] `ui-reviewer` APPROVE

### T-028c · Trang Tiến độ của tôi (`/me`)
- **Status:** review (PR #28) · **Owner:** agent · **Deps:** T-028a · **Size:** S
- **Làm:** ui-spec 4.11 dùng `/api/stats/kpi`: mỗi KPI = giá trị · mục tiêu · sparkline 8 tuần · đạt/chưa; `insufficient_data` → "chưa đủ dữ liệu", `not_tracked` → "chưa đo được" + task sẽ đo; U6 hiện thêm số apply / 40; U8 ghi "mọi level".
- **Acceptance:** [x] Mỗi KPI trong design.md mục 16 có số hiển thị (hoặc "chưa đủ dữ liệu") · [x] `ui-reviewer` APPROVE

---

## SPRINT 3 — Phỏng vấn, eval, phát hành v1.0 (11/01 – 24/01/2027)

### T-005b · Seed dữ liệu mẫu đầy đủ
- **Status:** todo · **Owner:** agent · **Deps:** T-010, T-020, T-024, T-030 · **Size:** S
- **Files:** `backend/app/scripts/seed.py`, test
- **Acceptance:**
  - [ ] `uv run python -m app.scripts.seed` tạo 30 job + profile + 5 story + 8 application (dữ liệu giả hợp lý); chạy 2 lần không nhân đôi

### T-029 · Thiết bị triage vật lý (phần mềm) — bảng mạch phản hồi cho eval
- **Status:** todo · **Owner:** agent (phần mềm) / human (phần cứng, xem dưới) · **Deps:** T-013, T-034 · **Size:** S
- **Vì sao:** eval (mục 8.5 design.md) cần nhãn thật để đo/cải thiện chất lượng chấm điểm. Bấm nút vật lý nhanh hơn mở UI, nên tạo thêm nhãn mà ít tốn công — **đúng nguồn dữ liệu T-034/T-035 đang thiếu**.
- **Phần mềm (agent làm được, không cần ai mua gì):**
  - `POST /api/jobs/{id}/triage {action: apply|skip|score_wrong}` — ghi vào `application_events`/bảng nhãn, không gọi AI.
  - `GET /api/jobs/triage-queue` — trả JSON tối giản (id, company, title, score) cho thiết bị hiển thị, không cần auth phức tạp (chỉ dùng trong mạng nhà — dùng chung `APP_PASSWORD`).
  - `backend/firmware/triage_device/` — code ESP32 (MicroPython hoặc Arduino, viết cả hai bản để chủ nhân chọn): poll `triage-queue` mỗi 60s, hiện lên OLED/e-paper; 3 nút GPIO gọi `POST .../triage`. Test logic phân tích JSON bằng mock HTTP (không cần phần cứng thật để test).
  - Dữ liệu từ `triage` nạp vào `evals/dataset/labeled_jds.jsonl` qua script `evals/import_triage_labels.py` (nối vào, không ghi đè nhãn người đã sửa tay — file này human-owned).
- **Phần cứng — người dùng tự làm, KHÔNG nằm trong phạm vi agent:**
  - Mua: ESP32 DevKit (120–180k), màn hình OLED SSD1306 128x64 (40–70k), 3 nút bấm + điện trở (20–30k), dây/breadboard (40–60k). Tổng ước tính 220–340k.
  - Nạp firmware (hướng dẫn trong `docs/triage-device.md`), nối dây theo sơ đồ agent cung cấp, cắm nguồn 5V.
- **Acceptance:**
  - [ ] Test endpoint `triage` + `triage-queue` (thành công + lỗi: id không tồn tại, action sai)
  - [ ] Nhãn ghi đúng 1 dòng, không ghi đè nhãn người đã sửa tay trong `labeled_jds.jsonl`
  - [ ] Firmware: test logic (parse JSON, chọn hành động theo nút) chạy được bằng mock, không cần ESP32 thật
  - [ ] `docs/triage-device.md`: sơ đồ nối dây (ASCII hoặc mô tả rõ), bảng giá linh kiện, bước nạp firmware — đủ để chủ nhân tự lắp không cần hỏi lại

### T-030 · Stories + editor STAR
- **Status:** review · **Owner:** agent · **Deps:** T-003, T-002 · **Size:** M
- **Làm:** bảng `stories` (design 6.1), CRUD, UI ui-spec 4.8 (chưa có đính kèm). Nút "Đánh giá story" (Haiku): thiếu số liệu / thiếu vai trò cá nhân / quá dài.
- **Acceptance:** [ ] CRUD + test · [ ] `ui-reviewer` APPROVE
- **Tách (autorun):** T-030a (bảng + API CRUD + đánh giá AI) → T-030b (UI `/stories`).

#### T-030a · Stories API + đánh giá story
- **Status:** review · **Owner:** agent · **Deps:** T-002, T-004
- **Làm:** bảng `stories` (chưa có cột `embedding` — T-031 thêm cùng embedder); `GET/POST /api/stories`, `GET/PUT/DELETE /api/stories/{id}`; `POST /api/stories/{id}/review` (model_fast, tool use): thiếu số liệu / thiếu vai trò cá nhân bằng LLM, "quá dài" đếm bằng code.
- **Acceptance:** [x] CRUD + test (thành công + lỗi mỗi endpoint) · [x] review: story bọc trong `<story>`, output validate Pydantic, lỗi AI → 503 có thông báo, không lưu gì

#### T-030b · UI Câu chuyện (`/stories`)
- **Status:** review · **Owner:** agent · **Deps:** T-030a
- **Làm:** ui-spec 4.8: lưới thẻ story, editor STAR (4 ô + Metrics + Tech + Tags, chưa có đính kèm), nút "Đánh giá story" hiện gợi ý (không tự sửa).
- **Acceptance:** [x] vitest cho logic form · [x] `ui-reviewer` APPROVE
- **Còn lại (follow-up):** số lần story được dùng khi chuẩn bị PV (chờ T-033); nút X của `ui/sheet.tsx` vùng chạm 16px trên mobile (dùng chung, nên sửa riêng).

### T-031 · Embeddings
- **Status:** todo · **Owner:** agent · **Deps:** T-030 · **Size:** S
- **Làm:** `ai/embeddings.py` interface `embed(texts) -> list[list[float]]`; impl bge-m3 (sentence-transformers, load 1 lần, chạy trong threadpool) + impl Voyage (chọn qua config). Embed story khi tạo/sửa (job nền).
- **Acceptance:** [ ] Test dùng fake embedder · [ ] Endpoint không bị block khi embed (test thời gian phản hồi < 200ms với fake chậm)

### T-032 · Hybrid retrieval + RRF — **BẠN TỰ VIẾT**
- **Status:** todo · **Owner:** human · **Deps:** T-031 · **Size:** M
- **Files:** `ai/retrieval.py`, `tests/test_retrieval.py`
- **Làm:** design 8.4: vector top 5 + full-text top 5 → RRF (k=60) → top 3. Viết test trước.
- **Acceptance:** [ ] Test RRF với thứ hạng biết trước · [ ] Bạn giải thích được RRF và vì sao k=60

### T-033 · Chuẩn bị phỏng vấn theo JD
- **Status:** todo · **Owner:** agent · **Deps:** T-032, T-023 · **Size:** M
- **Làm:** design 8.4 bước 1–4; `POST /api/jobs/{id}/interview-prep`; UI ui-spec 4.9.
- **Acceptance:** [ ] Gợi ý trả lời chỉ trích story có thật (test: id không tồn tại → bị loại) · [ ] Câu không có story → cờ `needs_story` · [ ] `ui-reviewer` APPROVE

### T-034 · Eval runner trích xuất + baseline
- **Status:** todo · **Owner:** agent · **Deps:** T-011 · **Size:** M
- **Files:** `evals/run_extract_eval.py`, `evals/metrics.py`, `evals/baseline.json`, `evals/reports/`
- **Làm:** design 8.5. CLI: `--prompt`, `--compare <baseline>`, `--max-drop`, `--report`. Đọc `evals/dataset/labeled_jds.jsonl`. Báo cáo markdown: bảng theo trường, chi phí trung bình, latency p50/p95, danh sách JD sai nhiều nhất. Exit code ≠ 0 khi tụt quá `max-drop`.
- **Acceptance:** [ ] Unit test metrics (precision/recall/F1, so khớp lương ±1) · [ ] Chạy được với dataset mẫu 3 dòng

### T-035 · Gán nhãn 40 JD — **BẠN TỰ LÀM**
- **Status:** todo · **Owner:** human · **Deps:** T-034 · **Size:** M
- **Làm:** chọn 40 JD đa dạng từ dữ liệu thật; export bằng `uv run python -m evals.export_for_labeling --n 40`; sửa nhãn đúng; chạy eval v1 → lưu `baseline.json`.
- **Acceptance:** [ ] 40 dòng nhãn · [ ] Báo cáo eval v1 đầu tiên

### T-036 · Eval retrieval
- **Status:** todo · **Owner:** pair · **Deps:** T-032, T-035 · **Size:** S
- **Làm:** 20 câu hỏi + story đúng (bạn viết), script đo Recall@3 cho vector / full-text / hybrid.
- **Acceptance:** [ ] Báo cáo có 3 con số so sánh

### T-037 · Đóng gói deploy
- **Status:** todo · **Owner:** agent · **Deps:** T-028, T-033 · **Size:** M
- **Files:** `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`, `deploy/Caddyfile`, `deploy/backup.sh`, `docs/deploy.md`
- **Làm:** image backend multi-stage (uv), frontend build tĩnh phục vụ bởi Caddy; Caddy HTTPS + basic auth; healthcheck; backup `pg_dump` hằng ngày giữ 7 bản; hướng dẫn deploy từng bước cho VPS Ubuntu.
- **Acceptance:** [ ] `docker compose up` trên máy local chạy toàn bộ app ở `https://localhost` · [ ] Restore từ backup thử thành công (ghi lệnh trong docs)

### T-038 · Deploy lên VPS + release v1.0.0 — **BẠN LÀM**
- **Status:** todo · **Owner:** human · **Deps:** T-037 · **Size:** S
- **Acceptance:** [ ] Link HTTPS hoạt động · [ ] Tag `v1.0.0` · [ ] Dùng thật ≥ 5 ngày trước Tết

---

## SPRINT 4 — Giọng nói, ảnh, tự động (25/01 – 03/02/2027)

### T-040 · Mock interview (text, streaming)
- **Status:** todo · **Owner:** agent · **Deps:** T-033 · **Size:** M
- **Làm:** design 8.7: bảng `mock_sessions`, `mock_turns`; prompt `mock_interviewer_v1.md`; SSE streaming; UI chat ui-spec 4.10 (chưa có giọng nói).
- **Acceptance:** [ ] Buổi 8 câu chạy hết bằng text · [ ] Test SSE trả nhiều chunk · [ ] Ngắt mạng giữa chừng → tiếp tục được buổi

### T-041 · Speech-to-text
- **Status:** todo · **Owner:** agent · **Deps:** T-040 · **Size:** M
- **Làm:** `ai/speech.py` (faster-whisper, model trong config, load 1 lần, chạy threadpool), `POST /api/speech/transcribe` (webm/wav, ≤ 2 phút, ≤ 10MB); UI giữ SPACE/nút để nói, sóng âm, trạng thái; fallback Web Speech API nếu backend STT tắt.
- **Acceptance:** [ ] Test với file wav mẫu ngắn (tiếng Việt) trả text không rỗng · [ ] File quá lớn → 413 · [ ] Đo và ghi latency p50 trong PR

### T-042 · Text-to-speech + trải nghiệm voice
- **Status:** todo · **Owner:** agent · **Deps:** T-041 · **Size:** S
- **Làm:** tách câu từ stream → `speechSynthesis`; chọn giọng/tốc độ; tắt micro khi AI nói; lưu audio + transcript vào `media_assets`.
- **Acceptance:** [ ] Buổi mock hoàn toàn bằng giọng nói (bạn kiểm tra tay, ghi độ trễ) · [ ] `ui-reviewer` APPROVE

### T-043 · Chấm điểm buổi mock + lịch sử tiến bộ
- **Status:** todo · **Owner:** agent · **Deps:** T-042 · **Size:** S
- **Làm:** `finish` → Sonnet chấm rubric 5 tiêu chí; radar chart; so sánh buổi trước; nghe lại từng lượt.
- **Acceptance:** [ ] Điểm lưu DB, hiện trên `/me` theo thời gian

### T-044 · Nhập JD từ ảnh
- **Status:** todo · **Owner:** agent · **Deps:** T-016 · **Size:** S
- **Làm:** design 8.6: `ai/vision.py`, `POST /api/jobs/from-image` (png/jpg/webp ≤ 5MB, tối đa 3 ảnh cho 1 JD), bật tab Ảnh, dán Ctrl+V.
- **Acceptance:** [ ] Test với fake; thử tay 5 ảnh JD thật, ghi kết quả vào PR

### T-045 · Lấy JD từ Gmail (IMAP + App Password)
- **Status:** todo · **Owner:** agent · **Deps:** T-013 · **Size:** M
- **Làm:** `ingest/imap_client.py` (đọc label/folder "job-alerts", chỉ thư chưa xử lý — lưu message-id), parser LinkedIn / TopCV / ITviec (mỗi nguồn 1 file, test với email mẫu ẩn danh trong `tests/data/emails/`). Email chỉ có tóm tắt → lưu JD `ingest_status=needs_full_text` kèm link.
- **Acceptance:** [ ] Test parser cho 3 nguồn · [ ] Chạy 2 lần liên tiếp không tạo trùng · [ ] Mật khẩu chỉ đọc từ env

### T-046 · Chống trùng mờ
- **Status:** todo · **Owner:** agent · **Deps:** T-045 · **Size:** S
- **Làm:** công ty chuẩn hoá + tiêu đề giống ≥ 90% (rapidfuzz) trong 30 ngày → gộp, giữ nhiều nguồn.
- **Acceptance:** [ ] ≥ 8 test (giống/khác) · [ ] UI hiển thị "Có ở 2 nguồn"

### T-047 · Lịch chạy + bản tin buổi sáng
- **Status:** todo · **Owner:** agent · **Deps:** T-046, T-028 · **Size:** S
- **Làm:** APScheduler 07:00: lấy email → phân tích → chấm điểm; trang Hôm nay hiện kết quả; trạng thái lần chạy trong Cài đặt; nút chạy ngay.
- **Acceptance:** [ ] Lỗi 1 email không làm hỏng cả lượt (test) · [ ] Log tóm tắt mỗi lượt

---

## TẾT (04/02 – 10/02/2027) — không lên kế hoạch task. Vòng lặp agent tắt.

---

## SPRINT 5 — Production-grade & hoàn thiện (11/02 – 28/02/2027)

### T-050 · Observability
- **Status:** todo · **Owner:** agent · **Deps:** T-037 · **Size:** S
- **Làm:** request_id xuyên suốt log; Sentry (tuỳ chọn qua env); trang Cài đặt hiện lỗi AI gần nhất; `/api/metrics` cơ bản (số request, lỗi, latency p95, chi phí AI).
- **Acceptance:** [ ] Lỗi cố ý → thấy trong log có request_id và trên Sentry (nếu bật)

### T-051 · Rate limit + budget mode
- **Status:** todo · **Owner:** agent · **Deps:** T-004 · **Size:** S
- **Làm:** giới hạn request AI/phút; khi gần hết budget ngày (≥ 80%) chuyển "chế độ tiết kiệm": chỉ Haiku, tắt fit analysis tự động; banner trên UI.
- **Acceptance:** [ ] Test chuyển chế độ ở 80% và chặn ở 100%

### T-052 · Hàng đợi tác vụ AI bằng Postgres
- **Status:** todo · **Owner:** agent · **Deps:** T-047 · **Size:** M
- **Làm:** bảng `tasks` + worker dùng `SELECT … FOR UPDATE SKIP LOCKED`; retry có backoff; dead-letter sau 3 lần; API tạo JD trả 202 ngay, UI theo dõi tiến trình. Ghi ADR "Vì sao không dùng Redis/Celery".
- **Acceptance:** [ ] Test 2 worker không lấy trùng task · [ ] Task lỗi 3 lần → `dead` + hiện trên UI

### T-053 · Khả năng chịu lỗi
- **Status:** todo · **Owner:** agent · **Deps:** T-052 · **Size:** S
- **Làm:** circuit breaker cho Claude (5 lỗi liên tiếp → mở 60s); fallback Sonnet → Haiku cho fit; UI "chế độ suy giảm" (vẫn thêm/xem JD, AI chạy sau).
- **Acceptance:** [ ] Test breaker mở/đóng · [ ] Tắt API key → app vẫn dùng được phần không cần AI

### T-054 · Trợ lý đàm phán lương
- **Status:** todo · **Owner:** agent · **Deps:** T-027 · **Size:** S
- **Làm:** ui-spec 4.7 phần đàm phán: nhập offer (lương, thưởng, phúc lợi) → so P25/P50/P75 → Sonnet gợi ý kịch bản (con số đề xuất có căn cứ, câu nói mẫu VI/EN, điều gì có thể đổi ngoài lương).
- **Acceptance:** [ ] Kịch bản trích dẫn đúng số liệu thị trường từ DB (không bịa) — test kiểm tra số trong output khớp input

### T-055 · RAG trên ghi âm mock
- **Status:** todo · **Owner:** agent · **Deps:** T-043, T-032 · **Size:** M
- **Làm:** design 8.6: chia transcript 30–60s chồng 5s → `media_chunks`; ô hỏi "Lần trước mình trả lời … thế nào?" → trả lời kèm buổi + mốc thời gian, click nghe đúng đoạn.
- **Acceptance:** [ ] Test chunking theo thời gian · [ ] Trích dẫn timestamp đúng

### T-056 · Rà soát a11y / responsive / hiệu năng
- **Status:** todo · **Owner:** agent · **Deps:** T-055 · **Size:** S
- **Làm:** Lighthouse mọi trang; sửa tới ngưỡng ui-spec 3; kiểm tra phím tắt; command palette `⌘K`.
- **Acceptance:** [ ] Bảng điểm Lighthouse từng trang trong PR

### T-057 · README, ADR, kiến trúc, dữ liệu demo
- **Status:** todo · **Owner:** pair · **Deps:** T-056 · **Size:** M
- **Làm:** README (GIF, ảnh, kiến trúc, số liệu THẬT từ `/me` và eval), 8+ ADR, `docs/architecture.md`, chế độ demo (dữ liệu seed, không lộ dữ liệu thật), kịch bản video 3 phút.
- **Acceptance:** [ ] Người lạ clone repo chạy được trong 10 phút theo README

### T-058 · Release v1.1.0 + video + LinkedIn — **BẠN LÀM**
- **Status:** todo · **Owner:** human · **Deps:** T-057 · **Size:** S
- **Acceptance:** [ ] Tag `v1.1.0` · [ ] Video · [ ] 2 bài LinkedIn
