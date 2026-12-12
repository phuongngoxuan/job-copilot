import { describe, expect, it } from "vitest";

import type { Application } from "@/types/application";

import {
  daysInStatus,
  formatConversion,
  groupByStatus,
  isStale,
  parseTrackerView,
  sortForTable,
  STALE_AFTER_DAYS,
  withStatus,
} from "./tracker";

function app(id: number, overrides: Partial<Application> = {}): Application {
  return {
    id,
    job_id: id,
    job: { id, title: "Backend", company: "ABC", final_score: 70 },
    status: "saved",
    applied_at: null,
    next_step: null,
    next_date: null,
    notes: null,
    status_changed_at: "2026-12-01T08:00:00Z",
    created_at: "2026-12-01T08:00:00Z",
    updated_at: "2026-12-01T08:00:00Z",
    ...overrides,
  };
}

const NOW = new Date("2026-12-12T09:00:00Z");

describe("daysInStatus / isStale (cảnh báo > 14 ngày)", () => {
  it("đếm số ngày trọn vẹn kể từ lần đổi trạng thái", () => {
    expect(daysInStatus("2026-12-12T07:00:00Z", NOW)).toBe(0);
    expect(daysInStatus("2026-12-01T08:00:00Z", NOW)).toBe(11);
  });

  it("đúng 14 ngày chưa đỏ, 15 ngày thì đỏ", () => {
    expect(STALE_AFTER_DAYS).toBe(14);
    expect(isStale(app(1, { status_changed_at: "2026-11-28T09:00:00Z" }), NOW)).toBe(false);
    expect(isStale(app(1, { status_changed_at: "2026-11-27T09:00:00Z" }), NOW)).toBe(true);
  });

  it("offer/rejected/ghosted là điểm dừng — không cảnh báo dù lâu", () => {
    const old = "2026-10-01T00:00:00Z";
    expect(isStale(app(1, { status: "offer", status_changed_at: old }), NOW)).toBe(false);
    expect(isStale(app(1, { status: "rejected", status_changed_at: old }), NOW)).toBe(false);
    expect(isStale(app(1, { status: "ghosted", status_changed_at: old }), NOW)).toBe(false);
  });
});

describe("groupByStatus", () => {
  it("đủ 7 cột theo thứ tự, cột trống vẫn có mảng rỗng", () => {
    const groups = groupByStatus([app(1), app(2, { status: "interview" })]);
    expect(Object.keys(groups)).toEqual([
      "saved",
      "applied",
      "screening",
      "interview",
      "offer",
      "rejected",
      "ghosted",
    ]);
    expect(groups.saved.map((a) => a.id)).toEqual([1]);
    expect(groups.interview.map((a) => a.id)).toEqual([2]);
    expect(groups.offer).toEqual([]);
  });

  it("trong cột: thẻ đổi trạng thái gần nhất lên đầu", () => {
    const groups = groupByStatus([
      app(1, { status_changed_at: "2026-12-01T00:00:00Z" }),
      app(2, { status_changed_at: "2026-12-05T00:00:00Z" }),
    ]);
    expect(groups.saved.map((a) => a.id)).toEqual([2, 1]);
  });
});

describe("sortForTable (dạng bảng)", () => {
  it("theo thứ tự cột của Kanban, trong cùng trạng thái thẻ mới đổi lên trước", () => {
    const rows = sortForTable([
      app(1, { status: "interview" }),
      app(2, { status: "saved", status_changed_at: "2026-12-01T00:00:00Z" }),
      app(3, { status: "saved", status_changed_at: "2026-12-05T00:00:00Z" }),
      app(4, { status: "rejected" }),
    ]);
    expect(rows.map((a) => a.id)).toEqual([3, 2, 1, 4]);
  });
});

describe("formatConversion (tỉ lệ chuyển đổi của phễu)", () => {
  it("làm tròn về phần trăm nguyên", () => {
    expect(formatConversion(0.6667)).toBe("67%");
    expect(formatConversion(1)).toBe("100%");
    expect(formatConversion(0)).toBe("0%");
  });

  it("bước đầu tiên hoặc bước trước bằng 0 (API trả null) → không có tỉ lệ", () => {
    expect(formatConversion(null)).toBeNull();
  });
});

describe("parseTrackerView (nhớ lựa chọn Kanban/Bảng)", () => {
  it("chỉ nhận đúng giá trị đã biết, còn lại về Kanban mặc định", () => {
    expect(parseTrackerView("table")).toBe("table");
    expect(parseTrackerView("kanban")).toBe("kanban");
    expect(parseTrackerView(null)).toBe("kanban");
    expect(parseTrackerView("grid")).toBe("kanban");
  });
});

describe("withStatus (cập nhật lạc quan)", () => {
  it("chỉ đổi thẻ được kéo, đặt lại mốc ngày, không sửa mảng gốc", () => {
    const list = [app(1), app(2)];
    const next = withStatus(list, 2, "applied", NOW);
    expect(next.find((a) => a.id === 2)).toMatchObject({
      status: "applied",
      status_changed_at: NOW.toISOString(),
    });
    expect(next.find((a) => a.id === 1)).toBe(list[0]);
    expect(list[1]?.status).toBe("saved");
  });
});
