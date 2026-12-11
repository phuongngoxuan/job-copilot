import type { Page, Route } from "@playwright/test";

import type { JobSummary } from "../../../src/types/job";

// Dữ liệu mẫu cho Playwright. Seed DB thật là T-005b (chưa có), và Playwright không chạy
// backend, nên /api/jobs được giả lập bằng page.route với lọc đơn giản giống backend.

function job(id: number, overrides: Partial<JobSummary>): JobSummary {
  return {
    id,
    source: "manual",
    source_url: null,
    title: "Backend Engineer",
    company: "Công ty ABC",
    location: "Hà Nội",
    work_mode: "hybrid",
    level: "middle",
    salary_min: null,
    salary_max: null,
    salary_currency: "VND",
    salary_raw: null,
    years_exp_min: 2,
    skills_required: ["python"],
    skills_nice: [],
    company_type: "product",
    red_flags: [],
    green_flags: [],
    summary_vi: "Phát triển API cho nền tảng tuyển dụng.",
    final_score: null,
    status: "new",
    ingest_status: "done",
    extraction_ver: "extract_jd_v1",
    posted_at: null,
    created_at: "2026-12-09T08:00:00Z",
    ...overrides,
  };
}

export const SAMPLE_JOBS: JobSummary[] = [
  job(1, {
    title: "Backend Engineer (Python)",
    company: "FinTech Việt",
    salary_min: 25,
    salary_max: 35,
    skills_required: ["python", "fastapi", "postgresql", "docker", "kafka"],
    final_score: 86,
    created_at: "2026-12-09T08:00:00Z",
  }),
  job(2, {
    title: "Senior Node.js Developer",
    company: "Shop Online JSC",
    level: "senior",
    work_mode: "onsite",
    salary_min: 35,
    salary_max: 50,
    skills_required: ["nodejs", "typescript", "react", "aws"],
    red_flags: ['OT thường xuyên cuối tuần: "sẵn sàng OT vào thứ 7 khi dự án gấp"'],
    green_flags: ["Review lương 2 lần/năm"],
    summary_vi: "Xây dựng backend Node.js cho sàn thương mại điện tử, đội 8 người.",
    skills_nice: ["docker"],
    final_score: 72,
    created_at: "2026-12-08T08:00:00Z",
  }),
  job(3, {
    title: "AI Engineer (LLM)",
    company: "Startup AI Labs",
    work_mode: "remote",
    salary_max: 48,
    salary_raw: "Up to 2.000 USD",
    salary_currency: "USD",
    skills_required: ["python", "pytorch", "llm", "rag"],
    final_score: 58,
    company_type: "startup",
    created_at: "2026-12-07T08:00:00Z",
  }),
  job(4, {
    title: "Fullstack Developer",
    company: "Outsource Co",
    skills_required: ["react", "java"],
    red_flags: ["Lương thoả thuận, không rõ", "Yêu cầu cam kết 2 năm"],
    final_score: 41,
    company_type: "outsource",
    status: "saved",
    created_at: "2026-12-01T08:00:00Z",
  }),
  job(5, {
    title: null,
    company: null,
    skills_required: null,
    ingest_status: "failed",
    extraction_ver: null,
    level: null,
    work_mode: null,
    summary_vi: null,
    created_at: "2026-12-10T07:00:00Z",
  }),
];

function filterJobs(jobs: JobSummary[], url: URL): JobSummary[] {
  const skill = url.searchParams.get("skill");
  const status = url.searchParams.get("status");
  const q = url.searchParams.get("q")?.toLowerCase();
  return jobs.filter(
    (j) =>
      (!skill || (j.skills_required ?? []).includes(skill)) &&
      (!status || j.status === status) &&
      (!q || `${j.title ?? ""} ${j.company ?? ""}`.toLowerCase().includes(q)),
  );
}

// JD gốc (raw_text) cho trang chi tiết (T-017). JD không có ở đây → text ngắn mặc định.
export const RAW_TEXTS: Record<number, string> = {
  2: [
    "SENIOR NODE.JS DEVELOPER — Shop Online JSC",
    "",
    "Mô tả công việc:",
    "- Phát triển API cho sàn thương mại điện tử (Node.js, TypeScript).",
    "- Phối hợp với team React và DevOps (AWS).",
    "",
    "Yêu cầu:",
    "- 4+ năm kinh nghiệm Node.js.",
    "- Ứng viên sẵn sàng OT vào thứ 7 khi dự án gấp.",
    "",
    "Quyền lợi: lương 35–50 triệu, review lương 2 lần/năm.",
  ].join("\n"),
};

