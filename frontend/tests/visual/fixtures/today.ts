import type { Page, Route } from "@playwright/test";

import type { TodaySummary } from "../../../src/types/today";
import { mockApplicationsApi } from "./applications";
import { mockJobsApi } from "./jobs";
import { mockProfileApi } from "./profile";
import { mockStatsApi } from "./stats";

// Giả lập /api/stats/today (T-028b). Số cố ý khác số đếm được từ các fixture khác: thẻ KPI phải
// hiện đúng số của API, không tự đếm lại từ danh sách JD/đơn.

/**
 * Thứ Hai 14/12/2026, 9h sáng giờ VN. Ghim đồng hồ trình duyệt vì "Việc cần làm" lọc theo ngày
 * hôm nay, còn fixture đơn ứng tuyển có next_date cố định (18/12, 20/12).
 */
export const TODAY_NOW = new Date("2026-12-14T09:00:00+07:00");

export const SAMPLE_TODAY: TodaySummary = {
  today: "2026-12-14",
  new_since_yesterday: 12,
  very_good: 3,
  upcoming_interviews: 2,
  applied_this_week: 5,
  apply_target_week: 10,
};

const EMPTY_TODAY: TodaySummary = {
  ...SAMPLE_TODAY,
  new_since_yesterday: 0,
  very_good: 0,
  upcoming_interviews: 0,
  applied_this_week: 0,
};

export type TodayMode = "data" | "empty" | "error";

export async function mockTodayApi(page: Page, mode: TodayMode = "data"): Promise<{ calls: () => number }> {
  let calls = 0;
  await page.route(
    (url) => url.pathname === "/api/stats/today",
    async (route: Route) => {
      calls += 1;
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      await route.fulfill({ json: mode === "empty" ? EMPTY_TODAY : SAMPLE_TODAY });
    },
  );
  return { calls: () => calls };
}

/** Mọi API trang Hôm nay dùng. `mode` áp cho cả 4 nguồn để chụp trạng thái empty/error. */
export async function mockTodayPage(page: Page, mode: TodayMode = "data") {
  await page.clock.setFixedTime(TODAY_NOW);
  await mockJobsApi(page, mode);
  await mockApplicationsApi(page, mode);
  await mockProfileApi(page, mode === "empty" ? "empty" : "data");
  // mockStatsApi trước: route đăng ký sau được Playwright thử trước → /today vào mockTodayApi.
  await mockStatsApi(page, mode);
  return mockTodayApi(page, mode);
}
