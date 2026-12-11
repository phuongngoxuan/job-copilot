import type { Page, Route } from "@playwright/test";

import type { Application, ApplicationStatus } from "../../../src/types/application";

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
    next_step: "Hỏi lại HR",
    next_date: "2026-12-20",
  }),
  app(4, "interview", "Fullstack Developer", "Công ty ABC", {
    next_step: "PV vòng 2 với CTO",
    next_date: "2026-12-18",
  }),
  app(5, "rejected", "Python Developer", "Outsource XYZ", { status_changed_at: daysAgo(40) }),
];

export async function mockApplicationsApi(
  page: Page,
  mode: "data" | "empty" | "error" = "data",
): Promise<{ patches: Array<{ id: number; status: ApplicationStatus }> }> {
  let items = mode === "empty" ? [] : SAMPLE_APPLICATIONS.map((a) => ({ ...a }));
  const patches: Array<{ id: number; status: ApplicationStatus }> = [];

  // So pathname: glob "**/api/applications**" khớp cả module Vite /src/api/applications.ts.
  await page.route(
    (url) => url.pathname.startsWith("/api/applications"),
    async (route: Route) => {
      const request = route.request();
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      const match = /^\/api\/applications\/(\d+)$/.exec(new URL(request.url()).pathname);
      if (request.method() === "PATCH" && match) {
        const id = Number(match[1]);
        const { status } = request.postDataJSON() as { status: ApplicationStatus };
        patches.push({ id, status });
        items = items.map((a) =>
          a.id === id ? { ...a, status, status_changed_at: new Date().toISOString() } : a,
        );
        const updated = items.find((a) => a.id === id);
        await route.fulfill(
          updated
            ? { json: { ...updated, events: [] } }
            : { status: 404, json: { detail: "not found" } },
        );
        return;
      }
      await route.fulfill({ json: items });
    },
  );
  return { patches };
}