function detail(j: JobSummary) {
  return {
    ...j,
    raw_text: RAW_TEXTS[j.id] ?? `${j.title ?? "JD"} — nội dung JD mẫu.`,
    rule_score: null,
    ai_score: null,
  };
}

// Quy ước cho POST /api/jobs (T-016): text chứa DUPLICATE_MARKER → 409 trỏ về JD 1;
// mọi URL → 422 như khi trang bắt đăng nhập; còn lại tạo JD mới tên NEW_JOB_TITLE.
export const DUPLICATE_MARKER = "[[trùng JD 1]]";
export const NEW_JOB_TITLE = "Data Engineer (Python, Airflow)";
export const URL_FETCH_ERROR = "Trang yêu cầu đăng nhập. Hãy dán nội dung JD.";

export interface MockOptions {
  // Độ trễ của POST để kịp thấy/chụp tiến trình theo bước.
  createDelayMs?: number;
}

async function handleCreate(route: Route, jobs: JobSummary[], delayMs: number): Promise<void> {
  if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
  const body = route.request().postDataJSON() as { text?: string; url?: string };
  if (body.url) {
    await route.fulfill({ status: 422, json: { detail: URL_FETCH_ERROR } });
    return;
  }
  if (body.text?.includes(DUPLICATE_MARKER)) {
    await route.fulfill({
      status: 409,
      json: { detail: "JD này đã có trong hệ thống.", existing_id: 1 },
    });
    return;
  }
  const created = job(Math.max(...jobs.map((j) => j.id)) + 1, {
    title: NEW_JOB_TITLE,
    company: "Data Corp",
    skills_required: ["python", "airflow", "sql"],
    final_score: null,
    created_at: new Date().toISOString(),
  });
  // Backend mặc định sắp "mới nhất trước" → JD vừa thêm nằm đầu danh sách. Mock không sắp xếp
  // lại cả mảng (thứ tự SAMPLE_JOBS là thứ tự các test Inbox đang dựa vào), chỉ chèn lên đầu.
  jobs.unshift(created);
  await route.fulfill({ status: 201, json: { job: detail(created), message: null } });
}

/** Giả lập /api/jobs. `mode` dùng để chụp trạng thái empty/error. */
export async function mockJobsApi(
  page: Page,
  mode: "data" | "empty" | "error" = "data",
  options: MockOptions = {},
): Promise<void> {
  // So pathname thay vì glob "**/api/jobs**": glob đó khớp cả module Vite /src/api/jobs.ts
  // → trả JSON thay cho JS và app không khởi động được.
  const isJobsApi = (url: URL) => url.pathname === "/api/jobs" || url.pathname.startsWith("/api/jobs/");
  // Bản sao riêng cho mỗi lần mock: PATCH đổi trạng thái thật để lần GET sau thấy kết quả
  // (vd. lọc "chưa xử lý" rồi Lưu → JD biến mất), mà không làm bẩn dữ liệu của test khác.
  const jobs = SAMPLE_JOBS.map((j) => ({ ...j }));
  await page.route(isJobsApi, async (route: Route) => {
    const url = new URL(route.request().url());
    if (route.request().method() === "PATCH") {
      const id = Number(url.pathname.split("/").pop());
      const body = route.request().postDataJSON() as { status: JobSummary["status"] };
      const found = jobs.find((j) => j.id === id);
      if (found) found.status = body.status;
      await route.fulfill({ json: found ? detail(found) : null });
      return;
    }
    if (route.request().method() === "POST" && url.pathname === "/api/jobs") {
      await handleCreate(route, jobs, options.createDelayMs ?? 0);
      return;
    }
    if (mode === "error") {
      await route.fulfill({ status: 500, json: { detail: "boom" } });
      return;
    }
    const idMatch = /^\/api\/jobs\/(\d+)$/.exec(url.pathname);
    if (idMatch) {
      const found = jobs.find((j) => j.id === Number(idMatch[1]));
      await route.fulfill(
        found ? { json: detail(found) } : { status: 404, json: { detail: "Không tìm thấy JD" } },
      );
      return;
    }
    const items = mode === "empty" ? [] : filterJobs(jobs, url);
    await route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20 } });
  });
}
