# THIẾT KẾ KỸ THUẬT — JOB COPILOT

> Tài liệu thiết kế: phạm vi, kiến trúc, cấu trúc thư mục, DB, API, AI, tiêu chí job, chuẩn bị phỏng vấn.
> Giữ nguyên số mục để các tham chiếu ("design mục 8.4") luôn đúng — vì vậy số mục bắt đầu từ 3.
> Việc cần làm: `docs/tasks/backlog.md` · Giao diện: `docs/ui-spec.md`.
> Khi mâu thuẫn: backlog > design.

---

## 3. PHẠM VI SẢN PHẨM

### 3.1. Câu mô tả sản phẩm (dùng khi pitch)

> "Job Copilot là trợ lý tìm việc cá nhân. Nó tự thu thập tin tuyển dụng từ email alert, dùng Claude phân tích từng JD thành dữ liệu có cấu trúc, chấm điểm mức độ phù hợp với hồ sơ của tôi, chỉ ra kỹ năng còn thiếu, và chuẩn bị bộ câu hỏi phỏng vấn riêng cho từng công ty bằng RAG trên chính các dự án tôi đã làm. Tôi đã dùng nó phân tích hơn 300 JD tại Hà Nội."

### 3.2. Người dùng
- **Người dùng chính:** chính bạn (single-user). Không cần đăng ký/đăng nhập phức tạp — dùng 1 mật khẩu đơn giản hoặc Basic Auth khi deploy.

### 3.3. Tính năng MVP (BẮT BUỘC)

| ID | Tính năng | Mô tả | Tuần |
|---|---|---|---|
| F1 | Nhập JD thủ công | Dán text hoặc URL → hệ thống lấy nội dung | 2 |
| F2 | AI trích xuất JD | Claude Haiku → JSON: chức danh, công ty, lương, stack, level, địa điểm, hình thức, red flags | 2 |
| F3 | Danh sách JD (Inbox) | Lọc theo điểm, stack, lương, trạng thái | 2–3 |
| F4 | Profile cá nhân | CV, kỹ năng (kèm mức độ), lương mong muốn, tiêu chí | 3 |
| F5 | Chấm điểm phù hợp | Rule-based + LLM → điểm 0–100 + giải thích + kỹ năng thiếu | 3–4 |
| F6 | Tracker ứng tuyển | Kanban: Saved → Applied → Interview → Offer / Rejected | 4 |
| F7 | Lấy JD từ Gmail | Đọc email alert LinkedIn / TopCV / ITviec mỗi sáng | 5 |
| F8 | Chống trùng | 1 job đăng nhiều nơi chỉ lưu 1 lần | 5 |
| F9 | Dashboard thị trường | Top kỹ năng, khoảng lương, xu hướng theo tuần | 6 |
| F10 | Kho câu chuyện dự án | Nhập dự án cũ theo khung STAR, embed vào pgvector | 7 |
| F11 | Chuẩn bị phỏng vấn theo JD | 10 câu hỏi dự đoán + gợi ý trả lời từ RAG | 7–8 |
| F12 | Eval | Bộ 40 JD gán nhãn + script đo độ chính xác | 6, 10 |
| F13 | Deploy | Docker Compose trên VPS, có HTTPS | 8 |
| F14 | **Mock interview bằng giọng nói** | Nói qua micro → AI (đóng vai CTO/Tech Lead) nghe, hỏi lại bằng giọng nói → chấm điểm cuối buổi (xem mục 8.7) | 10 |
| F15 | **Nhập JD từ ảnh** | Upload ảnh chụp JD (rất phổ biến trên Facebook) → Claude đọc ảnh → trích xuất như JD text (xem mục 8.6) | 11 |

### 3.4. Nice-to-have ⭐ (chỉ làm nếu còn thời gian)

| ID | Tính năng | Tuần gợi ý |
|---|---|---|
| N1 | RAG trên ghi âm: hỏi lại các buổi mock cũ ("lần trước mình trả lời câu system design thế nào?"); ghi âm kể dự án → tự sinh nháp STAR story | 12 |
| N6 | Voice nâng cao: tự phát hiện ngừng nói (VAD) thay cho bấm-giữ-để-nói; giọng đọc tự nhiên hơn qua cloud TTS | sau 3 tháng |
| N7 | RAG trên video (chỉ tìm hiểu, không làm trong 3 tháng) | sau 3 tháng |
| N2 | Gợi ý chỉnh bullet CV theo từng JD | 11 |
| N3 | Bookmarklet: bấm 1 nút trên trình duyệt để gửi JD vào hệ thống | 11 |
| N4 | Báo cáo tuần gửi qua email / Telegram | 12 |
| N5 | Gợi ý kế hoạch học tập từ "kỹ năng thiếu" phổ biến nhất | 12 |

### 3.5. KHÔNG làm (để giữ đơn giản)
- ❌ Crawl LinkedIn / Facebook
- ❌ Multi-user, phân quyền
- ❌ Mobile app
- ❌ Fine-tune model
- ❌ Agent tự động apply job

---

## 4. KIẾN TRÚC & TECH STACK

### 4.1. Sơ đồ kiến trúc

```
                ┌──────────────────────────────┐
                │   React (Vite) — Frontend    │
                │ Inbox | Job | Dashboard |    │
                │ Tracker | Interview | Profile│
                └──────────────┬───────────────┘
                               │ REST/JSON
                ┌──────────────▼───────────────┐
                │      FastAPI — Backend       │
                │  api/ → services/ → db/      │
                │              │               │
                │        ┌─────▼─────┐         │
                │        │   ai/     │──────────────► Claude API
                │        │ extract   │         │      (Haiku / Sonnet)
                │        │ score     │         │
                │        │ rag       │──────────────► Embedding (bge-m3 local
                │        └───────────┘         │       hoặc Voyage AI)
                │                              │
                │  ingest/ (Gmail, URL)  ◄─────┼──── APScheduler (7h sáng)
                └──────────────┬───────────────┘
                               │
                ┌──────────────▼───────────────┐
                │ PostgreSQL 16 + pgvector     │
                │ jobs | profile | stories |   │
                │ applications | ai_calls      │
                └──────────────────────────────┘
```

### 4.2. Tech stack & lý do chọn

