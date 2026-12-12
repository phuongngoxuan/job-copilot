import type { Page, Route } from "@playwright/test";

import type { KpiItem, Kpis } from "../../../src/types/kpi";

// Giả lập /api/stats/kpi (T-028a) cho trang Tiến độ của tôi. Trộn đủ 4 trường hợp UI phải phân
// biệt: đạt, chưa đạt, chưa đủ dữ liệu (insufficient_data) và chưa đo được (not_tracked).

const WEEKS = [
  "2026-10-26",
  "2026-11-02",
  "2026-11-09",
  "2026-11-16",
  "2026-11-23",
  "2026-11-30",
  "2026-12-07",
  "2026-12-14",
];
const NO_WEEKS: (number | null)[] = WEEKS.map(() => null);

function kpi(item: Partial<KpiItem> & Pick<KpiItem, "key" | "unit">): KpiItem {
  return {
    value: null,
    target: null,
    lower_is_better: false,
    met: null,
    sample_size: 0,
    reason: null,
    weekly: [],
    ...item,
  };
}

const notTracked = (key: KpiItem["key"], unit: KpiItem["unit"], target: number, lower = false) =>
  kpi({ key, unit, target, lower_is_better: lower, reason: "not_tracked" });

export const SAMPLE_KPIS: Kpis = {
  weeks: WEEKS,
  items: [
    kpi({
      key: "U1",
      unit: "seconds",
      value: 5400,
      lower_is_better: true,
      sample_size: 12,
      weekly: [null, null, 7200, 6000, 5000, 5400, 4800, 4000],
    }),
    // Chưa có should_apply (T-023) → không quyết định nào có gợi ý để so.
    kpi({ key: "U2", unit: "ratio", target: 0.8, reason: "insufficient_data", weekly: NO_WEEKS }),
    kpi({
      key: "U3",
      unit: "ratio",
      target: 0.1,
      lower_is_better: true,
      sample_size: 2,
      reason: "insufficient_data",
    }),
    notTracked("U4", "ratio", 0.9),
    kpi({
      key: "U5",
      unit: "days",
      value: 4,
      target: 5,
      met: false,
      sample_size: 4,
      weekly: [0, 0, 3, 5, 6, 4, 5, 4],
    }),
    kpi({ key: "U6", unit: "ratio", value: 0.25, target: 0.2, met: true, sample_size: 12 }),
    notTracked("U7", "points", 1),
    kpi({ key: "U8", unit: "count", value: 18, target: 30, met: false, sample_size: 18 }),
    notTracked("U9", "count", 1),
    kpi({
      key: "U10",
      unit: "usd",
      value: 3.42,
      target: 10,
      lower_is_better: true,
      met: true,
      sample_size: 140,
      weekly: [0, 0, 0.8, 0.9, 0.7, 0.6, 0.5, 0.3],
    }),
    kpi({
      key: "U11",
      unit: "seconds",
      value: 6.2,
      target: 8,
      lower_is_better: true,
      met: true,
      sample_size: 40,
      weekly: [null, null, 7.1, 6.8, 6.5, 6, 6.3, 5.9],
    }),
    notTracked("U12", "count", 0, true),
  ],
};

export type KpiMode = "data" | "error";

export async function mockKpiApi(page: Page, mode: KpiMode = "data"): Promise<{ calls: () => number }> {
  let calls = 0;
  await page.route(
    (url) => url.pathname === "/api/stats/kpi",
    async (route: Route) => {
      calls += 1;
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      await route.fulfill({ json: SAMPLE_KPIS });
    },
  );
  return { calls: () => calls };
}
