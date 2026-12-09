#!/usr/bin/env node
// T-006b — lint cấu trúc frontend. Không dùng dependency nào (chỉ node:fs/node:path)
// để script chạy được ngay sau `npm ci` và không kéo thêm gói vào stack.
//
// Vì sao cần: eslint kiểm cú pháp/quy ước trong TỪNG file, còn quy tắc về
// VỊ TRÍ và TÊN file (trang ở đâu, gọi API ở đâu, test đặt ở đâu) thì không.
// Agent tạo file mới liên tục, nên quy tắc phải được máy kiểm chứ không dựa trí nhớ.
//
// Dùng: `node scripts/check-structure.mjs` (đã gắn vào `npm run lint`).
// Thoát mã 1 và in danh sách vi phạm nếu có.

import { readdirSync, readFileSync, realpathSync, statSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

// Thư mục cấp 1 được phép trong src/. Thêm thư mục mới = sửa danh sách này
// (có chủ đích, hiện trong diff) thay vì để cấu trúc trôi dần.
const ALLOWED_TOP_DIRS = new Set(["api", "components", "hooks", "lib", "pages", "test", "types"]);
const ALLOWED_TOP_FILES = new Set([
  "App.tsx",
  "App.test.tsx",
  "main.tsx",
  "index.css",
  "vite-env.d.ts",
]);

const PAGE_RE = /^[A-Z][A-Za-z0-9]*Page(\.test)?\.tsx$/;
const COMPONENT_TSX_RE = /^[A-Z][A-Za-z0-9]*(\.test)?\.tsx$/;
// .ts trong components/ là dữ liệu/helper đi kèm component (vd. navItems.ts) → camelCase.
const COMPONENT_TS_RE = /^[a-z][A-Za-z0-9]*(\.test)?\.ts$/;
const KEBAB_DIR_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
// shadcn/ui sinh file kebab-case (dropdown-menu.tsx); giữ nguyên để `npx shadcn add` không phải đổi tên.
const UI_RE = /^[a-z][a-z0-9]*(-[a-z0-9]+)*(\.test)?\.tsx?$/;
const HOOK_RE = /^use[A-Z][A-Za-z0-9]*(\.test)?\.tsx?$/;
// Cùng regex với src/test/no-hex-colors.test.ts (T-003) để hai nơi không lệch nhau.
const HEX_COLOR_RE = /#[0-9a-fA-F]{3,8}\b/;
// \b trước "fetch" nên `refetch(`/`prefetchQuery(` không khớp; `window.fetch(`, `fetch?.(` vẫn khớp.
// Không bắt alias (`const f = window.fetch; f(u)`): đó là cố tình lách, để code review bắt.
const FETCH_CALL_RE = /\bfetch\s*(\?\.\s*)?\(/;
const TEST_FILE_RE = /\.(test|spec)\.tsx?$/;
const CODE_FILE_RE = /\.tsx?$/;

function toPosix(p) {
  return p.split(sep).join("/");
}

function walk(dir) {
  const files = [];
  const dirs = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      dirs.push(full);
      const sub = walk(full);
      files.push(...sub.files);
      dirs.push(...sub.dirs);
    } else {
      files.push(full);
    }
  }
  return { files, dirs };
}

// Bỏ comment trước khi tìm fetch(, để câu giải thích kiểu "không gọi fetch( ở đây"
// không bị tính là vi phạm. Chỉ bỏ `//` đứng đầu dòng hoặc sau khoảng trắng,
// nên URL "http://..." trong chuỗi không bị cắt.
// Giới hạn đã biết (heuristic, không parse JS): chuỗi chứa "/*" hoặc " //" có thể làm
// cắt nhầm code phía sau → lọt vi phạm (false negative), không bao giờ báo nhầm.
function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "$1");
}

/**
 * Kiểm cấu trúc một thư mục src/.
 * @param {string} srcDir đường dẫn tuyệt đối tới src/
 * @returns {{ rule: string, file: string, message: string }[]} file là đường dẫn tương đối, dạng posix
 */