| Lớp | Công nghệ | Lý do (dùng để trả lời phỏng vấn) |
|---|---|---|
| Backend | Python 3.12 + FastAPI | Target công ty dùng Python/Java; hệ sinh thái AI là Python; FastAPI có type hints + tự sinh OpenAPI docs |
| Validate | Pydantic v2 | Schema dùng chung cho API và structured output của LLM |
| ORM | SQLAlchemy 2.0 + Alembic | Chuẩn công nghiệp, có migration |
| DB | PostgreSQL 16 + pgvector | 1 DB cho cả dữ liệu quan hệ, full-text search và vector → dễ vận hành |
| LLM | Claude API (`anthropic` Python SDK) | `claude-haiku-5-5` cho trích xuất (rẻ, nhanh); `claude-sonnet-5-5` cho phân tích & phỏng vấn (chất lượng cao) |
| Embedding | `BAAI/bge-m3` (sentence-transformers, chạy local) | Miễn phí, hỗ trợ tiếng Việt + tiếng Anh. Dự phòng: Voyage AI |
| Scheduler | APScheduler (chạy trong process FastAPI) | Đơn giản, chưa cần Celery/Redis |
| Lấy nội dung URL | `httpx` + `trafilatura` | Trích text chính từ trang web |
| Gmail | Gmail API (OAuth, quyền read-only) | Nguồn hợp lệ, ổn định |
| Frontend | React 18 + Vite + TypeScript + TanStack Query + Tailwind | Thế mạnh sẵn có, làm nhanh |
| Biểu đồ | Recharts | Đơn giản |
| Test | pytest (BE), Vitest (FE) | |
| Lint/format | ruff (BE), eslint + prettier (FE) | |
| Quản lý package | `uv` (Python), `npm` (FE) | `uv` nhanh, đơn giản |
| CI | GitHub Actions | |
| Deploy | Docker Compose + Caddy (HTTPS tự động) trên VPS ~5 USD/tháng | |

### 4.3. Quyết định kiến trúc quan trọng (ADR) — viết vào `docs/decisions/`

| ADR | Quyết định | Lý do ngắn |
|---|---|---|
| 001 | Modular monolith thay vì microservices | 1 người, 1 sản phẩm; tách module rõ để sau này tách service nếu cần |
| 002 | Không crawl LinkedIn, dùng email alert | Tuân thủ ToS, ổn định, ít bảo trì |
| 003 | pgvector thay vì vector DB riêng (Pinecone, Qdrant) | Dữ liệu nhỏ (< 10.000 bản ghi), giảm 1 hệ thống phải vận hành |
| 004 | Gọi Claude SDK trực tiếp, không dùng LangChain | Ít abstraction, dễ debug, dễ giải thích |
| 005 | Haiku cho trích xuất, Sonnet cho suy luận | Tối ưu chi phí/chất lượng theo từng tác vụ |
| 006 | Chấm điểm = rule + LLM | Rule cho thứ đo được (lương, địa điểm), LLM cho thứ cần hiểu ngữ nghĩa |
| 007 | Hybrid search (full-text + vector) | Vector search yếu với từ khóa chính xác như "NestJS", "Kafka" |

---

## 5. CẤU TRÚC THƯ MỤC

```
job-copilot/
├── README.md
├── docker-compose.yml            # db, backend, frontend, caddy
├── docker-compose.dev.yml        # chỉ db cho môi trường dev
├── .env.example                  # ANTHROPIC_API_KEY, DATABASE_URL, APP_PASSWORD...
├── .github/workflows/ci.yml
│
├── backend/
│   ├── pyproject.toml
│   ├── alembic.ini
│   ├── alembic/versions/
│   ├── app/
│   │   ├── main.py               # tạo FastAPI app, mount routers, scheduler
│   │   ├── core/
│   │   │   ├── config.py         # pydantic-settings đọc .env
│   │   │   ├── logging.py
│   │   │   └── security.py       # Basic auth / password đơn giản
│   │   ├── db/
│   │   │   ├── session.py
│   │   │   └── models.py         # SQLAlchemy models
│   │   ├── schemas/              # Pydantic request/response
│   │   │   ├── job.py
│   │   │   ├── profile.py
│   │   │   ├── application.py
│   │   │   └── interview.py
│   │   ├── api/                  # Routers — CHỈ nhận request, gọi service
│   │   │   ├── jobs.py
│   │   │   ├── profile.py
│   │   │   ├── applications.py
│   │   │   ├── stats.py
│   │   │   ├── stories.py
│   │   │   └── interview.py
│   │   ├── services/             # Logic nghiệp vụ
│   │   │   ├── job_service.py
│   │   │   ├── scoring.py        # rule-based score
│   │   │   ├── dedupe.py
│   │   │   ├── stats_service.py
│   │   │   └── skill_normalizer.py  # "ReactJS" = "React.js" = "react"
│   │   ├── ai/                   # MỌI thứ liên quan LLM nằm ở đây
│   │   │   ├── client.py         # wrapper: retry, timeout, log token & chi phí
│   │   │   ├── prompts/
│   │   │   │   ├── extract_jd_v1.md
│   │   │   │   ├── extract_jd_v2.md
│   │   │   │   ├── fit_analysis_v1.md
│   │   │   │   ├── interview_questions_v1.md
│   │   │   │   └── mock_interviewer_v1.md
│   │   │   ├── extract.py        # JD text → JobExtraction (tool use)
│   │   │   ├── fit.py            # JD + profile → phân tích phù hợp
│   │   │   ├── embeddings.py
│   │   │   ├── retrieval.py      # hybrid search
│   │   │   ├── interview.py      # sinh câu hỏi, gợi ý trả lời
│   │   │   ├── mock.py           # hội thoại mock interview (streaming)
│   │   │   ├── vision.py         # ảnh → text (OCR + mô tả) bằng Claude
│   │   │   └── speech.py         # STT (faster-whisper); TTS làm ở trình duyệt
│   │   ├── ingest/
│   │   │   ├── manual.py
│   │   │   ├── url_fetch.py
│   │   │   ├── gmail_client.py
│   │   │   └── parsers/          # linkedin_alert.py, topcv_alert.py, itviec_alert.py
│   │   └── jobs_scheduler.py     # APScheduler: 7h sáng lấy email
│   ├── evals/
│   │   ├── dataset/labeled_jds.jsonl   # 40 JD + nhãn đúng
│   │   ├── run_extract_eval.py
│   │   ├── run_retrieval_eval.py
│   │   └── reports/                    # kết quả từng lần chạy (markdown)
│   └── tests/
│       ├── conftest.py
│       ├── test_scoring.py
│       ├── test_dedupe.py
│       ├── test_skill_normalizer.py
│       ├── test_extract.py       # mock Claude
│       └── test_api_jobs.py
│
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   └── src/
│       ├── api/                  # client gọi backend
│       ├── pages/
│       │   ├── InboxPage.tsx
│       │   ├── JobDetailPage.tsx
│       │   ├── DashboardPage.tsx
│       │   ├── TrackerPage.tsx
│       │   ├── StoriesPage.tsx
│       │   ├── InterviewPrepPage.tsx
│       │   └── ProfilePage.tsx
│       ├── components/
│       └── main.tsx
│
└── docs/
    ├── architecture.md
    ├── decisions/                # 001-...md đến 007-...md
    ├── backlog.md
    ├── weekly-reviews/           # 2026-W50.md ...
    └── interview/
        ├── pitch-2-phut.md
        ├── star-stories.md
        └── qa-ky-thuat.md
```

