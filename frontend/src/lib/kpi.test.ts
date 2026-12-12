import { describe, expect, it } from "vitest";

import {
  APPLY_TARGET_TOTAL,
  formatDuration,
  formatKpiTarget,
  formatKpiValue,
  KPI_META,
  kpiStatus,
} from "@/lib/kpi";
import type { KpiItem, KpiKey } from "@/types/kpi";

function item(overrides: Partial<KpiItem> & { key: KpiKey }): KpiItem {
  return {
    value: null,
    unit: "count",
    target: null,
    lower_is_better: false,
    met: null,
    sample_size: 0,
    reason: null,
    weekly: [],
    ...overrides,
  };
}

const ALL_KEYS: KpiKey[] = ["U1", "U2", "U3", "U4", "U5", "U6", "U7", "U8", "U9", "U10", "U11", "U12"];

describe("KPI_META", () => {
  it("có tên và cách đo cho mọi KPI của design.md mục 16", () => {
    for (const key of ALL_KEYS) {
      expect(KPI_META[key].title).not.toBe("");
      expect(KPI_META[key].measure).not.toBe("");
    }
  });

  it("KPI chưa đo được nói rõ task nào sẽ đo", () => {
    expect(KPI_META.U4.trackedBy).toContain("T-034");
    expect(KPI_META.U7.trackedBy).toContain("T-043");
    expect(KPI_META.U12.trackedBy).toContain("T-050");
    expect(KPI_META.U9.trackedBy).toBeTruthy();
  });

  it("U8 ghi rõ đếm mọi level", () => {
    expect(KPI_META.U8.measure).toContain("mọi level");
  });
});

describe("formatDuration", () => {
  it("chọn đơn vị dễ đọc", () => {
    expect(formatDuration(42)).toBe("42 giây");
    expect(formatDuration(6.2)).toBe("6,2 giây");
    expect(formatDuration(150)).toBe("3 phút");
    expect(formatDuration(5400)).toBe("1,5 giờ");
    expect(formatDuration(3 * 86_400)).toBe("3 ngày");
  });

  it("làm tròn xong mới chọn đơn vị: không ra '60 giây' hay '60 phút'", () => {
    expect(formatDuration(59.97)).toBe("1 phút");
    expect(formatDuration(3599)).toBe("1 giờ");
  });
});

describe("formatKpiValue", () => {
  it("mỗi đơn vị một kiểu hiển thị", () => {
    expect(formatKpiValue(item({ key: "U2", unit: "ratio", value: 0.825 }))).toBe("83%");
    expect(formatKpiValue(item({ key: "U5", unit: "days", value: 4 }))).toBe("4/7 ngày");
    expect(formatKpiValue(item({ key: "U8", unit: "count", value: 18 }))).toBe("18 JD");
    expect(formatKpiValue(item({ key: "U10", unit: "usd", value: 3.4167 }))).toBe("3,42 USD");
    expect(formatKpiValue(item({ key: "U11", unit: "seconds", value: 6.2 }))).toBe("6,2 giây");
    expect(formatKpiValue(item({ key: "U7", unit: "points", value: 1.2 }))).toBe("+1,2 điểm");
  });

  it("không có giá trị → null (UI hiện lý do thay cho số)", () => {
    expect(formatKpiValue(item({ key: "U2", unit: "ratio", reason: "insufficient_data" }))).toBeNull();
  });
});

describe("formatKpiTarget", () => {
  it("dấu so sánh theo lower_is_better", () => {
    expect(formatKpiTarget(item({ key: "U2", unit: "ratio", target: 0.8 }))).toBe("≥ 80%");
    expect(formatKpiTarget(item({ key: "U3", unit: "ratio", target: 0.1, lower_is_better: true }))).toBe(
      "≤ 10%",
    );
    expect(formatKpiTarget(item({ key: "U5", unit: "days", target: 5 }))).toBe("≥ 5/7 ngày");
    expect(formatKpiTarget(item({ key: "U10", unit: "usd", target: 10, lower_is_better: true }))).toBe(
      "≤ 10,00 USD/tháng",
    );
  });

  it("mục tiêu app không tự kiểm được thì dùng câu của design", () => {
    expect(formatKpiTarget(item({ key: "U1", unit: "seconds", target: null }))).toBe(
      "Giảm ≥ 70% so với mốc đo tay",
    );
    expect(formatKpiTarget(item({ key: "U12", unit: "count", target: 0, lower_is_better: true }))).toBe(
      "0 lần/tháng",
    );
  });

  it("U6 có thêm mục tiêu số apply", () => {
    expect(APPLY_TARGET_TOTAL).toBe(40);
  });
});

describe("kpiStatus", () => {
  it("đạt / chưa đạt theo met", () => {
    expect(kpiStatus(item({ key: "U2", value: 0.9, target: 0.8, met: true })).label).toBe("Đạt");
    expect(kpiStatus(item({ key: "U2", value: 0.5, target: 0.8, met: false })).label).toBe("Chưa đạt");
  });

  it("insufficient_data → chưa đủ dữ liệu, not_tracked → chưa đo được", () => {
    expect(kpiStatus(item({ key: "U2", reason: "insufficient_data" })).label).toBe("Chưa đủ dữ liệu");
    expect(kpiStatus(item({ key: "U4", reason: "not_tracked" })).label).toBe("Chưa đo được");
  });

  it("có số nhưng không có mục tiêu → không kết luận", () => {
    expect(kpiStatus(item({ key: "U1", value: 3600, target: null, met: null })).label).toBe(
      "Chưa có mốc so sánh",
    );
  });
});