export function checkStructure(srcDir) {
  const violations = [];
  const add = (rule, file, message) => violations.push({ rule, file, message });

  for (const entry of readdirSync(srcDir)) {
    const isDir = statSync(join(srcDir, entry)).isDirectory();
    if (isDir && !ALLOWED_TOP_DIRS.has(entry)) {
      add(
        "top-level",
        entry,
        `thư mục src/${entry} không nằm trong danh sách cho phép: ${[...ALLOWED_TOP_DIRS].join(", ")}`,
      );
    } else if (!isDir && !ALLOWED_TOP_FILES.has(entry)) {
      add(
        "top-level",
        entry,
        `file src/${entry} không được đặt ở gốc src/ — chuyển vào thư mục phù hợp`,
      );
    }
  }

  const { files, dirs } = walk(srcDir);

  for (const full of dirs) {
    const rel = toPosix(relative(srcDir, full));
    const parts = rel.split("/");
    if (parts[0] === "components" && parts.length > 1 && parts[1] !== "ui") {
      const name = parts[parts.length - 1];
      if (!KEBAB_DIR_RE.test(name)) {
        add(
          "component-name",
          rel,
          "thư mục con trong components/ phải là kebab-case (vd. layout, job-table)",
        );
      }
    }
  }

  for (const full of files) {
    const rel = toPosix(relative(srcDir, full));
    const parts = rel.split("/");
    const name = parts[parts.length - 1];
    const top = parts.length > 1 ? parts[0] : null;
    const isTest = TEST_FILE_RE.test(name);

    if (top === "pages" && !PAGE_RE.test(name)) {
      add("page-name", rel, "trang phải đặt tên <TênPascal>Page.tsx (vd. InboxPage.tsx)");
    }

    if (top === "components" && parts[1] === "ui" && parts.length > 2) {
      if (!UI_RE.test(name)) {
        add(
          "ui-name",
          rel,
          "component shadcn trong components/ui phải là kebab-case (vd. dropdown-menu.tsx)",
        );
      }
    } else if (top === "components") {
      // Chỉ đặt luật tên cho code; asset (svg, css module) giữ tên theo thói quen riêng.
      const ok = name.endsWith(".tsx")
        ? COMPONENT_TSX_RE.test(name)
        : !name.endsWith(".ts") || COMPONENT_TS_RE.test(name);
      if (!ok) {
        add(
          "component-name",
          rel,
          "component .tsx phải PascalCase; file .ts đi kèm phải camelCase",
        );
      }
    }

    if (top === "hooks" && !HOOK_RE.test(name)) {
      add("hook-name", rel, "hook phải đặt tên use<TênPascal>.ts (vd. useJobs.ts)");
    }

    if (isTest) {
      // Test toàn cục (setup, guard quét cả src/) nằm trong src/test — được miễn.
      if (name.includes(".spec.")) {
        add(
          "test-location",
          rel,
          "test trong src/ dùng đuôi .test.ts(x); .spec.ts dành cho Playwright trong tests/",
        );
      } else if (top !== "test") {
        const base = name.replace(/\.test\.tsx?$/, "");
        // So tên trong readdir thay vì existsSync: Windows không phân biệt hoa/thường nên
        // existsSync("Appshell.tsx") vẫn true khi chỉ có AppShell.tsx → local xanh, CI Linux đỏ.
        const siblings = readdirSync(dirname(full));
        if (!siblings.includes(`${base}.tsx`) && !siblings.includes(`${base}.ts`)) {
          add("test-location", rel, `test phải đặt cạnh file nguồn ${base}.ts(x) cùng thư mục`);
        }
      }
    }

    if (!CODE_FILE_RE.test(name)) continue;
    const source = readFileSync(full, "utf-8");

    if (!isTest && top !== "api" && FETCH_CALL_RE.test(stripComments(source))) {
      add(
        "fetch-outside-api",
        rel,
        "chỉ gọi fetch trong src/api/**; component dùng hook TanStack Query",
      );
    }

    if (name.endsWith(".tsx") && HEX_COLOR_RE.test(source)) {
      add(
        "hex-color",
        rel,
        "không dùng mã màu hex trong .tsx — dùng token/Tailwind theme (ui-spec mục 2)",
      );
    }
  }

  return violations;
}

// realpath cả hai vế: nếu repo nằm sau symlink/junction/`subst`, import.meta.url là đường
// thật còn argv[1] thì không → so trực tiếp sẽ ra false và lint im lặng "pass" mà không kiểm gì.
function isRunDirectly() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    // argv[1] không tồn tại trên đĩa (vd. chạy qua REPL) → chắc chắn không phải CLI của file này.
    return false;
  }
}

const isMain = isRunDirectly();
if (isMain) {
  const srcDir = join(dirname(fileURLToPath(import.meta.url)), "..", "src");
  const violations = checkStructure(srcDir);
  if (violations.length > 0) {
    console.error(`check-structure: ${violations.length} vi phạm`);
    for (const v of violations) {
      console.error(`  [${v.rule}] src/${v.file}: ${v.message}`);
    }
    process.exit(1);
  }
  console.log("check-structure: OK");
}