**Quy tắc phân lớp (nói được khi phỏng vấn):**
- `api/` không chứa logic, chỉ validate + gọi `services/`.
- `services/` không biết về HTTP.
- `ai/` là lớp "adapter" bên ngoài — thay Claude bằng model khác chỉ sửa `ai/client.py`.
- Mọi lời gọi LLM đều đi qua `ai/client.py` → có log chi phí tập trung.

---

## 6. THIẾT KẾ DỮ LIỆU

### 6.1. Các bảng

```sql
-- Tin tuyển dụng
CREATE TABLE jobs (
  id              SERIAL PRIMARY KEY,
  source          VARCHAR(30) NOT NULL,      -- manual | url | linkedin_email | topcv_email | itviec_email
  source_url      TEXT,
  raw_text        TEXT NOT NULL,
  content_hash    CHAR(64) UNIQUE NOT NULL,  -- sha256 của text đã chuẩn hóa → chống trùng
  title           TEXT,
  company         TEXT,
  location        TEXT,                      -- "Hà Nội - Cầu Giấy"
  work_mode       VARCHAR(10),               -- onsite | hybrid | remote | unknown
  level           VARCHAR(15),               -- intern | fresher | junior | middle | senior | lead | unknown
  salary_min      INTEGER,                   -- đơn vị: triệu VND/tháng (gross)
  salary_max      INTEGER,
  salary_currency VARCHAR(3),
  salary_raw      TEXT,                      -- "Up to 2000$", "Thỏa thuận"
  years_exp_min   SMALLINT,
  skills_required TEXT[],                    -- đã chuẩn hóa: {python, fastapi, postgresql}
  skills_nice     TEXT[],
  company_type    VARCHAR(15),               -- product | outsource | startup | bank | unknown
  red_flags       TEXT[],
  green_flags     TEXT[],
  summary_vi      TEXT,
  rule_score      SMALLINT,                  -- 0–100
  ai_score        SMALLINT,                  -- 0–100
  final_score     SMALLINT,
  fit_analysis    JSONB,                     -- {strengths:[], gaps:[], advice:""}
  extraction_ver  VARCHAR(20),               -- "extract_jd_v2" → biết dữ liệu do prompt nào tạo
  posted_at       DATE,
  created_at      TIMESTAMPTZ DEFAULT now(),
  search_tsv      TSVECTOR                   -- full-text search
);
CREATE INDEX ON jobs USING GIN (skills_required);
CREATE INDEX ON jobs USING GIN (search_tsv);

-- Hồ sơ cá nhân (1 dòng)
CREATE TABLE profile (
  id                 SERIAL PRIMARY KEY,
  full_cv_text       TEXT,
  skills             JSONB,     -- [{"name":"react","level":4},{"name":"python","level":2}]
  target_roles       TEXT[],    -- {backend, fullstack, ai engineer}
  salary_expect_min  INTEGER,   -- triệu VND
  preferred_locations TEXT[],   -- {Cầu Giấy, Nam Từ Liêm, remote}
  preferred_company_types TEXT[],
  dealbreakers       TEXT[],    -- {"làm thứ 7 bắt buộc", "OT không lương"}
  updated_at         TIMESTAMPTZ DEFAULT now()
);

-- Câu chuyện dự án (STAR) — nguồn cho RAG
CREATE TABLE stories (
  id          SERIAL PRIMARY KEY,
  project     TEXT NOT NULL,
  title       TEXT NOT NULL,          -- "Tối ưu API giảm latency 60%"
  situation   TEXT, task TEXT, action TEXT, result TEXT,
  metrics     TEXT,                   -- "p95 từ 1.2s xuống 450ms"
  tech        TEXT[],
  tags        TEXT[],                 -- {leadership, conflict, performance, failure}
  embedding   VECTOR(1024),           -- bge-m3 = 1024 chiều
  created_at  TIMESTAMPTZ DEFAULT now()
);
CREATE INDEX ON stories USING hnsw (embedding vector_cosine_ops);

-- Ứng tuyển
CREATE TABLE applications (
  id          SERIAL PRIMARY KEY,
  job_id      INTEGER NOT NULL UNIQUE REFERENCES jobs(id) ON DELETE CASCADE, -- 1 JD = 1 thẻ
  status      VARCHAR(15) NOT NULL DEFAULT 'saved', -- saved|applied|screening|interview|offer|rejected|ghosted
  applied_at  DATE,                       -- tự điền ngày hôm nay khi chuyển sang applied+ nếu đang trống
  next_step   TEXT,
  next_date   DATE,
  notes       TEXT,
  status_changed_at TIMESTAMPTZ DEFAULT now(), -- "số ngày ở cột hiện tại" (đỏ > 14 ngày)
  created_at  TIMESTAMPTZ DEFAULT now(),
  updated_at  TIMESTAMPTZ DEFAULT now()
);

-- Lịch sử đổi trạng thái (T-024) — nguồn cho phễu và KPI. Chỉ thêm, không sửa.
CREATE TABLE application_events (
  id             SERIAL PRIMARY KEY,
  application_id INTEGER NOT NULL REFERENCES applications(id) ON DELETE CASCADE,
  from_status    VARCHAR(15),             -- NULL = lúc tạo
  to_status      VARCHAR(15) NOT NULL,
  created_at     TIMESTAMPTZ DEFAULT now()
);

-- Lịch sử triage ở Inbox (T-028a) — nguồn cho KPI U1 (thời gian ra quyết định) và U2. Chỉ thêm.
CREATE TABLE job_status_events (
  id              SERIAL PRIMARY KEY,
  job_id          INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  from_status     VARCHAR(10) NOT NULL,     -- new | saved | ignored
  to_status       VARCHAR(10) NOT NULL,
  suggested_apply BOOLEAN,                  -- gợi ý should_apply lúc quyết định (NULL tới khi có T-023)
  created_at      TIMESTAMPTZ DEFAULT now()
);

-- Tài liệu chuẩn bị phỏng vấn
CREATE TABLE interview_preps (
  id          SERIAL PRIMARY KEY,
  job_id      INTEGER REFERENCES jobs(id) ON DELETE CASCADE,
  content     JSONB,     -- [{question, why_asked, suggested_answer, story_ids:[]}]
  created_at  TIMESTAMPTZ DEFAULT now()
);

-- Log mọi lời gọi AI → theo dõi chi phí & chất lượng
CREATE TABLE ai_calls (
  id             SERIAL PRIMARY KEY,
  task           VARCHAR(40),      -- extract_jd | fit_analysis | interview_questions
  model          VARCHAR(40),
  prompt_version VARCHAR(30),
  input_tokens   INTEGER,
  output_tokens  INTEGER,
  cache_read_tokens INTEGER,
  cost_usd       NUMERIC(10,6),
  latency_ms     INTEGER,
  success        BOOLEAN,
  error          TEXT,
  created_at     TIMESTAMPTZ DEFAULT now()
);
```

