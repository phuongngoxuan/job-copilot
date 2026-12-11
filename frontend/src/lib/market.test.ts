import { describe, expect, it } from "vitest";

import {
  defaultTrendSlots,
  donutSegments,
  formatShare,
  lineSegments,
  parseWeeks,
  toggleTrendSkill,
} from "@/lib/market";

describe("parseWeeks", () => {
  it("chỉ nhận 4/8/12, còn lại về 8", () => {
    expect(parseWeeks("4")).toBe(4);
    expect(parseWeeks("12")).toBe(12);
    expect(parseWeeks("5")).toBe(8);
    expect(parseWeeks(null)).toBe(8);
  });
});

describe("formatShare", () => {
  it("làm tròn phần trăm, null thành gạch", () => {
    expect(formatShare(0.756)).toBe("76%");
    expect(formatShare(0)).toBe("0%");
    expect(formatShare(null)).toBe("—");
  });
});

describe("trend slots", () => {
  it("mặc định là 5 kỹ năng đầu, thiếu thì để trống", () => {
    expect(defaultTrendSlots(["a", "b"])).toEqual(["a", "b", null, null, null]);
    expect(defaultTrendSlots(["a", "b", "c", "d", "e", "f"])).toEqual(["a", "b", "c", "d", "e"]);
  });

  it("bỏ chọn giữ nguyên vị trí (màu) của kỹ năng còn lại", () => {
    expect(toggleTrendSkill(["a", "b", "c", null, null], "b")).toEqual(["a", null, "c", null, null]);
  });

  it("chọn thêm lấp ô trống đầu tiên; đủ 5 thì không đổi", () => {
    expect(toggleTrendSkill(["a", null, "c", null, null], "x")).toEqual(["a", "x", "c", null, null]);
    const full = ["a", "b", "c", "d", "e"];
    expect(toggleTrendSkill(full, "x")).toBe(full);
  });
});

describe("lineSegments", () => {
  it("tách đường tại tuần không có dữ liệu thay vì vẽ như 0%", () => {
    const segments = lineSegments([0.5, null, 0, 1], { width: 300, height: 100, max: 1 });
    expect(segments).toEqual([
      [{ x: 0, y: 50 }],
      [
        { x: 200, y: 100 },
        { x: 300, y: 0 },
      ],
    ]);
  });

  it("một tuần duy nhất nằm giữa trục", () => {
    expect(lineSegments([0.5], { width: 300, height: 100, max: 1 })).toEqual([[{ x: 150, y: 50 }]]);
  });
});

describe("donutSegments", () => {
  it("cộng dồn theo pathLength 100, bỏ phần 0", () => {
    const segments = donutSegments([
      { value: "onsite", share: 0.25 },
      { value: "hybrid", share: 0 },
      { value: "remote", share: 0.75 },
    ]);
    expect(segments.map((s) => [s.value, s.start, s.length])).toEqual([
      ["onsite", 0, 25],
      ["remote", 25, 75],
    ]);
  });
});
