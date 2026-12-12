import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// Acceptance T-003: "KHÔNG có mã màu hex trong src/**/*.tsx" (ui-spec mục 2 —
// chỉ dùng token/Tailwind theme classes). Quét toàn bộ .tsx dưới src/.
const SRC_DIR = join(__dirname, "..");
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/;

function listTsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      out.push(...listTsxFiles(full));
    } else if (entry.endsWith(".tsx")) {
      out.push(full);
    }
  }
  return out;
}

describe("quy tắc: không mã màu hex trong .tsx", () => {
  it("không có file .tsx nào chứa mã hex (#rrggbb, #rgb, ...)", () => {
    const offenders: string[] = [];
    for (const file of listTsxFiles(SRC_DIR)) {
      const content = readFileSync(file, "utf-8");
      if (HEX_COLOR_RE.test(content)) {
        offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