### 6.2. Bảng chuẩn hóa kỹ năng (`skill_normalizer.py`)
Bắt đầu bằng 1 dict đơn giản ~80 mục, bổ sung dần:
```python
ALIASES = {
  "reactjs": "react", "react.js": "react",
  "nodejs": "nodejs", "node.js": "nodejs", "node": "nodejs",
  "nestjs": "nestjs", "nest.js": "nestjs",
  "postgres": "postgresql", "psql": "postgresql",
  "k8s": "kubernetes",
  "llm": "llm", "large language model": "llm",
  "rag": "rag", "retrieval augmented generation": "rag",
  "spring": "spring boot", "springboot": "spring boot",
  # ...
}
```

---

## 7. THIẾT KẾ API

| Method | Endpoint | Mô tả | Tuần |
|---|---|---|---|
| GET | `/health` | Kiểm tra sống | 1 |
| POST | `/jobs` | Body `{text?, url?}` → lấy nội dung, trích xuất, chấm điểm, lưu | 2 |
| GET | `/jobs` | Query: `min_score, skill, level, status, q, page` | 2 |
| GET | `/jobs/{id}` | Chi tiết JD | 2 |
| POST | `/jobs/{id}/reanalyze` | Chạy lại với prompt mới | 6 |
| DELETE | `/jobs/{id}` | Xóa | 2 |
| GET/PUT | `/profile` | Xem/sửa hồ sơ | 3 |
| POST | `/jobs/{id}/fit` | Phân tích phù hợp bằng Sonnet | 3 |
| GET/POST/PATCH | `/applications` | Tracker (+ `GET/DELETE /applications/{id}`; 409 nếu JD đã có thẻ) | 4 |
| GET | `/applications/funnel` | Phễu saved→applied→screening→interview→offer: số đã tới mỗi bước + tỉ lệ chuyển đổi | 4 |
| POST | `/ingest/gmail/run` | Chạy lấy email thủ công | 5 |
| GET | `/stats/skills?weeks=8` | Top kỹ năng theo tuần | 6 |
| GET | `/stats/salary?skill=python` | Phân bố lương | 6 |
| GET | `/stats/ai-cost` | Tổng chi phí AI theo ngày | 6 |
| GET | `/stats/today` | 4 thẻ KPI trang Hôm nay (JD mới từ hôm qua, rất hợp ≥ 80, PV sắp tới, apply tuần này / 10), giờ VN | 7 |
| CRUD | `/stories` | Kho câu chuyện STAR | 7 |
| POST | `/jobs/{id}/interview-prep` | Sinh bộ câu hỏi + gợi ý trả lời | 8 |
| POST | `/mock-interview/{job_id}/sessions` | Bắt đầu 1 buổi mock | 10 |
| POST | `/mock-interview/sessions/{id}/message` | Gửi câu trả lời (text) → nhận câu hỏi tiếp theo (streaming SSE) | 10 |
| POST | `/speech/transcribe` | Upload audio (webm/wav) → text (STT) | 10 |
| POST | `/mock-interview/sessions/{id}/finish` | Kết thúc → chấm điểm theo rubric | 10 |
| POST | `/jobs/from-image` | Upload ảnh JD → OCR bằng Claude → luồng trích xuất như `/jobs` | 11 |
| POST | `/media` ⭐ | Upload ảnh/audio cho story → chuyển thành text + embed | 12 |

---

## 8. THIẾT KẾ PHẦN AI

### 8.1. Wrapper chung `ai/client.py`
Chức năng bắt buộc:
- Gọi `anthropic.Anthropic().messages.create(...)`
- Retry 3 lần với exponential backoff khi lỗi 429/5xx
- Timeout 60 giây
- Ghi 1 dòng vào bảng `ai_calls` (task, model, prompt_version, token, chi phí, latency)
- Bật prompt caching cho phần system prompt dài (profile, hướng dẫn)
- Đọc giá model từ config (không hard-code trong logic) — kiểm tra giá hiện hành trên trang pricing của Anthropic

### 8.2. Tác vụ 1 — Trích xuất JD (Haiku, structured output qua tool use)

**Input:** text JD (tiếng Việt hoặc tiếng Anh)
**Output:** đúng schema Pydantic:

```python
class JobExtraction(BaseModel):
    title: str
    company: str | None
    location: str | None
    work_mode: Literal["onsite", "hybrid", "remote", "unknown"]
    level: Literal["intern","fresher","junior","middle","senior","lead","unknown"]
    salary_min_million_vnd: int | None
    salary_max_million_vnd: int | None
    salary_raw: str | None
    years_exp_min: int | None
    skills_required: list[str]
    skills_nice: list[str]
    company_type: Literal["product","outsource","startup","bank","unknown"]
    red_flags: list[str]     # "OT thường xuyên", "làm thứ 7", "lương thỏa thuận"...
    green_flags: list[str]   # "review code", "13th month salary", "remote linh hoạt"...
    summary_vi: str          # tóm tắt 2–3 câu tiếng Việt
```

