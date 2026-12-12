import type { Page } from "@playwright/test";

// T-005a: helper chụp ảnh dùng chung cho mọi task UI.
// CLAUDE.md (Definition of Done) yêu cầu mỗi màn hình có ảnh 1280px và 375px, cả light
// và dark — gom vào một hàm để spec nào cũng chụp giống nhau và ui-reviewer tìm ảnh theo
// một quy ước tên duy nhất: `test-results/screens/<name>-<viewport>-<theme>.png`.

export const SNAP_VIEWPORTS = {
  desktop: { width: 1280, height: 800 },
  mobile: { width: 375, height: 812 },
} as const;

export const SNAP_THEMES = ["light", "dark"] as const;

export type SnapViewport = keyof typeof SNAP_VIEWPORTS;
export type SnapTheme = (typeof SNAP_THEMES)[number];

export interface SnapShot {
  viewport: SnapViewport;
  theme: SnapTheme;
  path: string;
}

export interface SnapOptions {
  // Chạy sau mỗi lần reload, trước khi chụp: chờ dữ liệu hiện ra, hoặc dựng lại trạng thái
  // (mở dialog, chọn tab...) vì reload làm mất trạng thái trong bộ nhớ của trang.
  ready?: (page: Page, shot: { viewport: SnapViewport; theme: SnapTheme }) => Promise<void>;
  fullPage?: boolean;
}

// Phải trùng với STORAGE_KEY trong src/lib/theme.tsx. Nếu lệch, bước kiểm class `dark`
// bên dưới sẽ báo lỗi rõ ràng thay vì âm thầm chụp sai theme.
const THEME_STORAGE_KEY = "job-copilot-theme";

async function applyTheme(page: Page, theme: SnapTheme): Promise<void> {
  // Đặt cả hai nguồn app dùng để chọn theme: media query của hệ điều hành và lựa chọn
  // đã lưu. Chỉ emulate media thì một giá trị cũ trong localStorage sẽ thắng.
  await page.emulateMedia({ colorScheme: theme });
  await page.evaluate(
    ([key, value]) => window.localStorage.setItem(key, value),
    [THEME_STORAGE_KEY, theme] as const,
  );
  // Theme chỉ được đọc lúc app khởi động (theme.tsx), nên phải reload để áp dụng.
  await page.reload();
  await page.waitForLoadState("load");

  const isDark = await page.evaluate(() =>
    document.documentElement.classList.contains("dark"),
  );
  if (isDark !== (theme === "dark")) {
    throw new Error(
      `snap: muốn chụp theme "${theme}" nhưng <html> ${isDark ? "có" : "không có"} class "dark" ` +
        `— kiểm tra THEME_STORAGE_KEY có khớp src/lib/theme.tsx không`,
    );
  }
}

/**
 * Chụp trang hiện tại ở 2 viewport × 2 theme. Trang phải đã được `goto` trước khi gọi.
 * Trả về danh sách ảnh đã chụp để spec có thể kiểm hoặc in ra.
 * Lưu ý: sau khi chạy, trang đang ở viewport mobile + theme dark (đã lưu localStorage).
 * Bước nào sau `snap` trong cùng test cần trạng thái khác thì tự đặt lại.
 */
export async function snap(
  page: Page,
  name: string,
  options: SnapOptions = {},
): Promise<SnapShot[]> {
  const shots: SnapShot[] = [];

  for (const theme of SNAP_THEMES) {
    for (const viewport of Object.keys(SNAP_VIEWPORTS) as SnapViewport[]) {
      await page.setViewportSize(SNAP_VIEWPORTS[viewport]);
      await applyTheme(page, theme);
      if (options.ready) {
        await options.ready(page, { viewport, theme });
      }
      // Font web tải bất đồng bộ; chụp trước khi font xong sẽ ra ảnh font hệ thống.
      await page.evaluate(() => document.fonts.ready.then(() => undefined));

      const path = `test-results/screens/${name}-${viewport}-${theme}.png`;
      await page.screenshot({ path, fullPage: options.fullPage ?? true });
      shots.push({ viewport, theme, path });
    }
  }

  return shots;
}
