import { describe, expect, it } from "vitest";

import { formatRelativeDate, formatSalary, formatSalaryShort, scoreBand } from "@/lib/format";

describe("formatSalary", () => {
  it("formats a VND range in millions", () => {
    expect(formatSalary(25, 35, null)).toBe("25–35 tr");
  });

  it("formats open-ended ranges", () => {
    expect(formatSalary(null, 40, null)).toBe("Đến 40 tr");
    expect(formatSalary(20, null, null)).toBe("Từ 20 tr");
  });

  it("uses Vietnamese thousand separators", () => {
    expect(formatSalary(1200, 1500, null)).toBe("1.200–1.500 tr");
  });

  it("shows the original foreign-currency text with the converted amount", () => {
    expect(formatSalary(null, 50, "Up to 2.000 USD", "USD")).toBe("Up to 2.000 USD (~50 tr)");
    expect(formatSalary(25, 37, "1.000-1.500 USD", "USD")).toBe("1.000-1.500 USD (~25–37 tr)");
    expect(formatSalary(25, 35, "25-35 triệu", "VND")).toBe("25–35 tr");
  });

  it("short form shows only the converted amount for foreign currency", () => {
    expect(formatSalaryShort(null, 48, "Up to 2.000 USD", "USD")).toBe("~48 tr");
    expect(formatSalaryShort(25, 35, null, "VND")).toBe("25–35 tr");
  });

  it("falls back to the raw text, then 'Thoả thuận'", () => {
    expect(formatSalary(null, null, "Up to 2000 USD")).toBe("Up to 2000 USD");
    expect(formatSalary(null, null, null)).toBe("Thoả thuận");
  });
});

describe("scoreBand", () => {
  it.each([
    [92, "Rất hợp"],
    [80, "Rất hợp"],
    [79, "Hợp"],
    [65, "Hợp"],
    [64, "Cân nhắc"],
    [50, "Cân nhắc"],
    [49, "Bỏ qua"],
    [0, "Bỏ qua"],
  ])("score %i → %s", (score, label) => {
    expect(scoreBand(score).label).toBe(label);
  });

  it("has a neutral band when the JD is not scored yet", () => {
    expect(scoreBand(null).label).toBe("Chưa chấm");
  });
});

describe("formatRelativeDate", () => {
  const now = new Date("2026-12-10T12:00:00Z");

  it("says 'hôm nay' for the same day", () => {
    expect(formatRelativeDate("2026-12-10T08:00:00Z", now)).toBe("hôm nay");
  });

  it("counts days", () => {
    expect(formatRelativeDate("2026-12-08T12:00:00Z", now)).toBe("2 ngày trước");
  });

  it("switches to weeks and months", () => {
    expect(formatRelativeDate("2026-11-26T12:00:00Z", now)).toBe("2 tuần trước");
    expect(formatRelativeDate("2026-09-01T12:00:00Z", now)).toBe("3 tháng trước");
  });
});