**Cách làm:**
- Định nghĩa 1 tool `save_job_extraction` với `input_schema = JobExtraction.model_json_schema()`
- Ép model gọi tool bằng `tool_choice={"type":"tool","name":"save_job_extraction"}`
- Validate output bằng Pydantic. Nếu lỗi → gửi lại kèm thông báo lỗi (tối đa 1 lần).
- Quy đổi USD → triệu VND bằng **code** (tỷ giá trong config), KHÔNG để LLM tự tính.

**Khung prompt `extract_jd_v1.md`:**
```
Bạn là chuyên gia phân tích tin tuyển dụng IT tại Việt Nam.
Nhiệm vụ: trích xuất thông tin từ JD dưới đây và gọi tool save_job_extraction.

Quy tắc:
- Không bịa. Thông tin không có trong JD → null hoặc "unknown".
- Lương: ghi nguyên văn vào salary_raw. Chỉ điền min/max nếu JD có số cụ thể.
  Nếu là USD, để nguyên số USD trong salary_raw và để min/max = null (code sẽ quy đổi).
- skills: viết thường, tên phổ biến (vd "react", "nodejs", "postgresql").
- red_flags: chỉ ghi khi JD thực sự có dấu hiệu, kèm trích dẫn ngắn.
- level: suy ra từ số năm kinh nghiệm nếu JD không ghi rõ
  (0–1 năm: junior/fresher, 2–4: middle, 5+: senior).

<jd>
{jd_text}
</jd>
```

### 8.3. Tác vụ 2 — Chấm điểm phù hợp (rule + Sonnet)

**Rule score (code thuần, 0–100):**

| Thành phần | Trọng số | Cách tính |
|---|---|---|
| Kỹ năng khớp | 40 | (số skill_required bạn có / tổng skill_required) × 40 |
| Lương | 20 | salary_max ≥ kỳ vọng → 20; không ghi lương → 10; thấp hơn → 0 |
| Level | 15 | đúng level mục tiêu → 15; lệch 1 bậc → 8; lệch nhiều → 0 |
| Địa điểm / hình thức | 10 | nằm trong danh sách ưa thích → 10 |
| Loại công ty | 10 | nằm trong danh sách ưa thích → 10 |
| Red flags | −5 mỗi cái | tối đa −20 |
| Dealbreaker | → điểm = 0 | |

**AI score (Sonnet, chỉ chạy khi rule_score ≥ 50 để tiết kiệm):**
Prompt nhận profile + JD → trả về `{score, strengths[], gaps[], advice, should_apply: bool}`.

**Final score** = 0.6 × rule_score + 0.4 × ai_score.

### 8.4. Tác vụ 3 — RAG chuẩn bị phỏng vấn (Sonnet)

**Luồng:**
1. Từ JD → Sonnet sinh 10 câu hỏi dự đoán (kỹ thuật + hành vi + sản phẩm), mỗi câu có `why_asked`.
2. Với mỗi câu hỏi → **hybrid retrieval** trên bảng `stories`:
   - Vector search (cosine trên embedding bge-m3) → top 5
   - Full-text search Postgres → top 5
   - Gộp bằng Reciprocal Rank Fusion (RRF) → top 3
3. Sonnet viết gợi ý trả lời **chỉ dựa trên các story được truy xuất**, trích `story_id`. Nếu không có story phù hợp → ghi rõ "Bạn chưa có câu chuyện cho câu này — nên chuẩn bị thêm".
4. Lưu vào `interview_preps`.

**Vì sao điều này quan trọng khi phỏng vấn:** bạn giải thích được (1) vì sao hybrid, (2) RRF là gì, (3) cách chống hallucination bằng cách bắt trích nguồn, (4) cách đo chất lượng retrieval.

### 8.5. Eval (đo chất lượng) — điểm khác biệt lớn nhất

**Eval trích xuất (tuần 6, chạy lại tuần 10):**
- Gán nhãn tay 40 JD (đa dạng: VN/EN, có/không lương, junior/senior, product/outsource).
- Chỉ số:
  | Trường | Cách đo |
  |---|---|
  | title, company, level, work_mode, company_type | Exact match accuracy |
  | salary_min/max | Đúng nếu sai lệch ≤ 1 triệu |
  | skills_required | Precision, Recall, F1 |
  | red_flags | Recall (có bắt được không) |
- Mục tiêu: v1 ghi nhận baseline → v2 cải thiện ≥ 10 điểm % ở trường yếu nhất. Mục tiêu cuối: accuracy trung bình ≥ 90%.
- Lưu báo cáo vào `evals/reports/YYYY-MM-DD-extract-v2.md`.

**Eval retrieval (tuần 8):**
- Viết 20 câu hỏi phỏng vấn + ghi tay story đúng cho mỗi câu.
- Đo Recall@3: so sánh vector-only vs. full-text-only vs. hybrid.
- Đây chính là bằng chứng cho ADR-007.

### 8.6. RAG đa phương thức: khi tài liệu là ảnh, giọng nói, video

#### Nguyên lý cốt lõi (hiểu cái này là hiểu hết)
RAG luôn có 2 bước:
1. **Tìm (Retrieve):** tìm đoạn dữ liệu liên quan đến câu hỏi → cần một dạng **so sánh được** (text để full-text search, vector để semantic search).
2. **Trả lời (Generate):** đưa các đoạn tìm được vào LLM để trả lời.

→ Với ảnh, âm thanh, video, câu hỏi chỉ là: **làm sao biến chúng thành thứ tìm được, và khi trả lời thì đưa gì cho LLM?**

Lưu ý: Claude API nhận đầu vào **text, ảnh và PDF**, nhưng không nhận trực tiếp file âm thanh/video (kiểm tra lại docs Anthropic tại thời điểm làm). Vì vậy âm thanh phải chuyển thành text trước (Speech-to-Text).

#### 3 cách làm

