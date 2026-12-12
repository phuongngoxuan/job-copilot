# Autorun plan — chạy tự động liên tục (coordinator + subagent)

> Tạo: 2026-12-08 21:47 · Người duyệt: Phương (đã chọn: **Stacked PR**, **mọi task agent**, **tối đa 10 giờ**).
> File này là "hợp đồng" cho lượt chạy tự động. Backlog gốc vẫn là `docs/tasks/backlog.md`.

## 1. Giới hạn & điều kiện dừng

| Điều kiện | Hành động |
|---|---|
| Hết giờ: **2026-12-09 07:45** (10h từ lúc bắt đầu) | Không bắt đầu task mới nếu còn < 30 phút. Đến hạn: commit WIP, ghi "Progress" vào backlog, dừng. |
| Có file `STOP` ở thư mục gốc repo | Dừng trước task kế tiếp. |
| 2 task `BLOCKED` liên tiếp | Dừng để người xem `docs/tasks/blocked.md`. |
| Một task chạy > 60 phút, hoặc cùng một lỗi sửa 3 lần không qua | Task đó → quy trình BLOCKED (CLAUDE.md), sang task kế tiếp không phụ thuộc. |
| Hết task trong danh sách mục 4 | Dừng, viết tổng kết. |

## 1b. Giới hạn tài nguyên máy (thêm 2026-12-08 sau khi máy tắt đột ngột)

Máy là Dell Inspiron 5567 (i5-7200U 2 nhân, RAM 12 GB, pin chết). Chẩn đoán đầy đủ ở `personal/machine-optimization-plan.md`.
- **Không chạy song song** việc nặng (pytest, build, npm ci, Docker). Subagent song song chỉ được khi tối đa 1 con làm việc nặng.
- **Không chạy Docker trên máy này.** DB dev/test là Postgres 16 + pgvector chạy thẳng trên Windows:
  `powershell -File F:\Future\personal\scripts\pg.ps1 start|stop|status`, `localhost:5432`, `postgres/postgres`,
  2 DB `jobcopilot` và `jobcopilot_test` (đã có extension `vector`). Coordinator bật lúc bắt đầu lượt.
  T-002 vẫn viết `docker-compose.dev.yml` (cho người khác và cho giống CI), có giới hạn `cpus: 1`, `mem_limit: 512m`,
  nhưng agent không chạy nó ở máy này. `CLAUDE.md` còn ghi lệnh Docker: đề xuất cập nhật ở mục "Đề xuất cho người" của PR T-002.
- Playwright chạy `workers: 1`. Không dùng `pytest -n`.
- Nghỉ khoảng 2 phút giữa 2 task nặng để máy nguội.
- Nếu máy tắt giữa chừng: phiên sau đọc bảng tiến độ (mục 8) và `git status` trên branch dở, rồi làm tiếp.

## 2. Cách merge: Stacked PR (vì repo chưa có secret cho AI review)

- Không có `CLAUDE_CODE_OAUTH_TOKEN` → workflow `ai-review` sẽ fail, auto-merge không chạy. Agent KHÔNG tự merge.
- Vì vậy mỗi task tạo branch **từ branch của task ngay trước** (đỉnh stack); PR có `--base <branch trước>`.
  PR chỉ hiển thị diff của đúng task đó. CI (`backend`, `frontend`, `secrets`) vẫn chạy trên mọi PR.
- Trong stack, Deps được coi là thoả khi task phụ thuộc có status `review` và nằm dưới trong stack.
- Không gắn label `auto-merge` (tránh tự merge vào branch base sai khi sau này thêm secret).
- **Người merge**: từ dưới lên, theo thứ tự trong mục 4. Sau khi merge PR dưới cùng (branch tự xoá),
  GitHub tự chuyển base của PR kế tiếp về `main`. Khuyên dùng **Rebase and merge** hoặc **Merge commit**
  cho stack này; nếu dùng Squash thì PR kế tiếp có thể cần `git rebase --onto` (agent làm được khi được nhờ).

## 3. Vai trò

**Coordinator (phiên chính)** — giữ context tổng, không tự viết code nghiệp vụ lớn:
1. Kiểm tra điều kiện dừng (mục 1), `git status` sạch, đứng ở đỉnh stack.
2. Chọn task kế tiếp theo mục 4; nếu 2 task kế tiếp độc lập (khác thư mục, không cùng dùng DB test) → chạy song song.
3. Viết **brief** cho subagent: nội dung task, các mục design/ui-spec cần đọc, branch base, file được phép sửa,
   API/contract của các task trước mà task này dùng, quy tắc (mục 5).
