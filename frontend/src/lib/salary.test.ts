import { describe, expect, it } from "vitest";

import {
  axisMax,
  bandLabel,
  compareExpectation,
  DEFAULT_RATE_LEVEL,
  formatMillions,
  formatRange,
  parseRateLevel,
  positionOf,
} from "@/lib/salary";
import type { SalaryBand } from "@/types/stats";

function band(p25: number | null, p50: number | null, p75: number | null, n = 20): SalaryBand {
  return { level: "middle", n, p25, p50, p75, low_confidence: n < 15 };
}

describe("parseRateLevel", () => {
  it("nhận level hợp lệ, còn lại về mặc định", () => {
    expect(parseRateLevel("senior")).toBe("senior");
    expect(parseRateLevel(null)).toBe(DEFAULT_RATE_LEVEL);
    expect(parseRateLevel("boss")).toBe(DEFAULT_RATE_LEVEL);
    // "unknown" là nhóm dữ liệu, không phải level của người dùng.
    expect(parseRateLevel("unknown")).toBe(DEFAULT_RATE_LEVEL);
  });
});

describe("bandLabel", () => {
  it("null = mọi level, unknown = không rõ", () => {
    expect(bandLabel(null)).toBe("Tất cả level");
    expect(bandLabel("unknown")).toBe("Không rõ level");
    expect(bandLabel("middle")).toBe("Middle");
  });
});

describe("formatMillions / formatRange", () => {
  it("định dạng triệu kiểu Việt Nam, thiếu số → —", () => {
    expect(formatMillions(1200)).toBe("1.200 tr");
    expect(formatMillions(null)).toBe("—");
    expect(formatRange(band(20, 28, 35))).toBe("20–35 tr");
    expect(formatRange(band(30, 30, 30))).toBe("30 tr");
    expect(formatRange(band(null, null, null, 0))).toBe("—");
  });
});

describe("compareExpectation", () => {
  it("so lương mong muốn với P25–P75", () => {
    const b = band(20, 28, 35);
    expect(compareExpectation(15, b)).toBe("below");
    expect(compareExpectation(20, b)).toBe("within");
    expect(compareExpectation(35, b)).toBe("within");
    expect(compareExpectation(40, b)).toBe("above");
  });

  it("không có lương mong muốn hoặc band rỗng → null", () => {
    expect(compareExpectation(null, band(20, 28, 35))).toBeNull();
    expect(compareExpectation(30, band(null, null, null, 0))).toBeNull();
  });
});

describe("axisMax / positionOf", () => {
  it("trục làm tròn lên bội 10, tính cả lương mong muốn", () => {
    expect(axisMax([band(20, 28, 35), band(10, 12, 18)], null)).toBe(40);
    expect(axisMax([band(20, 28, 35)], 52)).toBe(60);
    expect(axisMax([band(null, null, null, 0)], null)).toBe(10);
  });

  it("lương mong muốn quá cao bị kẹp ở 1,5× P75 lớn nhất", () => {
    expect(axisMax([band(20, 28, 35)], 500)).toBe(60);
  });

  it("vị trí % trên trục, kẹp trong 0–100", () => {
    expect(positionOf(20, 40)).toBe(50);
    expect(positionOf(80, 40)).toBe(100);
  });
});