| Cách | Mô tả | Ưu điểm | Nhược điểm |
|---|---|---|---|
| **A. Chuyển hết sang text** | Ảnh → Claude đọc ảnh (OCR + mô tả). Audio → STT ra transcript. Video → transcript + mô tả các khung hình | Đơn giản nhất; dùng lại 100% pipeline RAG text đã có; dễ debug (đọc được text) | Mất một phần thông tin thị giác (màu sắc, bố cục, chi tiết nhỏ) |
| **B. Embedding đa phương thức** | Dùng model như CLIP/SigLIP (chạy local) hoặc embedding multimodal của Voyage AI → ảnh và text nằm chung một không gian vector → gõ chữ tìm ra ảnh | Tìm được ảnh không có chữ (sơ đồ, giao diện) | Thêm model; chất lượng với tiếng Việt thường kém hơn |
| **C. Kết hợp (khuyến nghị)** | **Tìm** bằng text của cách A; khi **trả lời** thì gửi kèm **ảnh gốc** cho Claude | Tìm chính xác + Claude vẫn "nhìn" được ảnh thật khi trả lời | Tốn token hơn khi gửi ảnh |

→ **Job Copilot dùng cách A cho audio và cách C cho ảnh.** Cách B chỉ cần nhắc tới khi phỏng vấn để cho thấy bạn biết các lựa chọn và vì sao không chọn.

#### Luồng xử lý ẢNH
```
Upload ảnh ──► lưu file (media/) ──► Claude Haiku đọc ảnh
                                     prompt: "Chép lại toàn bộ chữ trong ảnh (OCR),
                                              sau đó mô tả nội dung ảnh trong 2-3 câu"
                                          │
                                          ▼
                              derived_text ──► chunk + embed ──► media_chunks
                                                                   (source = ảnh nào)
Khi trả lời: chunk tìm được đến từ ảnh ──► gửi kèm ẢNH GỐC cho Claude Sonnet
```
**Ứng dụng trong Job Copilot:**
- JD dạng ảnh đăng trên các group Facebook → OCR → đi vào luồng trích xuất JD như bình thường (F15).
- Ảnh chụp màn hình sản phẩm cũ, sơ đồ kiến trúc → đính kèm story → khi chuẩn bị phỏng vấn, AI gợi ý "hãy vẽ lại sơ đồ này".

#### Luồng xử lý GIỌNG NÓI
```
File audio ──► STT (faster-whisper) ──► transcript CÓ TIMESTAMP từng đoạn
                                           [00:00–00:07] "Em xin giới thiệu..."
                                           [00:07–00:15] "Dự án đầu tiên là..."
                                                 │
                                                 ▼
             chunk theo thời gian (30–60 giây, chồng lấn 5 giây) hoặc theo lượt nói
                                                 │
                                                 ▼
             embed + lưu start_sec, end_sec ──► khi trả lời trích dẫn "phút 03:15"
```
- **STT khuyến nghị:** `faster-whisper` (chạy local trên backend, miễn phí, hỗ trợ tiếng Việt và tiếng Anh). Model `small`/`medium` đủ cho CPU; `large-v3` chính xác hơn nhưng chậm nếu không có GPU. Có thể thử thêm các model Whisper đã fine-tune cho tiếng Việt (vd. PhoWhisper) nếu kết quả tiếng Việt chưa tốt.
- **Ứng dụng:** ghi âm mock interview → hỏi lại "lần trước mình trả lời câu về system design thế nào?" (N1); ghi âm kể lại dự án cũ → AI tự soạn nháp STAR story.

#### Luồng xử lý VIDEO (để hiểu và trả lời phỏng vấn — không làm trong 3 tháng)
Video = **âm thanh + chuỗi hình ảnh theo thời gian**, nên ghép 2 luồng trên:
```
Video ──► ffmpeg tách audio ──► STT ──► transcript có timestamp
      └─► ffmpeg tách khung hình (mỗi 5–10 giây, hoặc khi chuyển cảnh)
              ──► Claude mô tả từng khung hình
                         │
                         ▼
Ghép theo thời gian thành SEGMENT:
  [00:30–01:00] Lời nói: "..."  |  Hình ảnh: "slide sơ đồ kiến trúc 3 lớp..."
                         │
                         ▼
Embed từng segment ──► truy vấn trả về segment + timestamp ──► nhảy tới đúng đoạn video
```
Cái khó của video: chi phí (nhiều khung hình = nhiều lần gọi model đọc ảnh), chọn khung hình nào là quan trọng, và đồng bộ lời nói với hình ảnh.

#### Thiết kế dữ liệu bổ sung
```sql
-- File gốc (ảnh / audio / video)
CREATE TABLE media_assets (
  id           SERIAL PRIMARY KEY,
  kind         VARCHAR(10) NOT NULL,     -- image | audio | video
  file_path    TEXT NOT NULL,            -- media/2027/02/abc.webm
  mime_type    VARCHAR(50),
  owner_type   VARCHAR(20),              -- job | story | mock_session
  owner_id     INTEGER,
  derived_text TEXT,                     -- OCR / transcript đầy đủ
  duration_sec INTEGER,                  -- với audio/video
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Các đoạn đã chia nhỏ để tìm kiếm
CREATE TABLE media_chunks (
  id         SERIAL PRIMARY KEY,
  asset_id   INTEGER REFERENCES media_assets(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  start_sec  REAL,                       -- null nếu là ảnh
  end_sec    REAL,
  embedding  VECTOR(1024),
  search_tsv TSVECTOR
);
CREATE INDEX ON media_chunks USING hnsw (embedding vector_cosine_ops);
```
Hàm `retrieval.py` tìm trên cả `stories` và `media_chunks`, rồi gộp kết quả bằng RRF như mục 8.4.

#### Câu hỏi phỏng vấn bạn sẽ trả lời được
- "Làm RAG với tài liệu có ảnh thì sao?" → 3 cách A/B/C + vì sao chọn C.
- "Chunk audio thế nào?" → theo thời gian, có chồng lấn, giữ timestamp để trích dẫn.
- "Video thì sao?" → tách audio + keyframe, ghép thành segment theo thời gian, nói rõ chỗ khó về chi phí.

### 8.7. Trò chuyện bằng giọng nói (Voice mock interview)

#### Pipeline
```
 🎤 Micro (trình duyệt)
     │  bấm-giữ-để-nói (push-to-talk), MediaRecorder ghi file webm
     ▼
 [STT] POST /speech/transcribe ── faster-whisper ──► text câu trả lời của bạn
     ▼
 [LLM] Claude Sonnet, streaming (SSE) ── đóng vai CTO/Tech Lead theo JD
     ▼  ngay khi có câu hoàn chỉnh (gặp dấu . ? !) thì đọc luôn câu đó
 [TTS] speechSynthesis của trình duyệt ──► 🔊 loa
     ▼
 Lưu: audio + transcript từng lượt ──► media_assets (dùng cho RAG ở N1)
```

