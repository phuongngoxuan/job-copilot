import { expect, test, type Page } from "@playwright/test";

// T-003 acceptance: chụp 4 ảnh shell (1280/375 x light/dark) để tự xem lại
// bằng mắt (CLAUDE.md Definition of Done) và cho ui-reviewer duyệt.
//
// Lưu ý đặt tên: helper chụp ảnh chung `tests/visual/helpers.ts` (hàm `snap`)
// thuộc phạm vi T-005a (chưa làm) — spec này tự chứa, không tạo trước file đó
// để tránh đụng với deliverable của task sau.

const VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 375, height: 812 },
} as const;

async function gotoShellWithTheme(
  page: Page,
  theme: "light" | "dark",
): Promise<void> {
  await page.emulateMedia({ colorScheme: theme });
  await page.goto("/");
  // Topbar (tiêu đề trang) luôn hiện ở mọi viewport — sidebar thì không
  // (mobile ẩn, thay bằng drawer qua nút menu), nên dùng topbar để chờ.
  await page.getByRole("heading", { name: "Hôm nay", exact: true }).waitFor();
}

for (const theme of ["light", "dark"] as const) {
  for (const [viewportName, viewport] of Object.entries(VIEWPORTS)) {
    test(`shell ${viewportName} ${theme}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await gotoShellWithTheme(page, theme);

      await expect(
        page.getByRole("heading", { name: "Hôm nay", exact: true }),
      ).toBeVisible();

      await page.screenshot({
        path: `test-results/screens/shell-${viewportName}-${theme}.png`,
        fullPage: true,
      });
    });
  }
}
