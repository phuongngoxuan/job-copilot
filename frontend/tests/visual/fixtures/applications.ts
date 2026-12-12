import type { Page, Route } from "@playwright/test";

import type { Application, ApplicationStatus, Funnel } from "../../../src/types/application";

// Giả lập /api/applications (T-024) cho Playwright. Danh sách nằm trong closure của Node chứ
// không phải trong trang, nên reload trang vẫn thấy trạng thái đã PATCH — giống server thật,
// đúng thứ acceptance "reload vẫn đúng" cần kiểm.

const DAY_MS = 24 * 60 * 60 * 1000;

function daysAgo(days: number): string {
  return new Date(Date.now() - days * DAY_MS).toISOString();
}

function app(
  id: number,
  status: ApplicationStatus,
  title: string,
  company: string,
  overrides: Partial<Application> = {},
): Application {
  return {
    id,
    job_id: 100 + id,
    job: { id: 100 + id, title, company, final_score: 60 + id * 3 },
    status,
    applied_at: null,
    next_step: null,
    next_date: null,
    notes: null,
    status_changed_at: daysAgo(2),
    created_at: daysAgo(30),
    updated_at: daysAgo(2),
    ...overrides,
  };
}

export const SAMPLE_APPLICATIONS: Application[] = [
  app(1, "saved", "Backend Engineer (Python)", "FinTech Việt"),
  app(2, "saved", "AI Engineer", "VinAI Lab", {
    job: { id: 102, title: "AI Engineer", company: "VinAI Lab", final_score: null },
  }),
  app(3, "applied", "Senior Node.js Developer", "Shop Online JSC", {
    // > 14 ngày chưa cập nhật → thẻ phải đỏ.
    status_changed_at: daysAgo(20),
    applied_at: "2026-11-20",
    next_step: "Hỏi lại HR",
    next_date: "2026-12-20",
  }),
  app(4, "interview", "Fullstack Developer", "Công ty ABC", {
    applied_at: "2026-12-01",
    next_step: "PV vòng 2 với CTO",
    next_date: "2026-12-18",
  }),
  app(5, "rejected", "Python Developer", "Outsource XYZ", { status_changed_at: daysAgo(40) }),
];

// Số cố ý KHÁC số đếm từ SAMPLE_APPLICATIONS: phễu phải hiện đúng số của API, không tự đếm
// lại từ danh sách thẻ (backend đếm "bước xa nhất từng đạt", client không biết lịch sử).
export const SAMPLE_FUNNEL: Funnel = {
  stages: [
    { status: "saved", reached: 12, conversion_rate: null },
    { status: "applied", reached: 9, conversion_rate: 0.75 },
    { status: "screening", reached: 6, conversion_rate: 0.6667 },
    { status: "interview", reached: 3, conversion_rate: 0.5 },
    { status: "offer", reached: 0, conversion_rate: 0 },
  ],
  current: { saved: 2, applied: 1, screening: 0, interview: 1, offer: 0, rejected: 1, ghosted: 0 },
  total: 12,
};

// Đúng dạng backend trả khi chưa có đơn: đủ 5 bước = 0, tỉ lệ null, đủ 7 trạng thái = 0.
const EMPTY_FUNNEL: Funnel = {
  stages: SAMPLE_FUNNEL.stages.map((s) => ({ ...s, reached: 0, conversion_rate: null })),
  current: { saved: 0, applied: 0, screening: 0, interview: 0, offer: 0, rejected: 0, ghosted: 0 },
  total: 0,
};

export const PATCH_ERROR_REFETCH_DELAY_MS = 5_000;

/** Body của mỗi PATCH đã nhận, theo thứ tự — test so khớp nguyên văn. */
export type RecordedPatch = { id: number; status: ApplicationStatus; applied_at?: string | null };

export async function mockApplicationsApi(
  page: Page,
  // "patch-error": GET bình thường, PATCH luôn 500 — để kiểm rollback của cập nhật lạc quan.
  // "funnel-error": chỉ /funnel trả 500 — phễu lỗi không được chặn bảng.
  mode: "data" | "empty" | "error" | "patch-error" | "funnel-error" = "data",
): Promise<{ patches: RecordedPatch[] }> {
  let items = mode === "empty" ? [] : SAMPLE_APPLICATIONS.map((a) => ({ ...a }));
  const patches: RecordedPatch[] = [];

  // So pathname: glob "**/api/applications**" khớp cả module Vite /src/api/applications.ts.
  await page.route(
    (url) => url.pathname.startsWith("/api/applications"),
    async (route: Route) => {
      const request = route.request();
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      const pathname = new URL(request.url()).pathname;
      if (pathname === "/api/applications/funnel") {
        if (mode === "funnel-error") {
          await route.fulfill({ status: 500, json: { detail: "boom" } });
          return;
        }
        await route.fulfill({ json: mode === "empty" ? EMPTY_FUNNEL : SAMPLE_FUNNEL });
        return;
      }
      const match = /^\/api\/applications\/(\d+)$/.exec(pathname);
      if (request.method() === "PATCH" && match) {
        const id = Number(match[1]);
        const body = request.postDataJSON() as Omit<RecordedPatch, "id">;
        patches.push({ id, ...body });
        if (mode === "patch-error") {
          await route.fulfill({ status: 500, json: { detail: "DB tạm thời không ghi được" } });
          return;
        }
        items = items.map((a) =>
          a.id === id ? { ...a, ...body, status_changed_at: new Date().toISOString() } : a,
        );
        const updated = items.find((a) => a.id === id);
        await route.fulfill(
          updated
            ? { json: { ...updated, events: [] } }
            : { status: 404, json: { detail: "not found" } },
        );
        return;
      }
      if (mode === "patch-error" && patches.length > 0) {
        // GET tải lại sau PATCH lỗi bị làm chậm: thẻ về cột cũ trong khoảng này chỉ có thể là
        // nhờ rollback phía client, không phải nhờ dữ liệu mới từ server.
        await new Promise((resolve) => setTimeout(resolve, PATCH_ERROR_REFETCH_DELAY_MS));
      }
      await route.fulfill({ json: items });
    },
  );
  return { patches };
}