4. Sau khi subagent trả về: **tự chạy lại toàn bộ checks** (không tin báo cáo suông), chạy subagent review
   (theo `.claude/agents/code-reviewer.md`; task UI thêm `ui-reviewer.md`), giao sửa BLOCKER/MAJOR (tối đa 2 vòng).
5. Cập nhật status trong backlog + bảng tiến độ (mục 7), push, mở PR, ghi một dòng vào `logs/agent/summary.md`.

**Subagent implement** — làm đúng một task trên branch được giao: test trước → code → checks → commit.
Không đụng `docs/tasks/backlog.md` (coordinator sở hữu, tránh xung đột khi chạy song song).

**Subagent review** — context mới, chỉ đọc diff + task + CLAUDE.md, trả verdict theo định dạng code-reviewer.

Chạy song song: mỗi subagent một `git worktree` riêng (`../jc-wt/<task>`), base = đỉnh stack hiện tại.
Xong thì coordinator rebase branch thứ hai lên branch thứ nhất (khác thư mục nên không xung đột) để stack giữ thẳng hàng.

## 4. Thứ tự task (stack)

Ký hiệu: ∥ = có thể chạy song song với task liền trước.

| # | Task | Ghi chú phụ thuộc / thay đổi so với backlog |
|---|---|---|
| 0 | `chore/autorun-plan` | Plan này + bổ sung backlog (T-006a/b, tách T-005) + cập nhật tiến độ T-000 |
| 1 | T-001 Khung backend | `backend/` đã `uv init`. **Thêm** khung alembic + 1 migration baseline rỗng: CI chạy `alembic upgrade head && downgrade -1` ngay khi có `pyproject.toml`, thiếu là đỏ. Coverage ≥ 70% |
| 2 | **T-006a** Lint kiến trúc backend (mới) | Đặt sớm để mọi task backend sau bị kiểm |
| 3 | T-002 Database + docker-compose dev | Cần Docker Desktop đang chạy |
| 4 | T-003 Khung frontend ∥ | Chỉ đụng `frontend/` |
| 5 | **T-006b** Lint cấu trúc frontend (mới) | |
| 6 | T-004 AI client + chi phí | |
| 7 | **T-005a** 10 JD mẫu + helper Playwright | Seed tách ra T-005b vì bảng jobs/profile/stories/applications chưa tồn tại |
| 8 | T-010 Model jobs + normalizer | |
| 9 | T-012 URL fetch chống SSRF ∥ | Không dùng DB |
| 10 | T-011 Trích xuất JD (tool use) | |
| 11 | T-014 Chống prompt injection | |
| 12 | T-013 Service & API nhập JD | |
| 13 | T-015 UI Inbox | |
| 14 | T-016 UI Thêm JD | |
| 15 | T-017 UI Chi tiết JD | |
| 16 | T-020 Profile API + UI | Tách: T-020a (API) → T-020b (UI) |
| 17 | T-024 Tracker API | |
| 18 | T-025 UI Tracker (Kanban) | Tách: T-025a (Kanban + kéo thả + hoàn tác) → T-025b (bảng + phễu mini) |
| 19 | T-026 Thống kê + UI Thị trường | Tách: T-026a (API) → T-026b (UI) |
| 20 | T-027 Lương thị trường | Tách: T-027a (API) → T-027b (UI) |
| 21 | T-028 Hôm nay + KPI | `should_apply` chưa có (T-023 chờ T-021 human) → hiện "chưa đủ dữ liệu" |
| 22 | T-030 Stories + STAR | |
| 23 | T-031 Embeddings | bge-m3 để trong optional dependency group (torch nặng, CI không cài) |
| 24 | **T-005b** Seed dữ liệu đầy đủ | Sau khi có đủ bảng |
| 25 | T-034 Eval runner | Dataset mẫu 3 dòng nằm ngoài `evals/dataset/` (human-owned) → `evals/sample/` |
| 26 | T-051 Rate limit + budget mode | |
| 27 | T-044 Nhập JD từ ảnh | |
| 28 | T-045 Email alerts (IMAP) | |
| 29 | T-046 Chống trùng mờ | `rapidfuzz` ngoài stack → ghi lý do ở mục Dependencies của PR |
| 30 | T-047 Lịch chạy + bản tin sáng | |
| 31 | T-052 Hàng đợi Postgres | |
| 32 | T-053 Chịu lỗi / circuit breaker | |
| 33 | T-054 Trợ lý đàm phán lương | |

