import type { Page, Route } from "@playwright/test";

import type { MyMarketRate, SalaryBand, SalaryStats } from "../../../src/types/stats";

// Giả lập /api/stats/salary và /api/stats/my-market-rate (T-027a). Số tròn để dễ kiểm bằng mắt.

function band(level: string | null, n: number, p25: number, p50: number, p75: number): SalaryBand {
  return { level, n, p25, p50, p75, low_confidence: n < 15 };
}

export const SAMPLE_SALARY: SalaryStats = {
  skill: null,
  overall: band(null, 48, 18, 27, 38),
  levels: [
    band("junior", 16, 12, 15, 20),
    band("middle", 20, 22, 28, 35),
    band("senior", 9, 35, 42, 55),
    band("unknown", 3, 15, 20, 30),
  ],
};

const EMPTY_BAND = (level: string | null): SalaryBand => ({
  level,
  n: 0,
  p25: null,
  p50: null,
  p75: null,
  low_confidence: true,
});

/** Theo level gửi lên: middle đủ dữ liệu, senior ít dữ liệu, lead không có JD nào. */
function rateFor(level: string | null): MyMarketRate {
  const base = { profile_skills: 3, min_skill_match: 0.5 };
  if (level === "senior") return { ...band(level, 6, 38, 45, 52), ...base };
  if (level === "lead") return { ...EMPTY_BAND(level), ...base };
  return { ...band(level, 18, 24, 30, 36), ...base };
}

export type SalaryMode = "data" | "empty" | "error" | "no-skills";

export async function mockSalaryApi(
  page: Page,
  mode: SalaryMode = "data",
): Promise<{ requests: { path: string; params: URLSearchParams }[] }> {
  const requests: { path: string; params: URLSearchParams }[] = [];
  await page.route(
    (url) => url.pathname === "/api/stats/salary" || url.pathname === "/api/stats/my-market-rate",
    async (route: Route) => {
      const url = new URL(route.request().url());
      requests.push({ path: url.pathname, params: url.searchParams });
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      const level = url.searchParams.get("level");
      if (url.pathname === "/api/stats/my-market-rate") {
        const rate =
          mode === "no-skills"
            ? { ...EMPTY_BAND(level), profile_skills: 0, min_skill_match: 0.5 }
            : mode === "empty"
              ? { ...EMPTY_BAND(level), profile_skills: 3, min_skill_match: 0.5 }
              : rateFor(level);
        await route.fulfill({ json: rate });
        return;
      }
      const skill = url.searchParams.get("skill");
      const body: SalaryStats =
        mode === "empty" || skill === "cobol"
          ? { skill, overall: EMPTY_BAND(null), levels: [] }
          : { ...SAMPLE_SALARY, skill };
      await route.fulfill({ json: body });
    },
  );
  return { requests };
}
