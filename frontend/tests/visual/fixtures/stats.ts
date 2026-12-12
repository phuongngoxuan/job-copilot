import type { Page, Route } from "@playwright/test";

import type {
  CategoryStats,
  LearnNext,
  SkillsStats,
  SkillTrend,
} from "../../../src/types/stats";

// Giả lập /api/stats/* (T-026a) cho trang Thị trường. Số chọn để dễ kiểm bằng mắt: 40 JD.

const SKILL_ROWS: [string, number, boolean][] = [
  ["python", 30, true],
  ["docker", 22, false],
  ["postgresql", 20, true],
  ["fastapi", 16, true],
  ["aws", 14, false],
  ["kubernetes", 10, false],
  ["react", 8, true],
];

export const SAMPLE_SKILLS: SkillsStats = {
  weeks: 8,
  since: "2026-10-19",
  total_jobs: 40,
  skills: SKILL_ROWS.map(([skill, count, owned]) => ({ skill, count, share: count / 40, owned })),
};

const BASE_TOTALS = [10, 0, 12, 8];

/** `weeks` tuần thứ Hai liên tiếp, kết thúc ở 2026-12-07; tổng JD lặp lại mẫu BASE_TOTALS. */
function trendFor(skills: string[], weeks = 4): SkillTrend {
  const last = Date.UTC(2026, 11, 7);
  const weekDays = Array.from({ length: weeks }, (_, i) =>
    new Date(last - (weeks - 1 - i) * 7 * 86_400_000).toISOString().slice(0, 10),
  );
  const totals = weekDays.map((_, i) => BASE_TOTALS[(i + 4 - (weeks % 4)) % 4] ?? 0);
  return {
    weeks: weekDays,
    totals,
    series: skills.map((skill, i) => {
      const counts = totals.map((total) => Math.min(total, Math.max(0, total - 2 - i)));
      return {
        skill,
        counts,
        // Tuần không có JD → null (backend), đường phải đứt chứ không rơi về 0%.
        shares: counts.map((count, w) => (totals[w] ? count / (totals[w] ?? 1) : null)),
      };
    }),
  };
}

const WORK_MODE: CategoryStats = {
  total_jobs: 40,
  items: [
    { value: "onsite", count: 12, share: 0.3 },
    { value: "hybrid", count: 20, share: 0.5 },
    { value: "remote", count: 6, share: 0.15 },
    { value: "unknown", count: 2, share: 0.05 },
  ],
};

const COMPANY_TYPE: CategoryStats = {
  total_jobs: 40,
  items: [
    { value: "product", count: 16, share: 0.4 },
    { value: "outsource", count: 12, share: 0.3 },
    { value: "startup", count: 8, share: 0.2 },
    { value: "bank", count: 4, share: 0.1 },
    { value: "unknown", count: 0, share: 0 },
  ],
};

const LEARN_NEXT: LearnNext = {
  high_score_jobs: 12,
  items: [
    { skill: "docker", count: 22, share: 0.55, high_score_share: 0.5833 },
    { skill: "aws", count: 14, share: 0.35, high_score_share: 0.25 },
    { skill: "kubernetes", count: 10, share: 0.25, high_score_share: 0 },
  ],
};

function emptyCategory(stats: CategoryStats): CategoryStats {
  return { total_jobs: 0, items: stats.items.map((i) => ({ ...i, count: 0, share: 0 })) };
}

export type StatsMode = "data" | "empty" | "error" | "no-high-score";

/** Query của mỗi request đã nhận (path → danh sách query string), để kiểm bộ lọc được gửi đi. */
export async function mockStatsApi(
  page: Page,
  mode: StatsMode = "data",
): Promise<{ requests: { path: string; params: URLSearchParams }[] }> {
  const requests: { path: string; params: URLSearchParams }[] = [];

  // So pathname: glob "**/api/stats**" khớp cả module Vite /src/api/stats.ts.
  await page.route(
    (url) => url.pathname.startsWith("/api/stats"),
    async (route: Route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, params: url.searchParams });
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      const empty = mode === "empty";
      const bodies: Record<string, unknown> = {
        "/api/stats/skills": empty ? { ...SAMPLE_SKILLS, total_jobs: 0, skills: [] } : SAMPLE_SKILLS,
        "/api/stats/skills/trend": trendFor(
          url.searchParams.getAll("skills"),
          Number(url.searchParams.get("weeks")) || 4,
        ),
        "/api/stats/work-mode": empty ? emptyCategory(WORK_MODE) : WORK_MODE,
        "/api/stats/company-type": empty ? emptyCategory(COMPANY_TYPE) : COMPANY_TYPE,
        "/api/stats/learn-next": empty
          ? { high_score_jobs: 0, items: [] }
          : mode === "no-high-score"
            ? {
                high_score_jobs: 0,
                items: LEARN_NEXT.items.map((i) => ({ ...i, high_score_share: null })),
              }
            : LEARN_NEXT,
      };
      const body = bodies[url.pathname];
      await route.fulfill(body ? { json: body } : { status: 404, json: { detail: "not found" } });
    },
  );
  return { requests };
}