**Bỏ qua trong lượt này** (phụ thuộc task human/pair chưa xong):
T-021 (human) → T-022, T-023 · T-032 (human) → T-033, T-036, T-037, T-040–T-043, T-050, T-055–T-057 · T-035, T-038, T-058 (human).

Thực tế 33 task trong 10h là tham vọng; thứ tự trên đảm bảo phần làm được luôn là nền móng dùng được.

## 5. Quy tắc bắt buộc cho mọi subagent (coordinator chép vào brief)

> Hook của dự án KHÔNG tự chạy trong phiên này (phiên mở ở `f:\Future`, không phải thư mục repo),
> nên các luật dưới đây được tuân thủ thủ công và coordinator kiểm tra lại.

- Tuân thủ toàn bộ `CLAUDE.md` (kiến trúc, quy ước code, TUYỆT ĐỐI KHÔNG).
- Không sửa: `.claude/`, `.github/workflows/`, `CLAUDE.md`, `.pre-commit-config.yaml`, ngưỡng coverage, file human-owned.
- Không đọc/ghi `.env*` (trừ `.env.example`), không push `main`, không force push, không `reset --hard`, không `--no-verify`, không `gh pr merge`.
- Không thêm `# noqa` / `# type: ignore` / `eslint-disable` / `@ts-*` nếu không có comment lý do ngay cạnh.
- Test viết trước, commit test riêng. Claude API luôn mock bằng `fake_llm`.
- Dependency ngoài design.md 4.2 → được thêm nếu thật cần, ghi lý do để coordinator đưa vào PR.

## 6. Commit & PR cho mỗi task

Branch: `feat/T-xxx-<slug>` (base = đỉnh stack). Commit theo thứ tự:
1. `test(T-xxx): <acceptance được kiểm>` — test viết trước (đỏ)
2. `feat(T-xxx): <mô tả>` — code làm test xanh (có thể nhiều commit `feat`/`refactor`)
3. `fix(T-xxx): address self-review` — nếu reviewer yêu cầu
4. `docs(T-xxx): status → review` — coordinator cập nhật backlog + bảng tiến độ

Required checks trên PR: `backend`, `frontend`, `secrets` phải xanh (coordinator theo dõi `gh pr checks`, tối đa 15 phút,
đỏ thì sửa trên cùng branch). `ai-review` sẽ đỏ do thiếu secret — bỏ qua, ghi chú trong PR.

PR: `gh pr create --base <branch trước> --title "T-xxx: <tiêu đề>"`, body đủ mục template
(Self-review dán verdict, Explain-back theo skill `explain-back`). Không label `auto-merge`.

## 7. Lint cấu trúc (yêu cầu thêm của người: tổ chức file, tên file, cấu trúc source)

**T-006a — backend** (`backend/tests/test_architecture.py`, chỉ dùng stdlib `ast`, chạy trong pytest nên CI tự chạy):
- Thư mục trong `app/` chỉ thuộc: `core, db, schemas, api, services, ai, ingest, scripts` (+ `main.py`, `jobs_scheduler.py`).
- Tên file `.py` dạng `snake_case`; test là `tests/**/test_*.py`; prompt `app/ai/prompts/<task>_v<N>.md`.
- Phân lớp: `api/` không import `app.db.models`; `services/` không import `fastapi`; `db/` không import `api/services/ai`; `core/` không import tầng nào khác.
- `anthropic` chỉ được import ở `app/ai/client.py`; trong `app/` không có chuỗi `"claude-…"` ngoài `app/core/config.py`.
- Thư mục cấp 1 của repo thuộc danh sách cho phép (`backend, frontend, docs, scripts, deploy, .github, .claude, logs`…).
- Mỗi module trong `services/` và `ai/` (trừ file human-owned chưa tồn tại) có test tương ứng.
- `# noqa` / `# type: ignore` phải kèm mã cụ thể và comment lý do.
- Bổ sung rule ruff: `N` (naming), `T20` (cấm print trong app), `BLE` (cấm except rộng), `PGH` (cấm ignore trống), `PT`, `RET`, `TID251` (banned import `anthropic`, cho phép riêng `app/ai/client.py`).

**T-006b — frontend** (`frontend/scripts/check-structure.mjs`, không dependency, gắn vào `npm run lint` nên CI tự chạy):
- `src/pages/*Page.tsx` PascalCase; `src/components/**` PascalCase trừ `src/components/ui/**` (kebab-case của shadcn);
  hook `src/hooks/use*.ts`; gọi `fetch` chỉ trong `src/api/**`; không mã màu hex trong `src/**/*.tsx`;
  test đặt cạnh file `*.test.ts(x)`; thư mục cấp 1 trong `src/` thuộc danh sách cho phép.