#### Lựa chọn công nghệ

| Thành phần | Bắt đầu (miễn phí, đơn giản) | Nâng cấp sau |
|---|---|---|
| Ghi âm | `MediaRecorder` API, **bấm giữ nút để nói** | Tự phát hiện ngừng nói (VAD, vd. thư viện `@ricky0123/vad-web`) |
| STT | `faster-whisper` trên backend | Cloud STT (Google, Azure, các nhà cung cấp Việt Nam) nếu cần nhanh hơn |
| Dự phòng STT | Web Speech API `SpeechRecognition` (chỉ chạy tốt trên Chrome, audio được gửi tới server Google) — dùng để làm prototype ngày đầu | |
| LLM | Claude Sonnet, streaming | Haiku cho lượt hỏi ngắn để giảm độ trễ |
| TTS | `window.speechSynthesis` của trình duyệt (giọng tiếng Việt tùy hệ điều hành; tiếng Anh thường có sẵn) | Cloud TTS (Azure, Google, ElevenLabs...) để giọng tự nhiên hơn |

#### Vì sao chọn "bấm giữ để nói" trước
- Không phải xử lý chuyện AI ngắt lời khi bạn đang ngập ngừng suy nghĩ (rất hay xảy ra khi phỏng vấn).
- Không bị loa vọng lại vào micro (echo).
- Code đơn giản hơn nhiều. VAD để làm sau.

#### Mục tiêu độ trễ: < 3 giây từ lúc bạn thả nút đến lúc AI bắt đầu nói
| Bước | Ngân sách | Cách đạt |
|---|---|---|
| Upload + STT | ~1–1.5s | Câu trả lời ngắn; model `small` trên CPU |
| Claude ra câu đầu tiên | ~1s | Streaming; system prompt có prompt caching |
| TTS câu đầu | ~0.3s | Trình duyệt đọc ngay, không chờ hết câu trả lời |

#### Prompt `mock_interviewer_v1.md` (khung)
```
Bạn là {role: CTO | Tech Lead | HR} của công ty {company}, đang phỏng vấn ứng viên
cho vị trí trong JD dưới đây. Ngôn ngữ: {vi | en}.
- Mỗi lượt chỉ hỏi 1 câu, ngắn gọn (vì sẽ được đọc thành giọng nói, không dùng markdown,
  không dùng gạch đầu dòng).
- Nếu câu trả lời mơ hồ hoặc thiếu số liệu, hỏi dồn tối đa 2 lần.
- Sau 8–10 câu hỏi, nói "Cảm ơn bạn, buổi phỏng vấn kết thúc".
<jd>...</jd>
<candidate_profile>...</candidate_profile>
```
Khi `finish`: gửi toàn bộ transcript cho Sonnet chấm theo rubric (rõ ràng, có số liệu, có nói về đánh đổi, có ownership, tiếng Anh nếu buổi bằng tiếng Anh), mỗi tiêu chí 1–5 + 3 điểm cần cải thiện.

#### Câu hỏi phỏng vấn bạn sẽ trả lời được
- "Làm voice assistant thì độ trễ nằm ở đâu, tối ưu thế nào?" → bảng ngân sách độ trễ + streaming + đọc theo từng câu.
- "Push-to-talk vs VAD?" → đánh đổi giữa trải nghiệm và độ phức tạp.
- "Quyền riêng tư?" → STT chạy local, audio không gửi ra ngoài (trừ khi dùng Web Speech API).

---

## 14. BỘ TIÊU CHÍ "JOB NGON"

### 14.1. Bảng đánh giá

| Tiêu chí | ✅ Tốt | ⚠️ Trung bình | 🚩 Tránh |
|---|---|---|---|
| Lương | Có khoảng lương rõ | "Up to", "Thỏa thuận" nhưng công ty uy tín | Thỏa thuận + JD sơ sài |
| Loại công ty | Product, có sản phẩm AI thật | Outsource lớn, dự án ổn định | Body-shopping, dự án không rõ |
| Mô tả công việc | Trách nhiệm + stack cụ thể | Hơi chung chung | 1 người làm FE+BE+DevOps+AI+Test |
| AI thật hay "trend"? | Có nói về data, eval, production, MLOps | Có dùng API LLM | Chỉ "biết dùng ChatGPT" |
| Văn hóa | Code review, CI/CD, mentor | Không nhắc | "Chịu áp lực cao", "sẵn sàng OT", làm T7 |
| Quy trình tuyển | 2–4 vòng, có phản hồi | Nhiều vòng | Yêu cầu đóng phí, bài test 1 tuần không lương |
| Phúc lợi | Lương tháng 13, bảo hiểm full lương, review lương 2 lần/năm | Có cơ bản | Đóng BH trên lương tối thiểu |

### 14.2. Câu hỏi nên hỏi nhà tuyển dụng
1. "Team hiện có bao nhiêu người, ai là người em sẽ làm việc trực tiếp?"
2. "Sản phẩm AI hiện đang ở production chưa, có bao nhiêu người dùng?"
3. "Một ngày làm việc điển hình của vị trí này?"
4. "Đánh giá hiệu suất và review lương thế nào?"
5. "Vì sao vị trí này đang tuyển?" (mới mở hay có người nghỉ)

---

## 15. CHUẨN BỊ PHỎNG VẤN

### 15.1. Pitch 2 phút về Job Copilot (luyện thuộc, cả tiếng Việt và tiếng Anh)

```
[Vấn đề – 20s]   Khi tìm việc, tôi mất 1–2 giờ mỗi ngày đọc JD trên nhiều trang,
                 và không biết job nào thật sự phù hợp hay kỹ năng nào đang thiếu.
[Giải pháp – 30s] Tôi build Job Copilot: tự lấy JD từ email alert, dùng Claude trích xuất
                 thành dữ liệu có cấu trúc, chấm điểm phù hợp, và chuẩn bị câu hỏi
                 phỏng vấn bằng RAG trên chính các dự án tôi đã làm.
[Kỹ thuật – 30s] FastAPI + PostgreSQL/pgvector + React. Structured output qua tool use,
                 hybrid search với RRF, eval trên 40 JD gán nhãn.
[Kết quả – 25s]  Phân tích hơn 300 JD, độ chính xác trích xuất từ X% lên Y% sau khi
                 cải thiện prompt, chi phí khoảng Z USD/tháng, thời gian lọc JD giảm
                 từ ~90 phút còn ~15 phút/ngày.
[Bài học – 15s]  Bài học lớn nhất: không đo thì không cải thiện được — eval quan trọng
                 hơn việc viết prompt "hay".
```
(Thay X, Y, Z bằng số liệu thật của bạn.)

