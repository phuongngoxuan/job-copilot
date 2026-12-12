import type { Page, Route } from "@playwright/test";

import type { Story, StoryInput, StoryReview } from "../../../src/types/story";

// Giả lập /api/stories (T-030a) cho Playwright: CRUD trên mảng trong bộ nhớ + /review.

export const SAMPLE_STORIES: Story[] = [
  {
    id: 1,
    project: "Job Copilot",
    title: "Giảm p95 API danh sách JD từ 1,2s xuống 450ms",
    situation: "Trang Inbox chậm khi có hơn 5.000 JD, người dùng phàn nàn.",
    task: "Tôi được giao tìm nguyên nhân và sửa trong một sprint.",
    action: "Tôi đo bằng EXPLAIN ANALYZE, thêm index GIN cho tsvector và phân trang theo con trỏ.",
    result: "p95 giảm từ 1,2s xuống 450ms, không còn timeout.",
    metrics: "p95 1,2s → 450ms",
    tech: ["postgresql", "fastapi"],
    tags: ["performance", "ownership"],
    created_at: "2026-11-20T08:00:00Z",
    updated_at: "2026-12-10T08:00:00Z",
  },
  {
    id: 2,
    project: "Shop ABC",
    title: "Hướng dẫn 2 bạn junior làm quen React Query",
    situation: "Team mới có 2 junior, code gọi API lặp lại nhiều nơi.",
    task: null,
    action: "Chúng tôi tổ chức buổi pair programming hằng tuần.",
    result: null,
    metrics: null,
    tech: ["react", "typescript", "tanstack-query"],
    tags: ["mentoring", "leadership", "teamwork"],
    created_at: "2026-10-01T08:00:00Z",
    updated_at: "2026-11-15T08:00:00Z",
  },
  {
    id: 3,
    project: "Freelance",
    title: "Thuyết phục khách hàng bỏ tính năng ít dùng để kịp hạn",
    situation: null,
    task: null,
    action: null,
    result: null,
    metrics: null,
    tech: [],
    tags: ["conflict"],
    created_at: "2026-09-01T08:00:00Z",
    updated_at: "2026-09-02T08:00:00Z",
  },
];

export const SAMPLE_REVIEW: StoryReview = {
  issues: [
    {
      kind: "missing_personal_role",
      message: "Chưa rõ bạn tự làm gì — kể bằng 'tôi', không chỉ 'chúng tôi' hay 'team'.",
    },
  ],
  suggestions: [
    "Thêm số liệu: sau bao lâu junior tự làm được task, số bug giảm bao nhiêu.",
    "Nói rõ phần bạn tự chuẩn bị cho mỗi buổi pair programming.",
  ],
  word_count: 32,
  word_limit: 350,
};

export type StoriesMode = "data" | "empty" | "error" | "review-error";

export async function mockStoriesApi(page: Page, mode: StoriesMode = "data"): Promise<void> {
  let stories: Story[] = mode === "empty" ? [] : structuredClone(SAMPLE_STORIES);
  let nextId = 100;
  // So pathname: glob "**/api/stories**" khớp cả module Vite /src/api/stories.ts.
  await page.route(
    (url) => url.pathname.startsWith("/api/stories"),
    async (route: Route) => {
      const request = route.request();
      const { pathname } = new URL(request.url());
      const id = Number(pathname.split("/")[3]);
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      if (pathname.endsWith("/review")) {
        if (mode === "review-error") {
          await route.fulfill({
            status: 503,
            json: { detail: "Không đánh giá được story lúc này. Thử lại sau ít phút." },
          });
        } else {
          await route.fulfill({ json: SAMPLE_REVIEW });
        }
        return;
      }
      const method = request.method();
      if (method === "GET") {
        await route.fulfill({ json: stories });
        return;
      }
      if (method === "DELETE") {
        stories = stories.filter((s) => s.id !== id);
        await route.fulfill({ status: 204 });
        return;
      }
      const body = request.postDataJSON() as StoryInput;
      const now = new Date().toISOString();
      // Giống backend: tag chữ thường.
      const saved: Story = {
        ...body,
        tags: body.tags.map((t) => t.toLowerCase()),
        id: method === "POST" ? nextId++ : id,
        created_at: now,
        updated_at: now,
      };
      stories = [saved, ...stories.filter((s) => s.id !== saved.id)];
      await route.fulfill({ status: method === "POST" ? 201 : 200, json: saved });
    },
  );
}