## 8. Bảng tiến độ (coordinator cập nhật sau mỗi task)

| # | Task | Branch | PR | Status | Ghi chú |
|---|---|---|---|---|---|
| 0 | autorun-plan | chore/autorun-plan | #1 | review | |
| 1 | T-001 | feat/T-001-backend-skeleton | #2 | review | |
| 2 | T-006a | feat/T-006a-architecture-lint | #3 | review | |
| 3 | T-002 | feat/T-002-database | #4 | review | |
| 4 | T-003 | feat/T-003-frontend-skeleton | #5 | review | |
| 5 | T-006b | feat/T-006b-frontend-structure-lint | #6 | review | Từng blocked vì push cần duyệt (blocked.md, đã xử lý) |
| 6 | T-004 | feat/T-004-ai-client | #7 | review | Giá model trong config cần người xác minh |
| 7 | T-005a | feat/T-005a-test-fixtures | #8 | review | |
| 8 | T-010 | feat/T-010-jobs-model | #9 | review | MINOR: giới hạn 1 MB tsvector → T-013 chặn text > 30k |
| 9 | T-012 | feat/T-012-url-fetch | #10 | review | IP pinning chống DNS rebinding; T-013 dùng `fetch_url_text` |
| 10 | T-011 | feat/T-011-jd-extraction | #11 | review | `extract_job(text, client)`; lương USD quy đổi bằng code (`ai/salary.py`); script thật chưa chạy (không có API key) |
| 11 | T-014 | feat/T-014-prompt-injection | #12 | review | `scan_for_injection` + `apply_injection_guard` trong `ai/guard.py`, gọi trong `extract_job`; JD injection mẫu ở `tests/data/jds/injection/`; prompt giữ v1 |
| 12 | T-013 | feat/T-013-job-ingest-api | #13 | review | `/api/jobs` CRUD + reanalyze; 201 ok / 202 AI lỗi / 409 trùng (`existing_id`) / 413 / 422 URL lỗi; chưa chấm điểm |
| 13 | T-015 | feat/T-015-inbox-ui | #14 | review | `/jobs`: lọc theo URL (`useJobFilters`), `useJobs`/`useSetJobStatus` (src/hooks), panel Sheet; Enter → panel (T-017 đổi sang `/jobs/:id`); Playwright mock `tests/visual/fixtures/jobs.ts` |
| 14 | T-016 | feat/T-016-add-jd-ui | #15 | review | Dialog ở AppShell (`useShell().openAddJob`, phím N); xong → `/jobs` state `{openJobId}` mở panel (T-017 đổi sang `/jobs/:id`); `ui/tabs.tsx` tự viết (không được `npm install` @radix-ui/react-tabs) — đề xuất thay bằng shadcn |
| 15 | T-017 | feat/T-017-job-detail-ui | #16 | review | `/jobs/:id` (`JobDetailPage`); Enter ở Inbox mở trang này (state `inboxSearch` để quay về đúng bộ lọc), click dòng vẫn mở panel; trích dẫn flag tách ở `lib/flags.ts`; ScoreCard giữ chỗ "—" chờ T-022 |
| 16a | T-020a | feat/T-020a-profile-api | #17 | review | `GET/PUT /api/profile` (PUT ghi đè, upsert 1 dòng `id=1`), `GET /api/profile/skill-options`; kỹ năng `[{name, level}]` đã normalize; GET chưa có hồ sơ → rỗng, `updated_at: null` |
| 16b | T-020b | feat/T-020b-profile-ui | #18 | review | `/settings` form Hồ sơ (`components/settings/*`, logic `lib/profileForm.ts`); `useProfile`/`useSaveProfile`/`useSkillOptions`; loại công ty gợi ý theo enum `product/outsource/startup/bank`; `INVALID_FIELD` trong `lib/utils.ts` |
| 17 | T-024 | feat/T-024-tracker-api | #19 | review | `/api/applications` CRUD (409 `existing_id` khi JD đã có; PATCH đổi status → 1 event qua `_set_status`, khoá dòng), `GET /api/applications/funnel` (`stages` theo bước xa nhất từng đạt, `current`, `total`); tự điền `applied_at` khi vào applied+ |
| 18a | T-025a | feat/T-025a-tracker-kanban | #20 | review | `/tracker` Kanban (`components/tracker/*`, logic `lib/tracker.ts`); `useApplications`/`useMoveApplication` (optimistic, rollback theo thẻ, toast Hoàn tác gửi kèm `applied_at` cũ); kéo thả HTML5 (không cài được @dnd-kit) + Select đổi trạng thái; follow-up T-024b (undo backend), T-025c (nút Theo dõi) |
| 18b | T-025b | feat/T-025b-tracker-table-funnel | #21 | review | Tab Kanban/Bảng (`useTrackerView`, localStorage `job-copilot-tracker-view`); `FunnelStrip` đọc `useApplicationFunnel` (key con của `["applications"]` → tự refetch sau đổi trạng thái); bảng < 768px thành danh sách thẻ; `StatusAge`/`NextStep`/`StatusSelect` dùng chung với thẻ Kanban |
| 19a | T-026a | feat/T-026a-stats-api | #22 | review | `/api/stats/{skills,skills/trend,work-mode,company-type,learn-next,ai-cost}`; `weeks` = tuần lịch giờ VN (Thứ Hai), `role` = chữ trong tiêu đề; chỉ JD `ingest_status=done`; work-mode/company-type đủ mọi giá trị (kể cả 0); trend share `null` cho tuần không có JD |
| 19b | T-026b | feat/T-026b-market-ui | #23 | review | `/market` (`components/market/*`, logic `lib/market.ts`); bộ lọc `weeks`/`role` trong URL (`useMarketFilters`); biểu đồ tự vẽ SVG/HTML (không cài được Recharts), token `--chart-1..5`; màu series theo slot; tuần không có JD → đường đứt |
| 20a | T-027a | feat/T-027a-salary-api | #24 | review | `/api/stats/salary` (`overall` + `levels` theo thứ tự seniority, chỉ level có dữ liệu), `/api/stats/my-market-rate?level=` (profile không có level → param; khớp ≥ 50% kỹ năng yêu cầu của JD); 1 giá trị/JD = trung điểm hoặc cận duy nhất; không giới hạn tuần; `low_confidence` khi n < 15 |
| 20b | T-027b | feat/T-027b-salary-ui | #25 | review | `/salary` (`components/salary/*`, logic `lib/salary.ts`); `?skill=` + `?level=` trong URL (`useSalaryFilters`, mặc định Middle); `ChartCard` có prop `action`; lưu profile → invalidate `["stats"]`; follow-up T-027c (tương phản badge "Cân nhắc") |
| 21a | T-028a | feat/T-028a-kpi-api | #26 | review | Tách T-028 → a (API) / b (`/` Hôm nay) / c (`/me`); bảng `job_status_events` (ghi khi đổi status JD, `suggested_apply` NULL tới T-023); `GET /api/stats/kpi?weeks=` trả U1–U12 (`value` null ⇔ `reason` insufficient_data/not_tracked; `weekly` theo tuần VN hoặc []) |
| 21b | T-028b | feat/T-028b-today-page | #27 | review | `/` Hôm nay (`components/today/*`, logic `lib/today.ts`, `useToday`); `GET /api/stats/today` chỉ đếm 4 KPI (giờ VN, mục tiêu 10 apply/tuần), danh sách dùng lại `/api/jobs`, `/api/applications`, `/api/stats/learn-next`; follow-up: Inbox lọc `created_after`, Tracker lọc status trong URL, `LearnNextList` compact |
| 21c | T-028c | feat/T-028c-my-progress-page | #28 | review | `/me` 12 thẻ KPI (`components/progress/*`, chữ + định dạng ở `lib/kpi.ts`, `useKpis`); sparkline SVG cố định 120×32, trục từ 0; U5 hiện "≥ 5/7 ngày" (backend chỉ đo 7 ngày); MINOR còn: chỉ báo "↓ tốt hơn" cho KPI lower_is_better |
| 22a | T-030a | feat/T-030a-stories-api | #29 | review | Tách T-030 → a (API) / b (UI `/stories`); bảng `stories` chưa có `embedding` (T-031 thêm); `/api/stories` CRUD (PUT ghi đè), `POST /{id}/review` → `{issues[kind], suggestions, word_count, word_limit}`, 503 khi AI lỗi; vòng tool-call dùng chung `ai/tool_call.py` (extract dùng lại) |
| 22b | T-030b | feat/T-030b-stories-ui | #30 | review | `/stories` lưới thẻ + editor STAR trong Sheet (`components/stories/*`, logic `lib/storyForm.ts`, `useStories`); đánh giá chỉ trên bản đã lưu, kết quả xoá khi sửa; `components/ConfirmDialog.tsx` dùng chung; `TagInput` thêm prop `id`; follow-up: số lần dùng (T-033), nút X Sheet 16px |
