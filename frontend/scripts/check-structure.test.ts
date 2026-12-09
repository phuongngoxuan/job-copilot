import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { checkStructure } from "./check-structure.mjs";

// Acceptance T-006b: mỗi quy tắc phải chứng minh được là BẮT được vi phạm.
// Mỗi test dựng một cây src/ tối thiểu hợp lệ trong thư mục tạm, thêm đúng
// MỘT vi phạm, rồi kiểm tra script báo đúng quy tắc và đúng file.

type Violation = { rule: string; file: string; message: string };

let srcDir: string;

function write(relPath: string, content = "export {};\n"): void {
  const full = join(srcDir, relPath);
  mkdirSync(dirname(full), { recursive: true });
  writeFileSync(full, content);
}

function rulesFor(violations: Violation[], file: string): string[] {
  return violations.filter((v) => v.file === file).map((v) => v.rule);
}

beforeEach(() => {
  srcDir = join(mkdtempSync(join(tmpdir(), "jc-structure-")), "src");
  // Cây mẫu hợp lệ: mọi quy tắc đều pass.
  write("main.tsx");
  write("App.tsx");
  write("index.css", "body {}\n");
  write("api/client.ts", "export const get = (u: string) => fetch(u);\n");
  write("components/EmptyState.tsx");
  write("components/layout/AppShell.tsx");
  write("components/layout/AppShell.test.tsx");
  write("components/layout/navItems.ts");
  write("components/ui/button.tsx");
  write("components/ui/dropdown-menu.tsx");
  write("hooks/useJobs.ts");
  write("lib/theme.tsx");
  write("pages/InboxPage.tsx");
  write("test/setup.ts");
  write("test/no-hex-colors.test.ts");
});

afterEach(() => {
  rmSync(dirname(srcDir), { recursive: true, force: true });
});

describe("check-structure", () => {
  it("cây hợp lệ không có vi phạm", () => {
    expect(checkStructure(srcDir)).toEqual([]);
  });

  it("thư mục cấp 1 lạ trong src/ bị bắt", () => {
    write("utils/format.ts");
    expect(rulesFor(checkStructure(srcDir), "utils")).toEqual(["top-level"]);
  });

  it("file lạ ở gốc src/ bị bắt", () => {
    write("helpers.ts");
    expect(rulesFor(checkStructure(srcDir), "helpers.ts")).toEqual(["top-level"]);
  });

  it("trang không theo dạng <Tên>Page.tsx bị bắt", () => {
    write("pages/Inbox.tsx");
    write("pages/settingsPage.tsx");
    const v = checkStructure(srcDir);
    expect(rulesFor(v, "pages/Inbox.tsx")).toEqual(["page-name"]);
    expect(rulesFor(v, "pages/settingsPage.tsx")).toEqual(["page-name"]);
  });

  // Tên mẫu khác hẳn file trong cây hợp lệ: ổ đĩa Windows không phân biệt hoa/thường,
  // "emptyState.tsx" sẽ ghi đè "EmptyState.tsx" và test không còn kiểm được gì.
  it("component .tsx không PascalCase bị bắt", () => {
    write("components/scoreBadge.tsx");
    expect(rulesFor(checkStructure(srcDir), "components/scoreBadge.tsx")).toEqual([
      "component-name",
    ]);
  });

  it("file .ts đi kèm trong components/ không camelCase bị bắt", () => {
    write("components/NavHelpers.ts");
    expect(rulesFor(checkStructure(srcDir), "components/NavHelpers.ts")).toEqual([
      "component-name",
    ]);
  });

  it("thư mục con của components/ không kebab-case bị bắt", () => {
    write("components/JobTable/Row.tsx");
    expect(rulesFor(checkStructure(srcDir), "components/JobTable")).toEqual(["component-name"]);
  });

  it("component shadcn trong ui/ không kebab-case bị bắt", () => {
    write("components/ui/DropdownMenu.tsx");
    expect(rulesFor(checkStructure(srcDir), "components/ui/DropdownMenu.tsx")).toEqual(["ui-name"]);
  });

  it("hook không dạng use<Tên>.ts bị bắt", () => {
    write("hooks/jobs.ts");
    write("hooks/useprofile.ts");
    const v = checkStructure(srcDir);
    expect(rulesFor(v, "hooks/jobs.ts")).toEqual(["hook-name"]);
    expect(rulesFor(v, "hooks/useprofile.ts")).toEqual(["hook-name"]);
  });

  it("gọi fetch ngoài src/api bị bắt (kể cả window.fetch)", () => {
    write("pages/TodayPage.tsx", "export const x = () => fetch('/api/jobs');\n");
    write("lib/net.ts", "export const y = () => window.fetch('/api');\n");
    const v = checkStructure(srcDir);
    expect(rulesFor(v, "pages/TodayPage.tsx")).toEqual(["fetch-outside-api"]);
    expect(rulesFor(v, "lib/net.ts")).toEqual(["fetch-outside-api"]);
  });

  it("refetch/prefetchQuery và fetch trong comment không bị bắt nhầm", () => {
    write(
      "pages/TodayPage.tsx",
      [
        "// không gọi fetch( trực tiếp ở đây",
        "/* fetch('/x') */",
        "export const z = (q: { refetch(): void }) => q.refetch();",
        "",
      ].join("\n"),
    );
    expect(checkStructure(srcDir)).toEqual([]);
  });

  it("mã màu hex trong .tsx bị bắt", () => {
    write("components/Badge.tsx", "export const c = 'text-[#ff0000]';\n");
    expect(rulesFor(checkStructure(srcDir), "components/Badge.tsx")).toEqual(["hex-color"]);
  });

  it("test không đặt cạnh file nguồn bị bắt", () => {
    write("components/Orphan.test.tsx");
    expect(rulesFor(checkStructure(srcDir), "components/Orphan.test.tsx")).toEqual([
      "test-location",
    ]);
  });

  it("test dùng .spec thay vì .test bị bắt", () => {
    // Đặt trong src/test: ở đó chỉ nhánh .spec bắt được (nhánh "cạnh file nguồn" được miễn),
    // nên test này fail nếu nhánh .spec bị xoá.
    write("test/guard.spec.ts");
    expect(rulesFor(checkStructure(srcDir), "test/guard.spec.ts")).toEqual(["test-location"]);
  });

  it("test lệch hoa/thường với file nguồn bị bắt trên mọi hệ điều hành", () => {
    // Cặp tên mới (không trùng file nào trong cây mẫu) để Windows không ghi đè lên file sẵn có.
    write("components/ScoreChart.tsx");
    write("components/Scorechart.test.tsx");
    expect(rulesFor(checkStructure(srcDir), "components/Scorechart.test.tsx")).toEqual([
      "test-location",
    ]);
  });

  it("optional call fetch?.() ngoài src/api bị bắt", () => {
    write("lib/net.ts", "export const f = () => fetch?.('/x');\n");
    expect(rulesFor(checkStructure(srcDir), "lib/net.ts")).toEqual(["fetch-outside-api"]);
  });

  it("asset không phải code trong components/ không bị luật tên", () => {
    write("components/layout/logo.svg", "<svg/>");
    write("components/Button.module.css", ".a {}");
    expect(checkStructure(srcDir)).toEqual([]);
  });
});
