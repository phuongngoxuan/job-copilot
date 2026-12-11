import type { Page, Route } from "@playwright/test";

import type { Profile, ProfileInput } from "../../../src/types/profile";

// Giả lập /api/profile (T-020a) cho Playwright: GET/PUT trên một bản ghi trong bộ nhớ,
// normalize kỹ năng đơn giản (chữ thường) để thấy form hiện lại đúng bản server trả về.

export const SKILL_OPTIONS = ["docker", "fastapi", "nodejs", "postgresql", "python", "react"];

export const SAMPLE_PROFILE: Profile = {
  full_cv_text: "Nguyễn Văn A — 4 năm Node.js/React, đang chuyển sang Python/AI.",
  skills: [
    { name: "nodejs", level: 5 },
    { name: "react", level: 4 },
    { name: "python", level: 2 },
  ],
  target_roles: ["Backend Engineer", "AI Engineer"],
  salary_expect_min: 35,
  preferred_locations: ["Hà Nội", "Remote"],
  preferred_company_types: ["product"],
  dealbreakers: ["OT cuối tuần"],
  updated_at: "2026-12-10T08:00:00Z",
};

export const EMPTY_PROFILE: Profile = {
  full_cv_text: null,
  skills: [],
  target_roles: [],
  salary_expect_min: null,
  preferred_locations: [],
  preferred_company_types: [],
  dealbreakers: [],
  updated_at: null,
};

/** Kỹ năng có tên này → PUT trả 422 như backend khi validate lỗi. */
export const REJECTED_SKILL = "bad-skill";

export async function mockProfileApi(
  page: Page,
  mode: "data" | "empty" | "error" = "data",
): Promise<void> {
  let profile: Profile = { ...(mode === "empty" ? EMPTY_PROFILE : SAMPLE_PROFILE) };
  // So pathname: glob "**/api/profile**" khớp cả module Vite /src/api/profile.ts.
  await page.route(
    (url) => url.pathname.startsWith("/api/profile"),
    async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.pathname === "/api/profile/skill-options") {
        await route.fulfill({ json: SKILL_OPTIONS });
        return;
      }
      if (mode === "error") {
        await route.fulfill({ status: 500, json: { detail: "boom" } });
        return;
      }
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON() as ProfileInput;
        if (body.skills.some((s) => s.name === REJECTED_SKILL)) {
          await route.fulfill({
            status: 422,
            json: {
              detail: [
                {
                  loc: ["body", "skills", 0, "name"],
                  msg: "String should have at most 60 characters",
                },
              ],
            },
          });
          return;
        }
        profile = {
          ...body,
          skills: body.skills.map((s) => ({ ...s, name: s.name.toLowerCase() })),
          updated_at: new Date().toISOString(),
        };
      }
      await route.fulfill({ json: profile });
    },
  );
}
