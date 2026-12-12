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
    red_flags: ["OT thường xuyên cuối tuần"],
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

/** Giả lập /api/jobs. `mode` dùng để chụp trạng thái empty/error. */
export async function mockJobsApi(
  page: Page,
  mode: "data" | "empty" | "error" = "data",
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
      await route.fulfill({ json: { ...found, raw_text: "", rule_score: null, ai_score: null } });
      return;
    }
    if (mode === "error") {
      await route.fulfill({ status: 500, json: { detail: "boom" } });
      return;
    }
    const items = mode === "empty" ? [] : filterJobs(jobs, url);
    await route.fulfill({ json: { items, total: items.length, page: 1, page_size: 20 } });
  });
}
