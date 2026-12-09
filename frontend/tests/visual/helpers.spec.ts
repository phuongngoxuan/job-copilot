import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { snap, SNAP_THEMES, SNAP_VIEWPORTS } from "./helpers";

// T-005a acceptance: `snap(page, name)` chụp đủ 1280/375 × light/dark.
// Kiểm trên file ảnh thật: đủ 4 file, đúng tên, đúng chiều rộng — không chỉ tin vào
// việc hàm chạy không lỗi.

// PNG lưu chiều rộng ở 4 byte big-endian, offset 16 (ngay sau chữ ký + header chunk IHDR).
function pngWidth(path: string): number {
  return readFileSync(path).readUInt32BE(16);
}

test("snap chụp 4 ảnh 1280/375 × light/dark với tên dự đoán được", async ({
  page,
}) => {
  await page.goto("/");

  const shots = await snap(page, "helper-selftest");

  expect(shots.map((s) => `${s.viewport}-${s.theme}`).sort()).toEqual(
    [
      "desktop-dark",
      "desktop-light",
      "mobile-dark",
      "mobile-light",
    ],
  );
  for (const shot of shots) {
    expect(shot.path).toBe(
      `test-results/screens/helper-selftest-${shot.viewport}-${shot.theme}.png`,
    );
    expect(pngWidth(shot.path)).toBe(SNAP_VIEWPORTS[shot.viewport].width);
  }
  expect(SNAP_VIEWPORTS.desktop.width).toBe(1280);
  expect(SNAP_VIEWPORTS.mobile.width).toBe(375);
  expect(SNAP_THEMES).toEqual(["light", "dark"]);
});

test("snap áp đúng theme lúc chụp (class dark trên <html>)", async ({ page }) => {
  await page.goto("/");
  const seen: string[] = [];

  await snap(page, "helper-theme-check", {
    ready: async (p, { theme }) => {
      const isDark = await p.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      );
      seen.push(`${theme}:${isDark ? "dark" : "light"}`);
    },
  });

  expect(seen.sort()).toEqual([
    "dark:dark",
    "dark:dark",
    "light:light",
    "light:light",
  ]);
});

test("snap bỏ qua theme người dùng đã lưu trong localStorage", async ({
  page,
}) => {
  await page.goto("/");
  // Giả lập người dùng từng bấm chuyển theme: nếu helper không xử lý, mọi ảnh sẽ cùng màu.
  await page.evaluate(() =>
    window.localStorage.setItem("job-copilot-theme", "dark"),
  );
  const seen: string[] = [];

  await snap(page, "helper-stored-theme", {
    ready: async (p, { theme }) => {
      const isDark = await p.evaluate(() =>
        document.documentElement.classList.contains("dark"),
      );
      seen.push(`${theme}:${isDark ? "dark" : "light"}`);
    },
  });

  expect(seen.sort()).toEqual([
    "dark:dark",
    "dark:dark",
    "light:light",
    "light:light",
  ]);
});