### 15.2. Khung trả lời câu hỏi "Mô tả sản phẩm bạn đã làm" (cho C-level)
C-level ít quan tâm framework, họ nghe:
1. **Ai dùng, vấn đề gì?** (business context)
2. **Vai trò của bạn?** (ownership — "tôi" chứ không phải "chúng tôi")
3. **Quyết định quan trọng nhất và vì sao?** (trade-off)
4. **Kết quả đo được?** (số liệu)
5. **Nếu làm lại, bạn sẽ làm khác gì?** (tư duy cải tiến)

### 15.3. 8 STAR story cần có trước tuần 8

| # | Chủ đề | Gợi ý nguồn |
|---|---|---|
| 1 | Dự án tự hào nhất | Dự án Node/React lớn nhất |
| 2 | Giải quyết bug/sự cố khó | |
| 3 | Tối ưu hiệu năng | |
| 4 | Bất đồng với đồng nghiệp/sếp | |
| 5 | Thất bại và bài học | Một thất bại thật và điều đã thay đổi sau đó |
| 6 | Học công nghệ mới nhanh | Học Python + build Job Copilot |
| 7 | Dự án AI/RAG | Dự án RAG trước đây + Job Copilot |
| 8 | Chủ động làm ngoài phạm vi | |

### 15.4. Câu hỏi kỹ thuật cần trả lời được về chính dự án

1. Vì sao dùng pgvector mà không dùng Pinecone/Qdrant?
2. Hybrid search là gì? RRF hoạt động thế nào? Có số liệu chứng minh không?
3. Làm sao đảm bảo LLM trả đúng JSON? Nếu sai thì xử lý thế nào?
4. Làm sao chống hallucination trong phần gợi ý trả lời?
5. Đo chất lượng hệ thống bằng gì? Eval set có bao nhiêu mẫu, có thiên lệch không?
6. Chi phí mỗi JD bao nhiêu? Làm gì để giảm?
7. Nếu có 10.000 người dùng thì kiến trúc thay đổi thế nào? (multi-tenant, queue cho tác vụ AI, cache, rate limit, tách worker)
8. Vì sao không dùng LangChain?
9. Chunking: vì sao story không cần chunk mà JD dài thì sao?
10. Nếu Claude API sập thì app hoạt động thế nào? (graceful degradation: vẫn lưu JD, đánh dấu "chờ phân tích", retry sau)
11. RAG với tài liệu có ảnh/âm thanh/video làm thế nào? (mục 8.6: 3 cách A/B/C)
12. Voice assistant: độ trễ nằm ở đâu, tối ưu thế nào? Push-to-talk hay VAD? (mục 8.7)

---

---

## 16. TIÊU CHÍ "APP THỰC SỰ GIÚP TÔI" (đo được, hiện trên trang `/me`)

Một câu mục tiêu (North Star): **"Mỗi tuần, app giúp tôi ra quyết định apply nhanh hơn, đúng hơn, và phỏng vấn tốt hơn tuần trước."**

| # | Tiêu chí | Cách đo trong app | Mục tiêu cuối tháng 2 | Nếu không đạt thì làm gì |
|---|---|---|---|---|
| U1 | **Tiết kiệm thời gian lọc JD** | Thời gian từ lúc mở JD đến khi bấm Lưu/Bỏ qua (trung vị). So với baseline bạn tự đo tay ở tuần 0 | Giảm ≥ 70% so với baseline | Tóm tắt quá dài? Thiếu thông tin quyết định? Sửa UI chi tiết |
| U2 | **Gợi ý có đúng ý mình không** | % JD bạn quyết định giống gợi ý `should_apply` | ≥ 80% | Chỉnh trọng số scoring, sửa prompt fit (skill prompt-change) |
| U3 | **Không bỏ lỡ job tốt** | Số job bạn apply có điểm app < 50 (app chấm sai) / tổng apply | ≤ 10% | Xem lại rule — có thể đang phạt sai |
| U4 | **Độ chính xác trích xuất** | Eval trên 40 JD gán nhãn | ≥ 90% trung bình các trường; lương ≥ 90% | Prompt v2/v3 |
| U5 | **Dùng đều đặn** | Số ngày có mở app / tuần | ≥ 5/7 trong 6 tuần liên tiếp | App chưa đủ hữu ích → hỏi "vì sao hôm nay mình không mở?" |
| U6 | **Phễu ứng tuyển** | Apply → được liên hệ → phỏng vấn → offer | ≥ 40 apply; tỉ lệ được liên hệ ≥ 20% | < 10% sau 20 apply → sửa CV trước, không sửa app |
| U7 | **Phỏng vấn tiến bộ** | Điểm rubric mock trung bình 3 buổi gần nhất so với 3 buổi đầu | Tăng ≥ 1 điểm (thang 5) ở "có số liệu" và "đánh đổi" | Viết lại story thiếu số liệu |
| U8 | **Biết giá trị thị trường của mình** | "Giá của bạn" có n ≥ 30 JD **có ghi lương** | Có khoảng P25–P75 tin cậy (có thể phải tới tháng 3 mới đủ n, vì nhiều tin ghi "thoả thuận") | Ưu tiên nguồn hay ghi khoảng lương (TopCV); hỏi lương trực tiếp khi recruiter liên hệ và ghi lại |
| U9 | **Biết học gì tiếp** | Top 3 kỹ năng thiếu trong JD điểm ≥ 65 | Mỗi tháng chốt 1 kỹ năng để học và đóng được ≥ 1 | — |
| U10 | **Rẻ** | Chi phí AI/tháng (bảng `ai_calls`) | ≤ 10 USD | Budget mode, cache, Haiku |
| U11 | **Nhanh** | Thêm JD → có điểm (p50); voice: thả nút → AI bắt đầu nói (p50) | ≤ 8s; ≤ 3s | Queue, streaming, model nhỏ hơn |
| U12 | **Ổn định** | Số lần app hỏng khiến bạn không dùng được / tháng | 0 | Thêm test cho lỗi đó trước khi sửa |
