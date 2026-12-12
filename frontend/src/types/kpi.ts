// Khớp backend/app/schemas/kpi.py (T-028a): KPI cá nhân của design.md mục 16, trang /me.

export type KpiKey =
  | "U1"
  | "U2"
  | "U3"
  | "U4"
  | "U5"
  | "U6"
  | "U7"
  | "U8"
  | "U9"
  | "U10"
  | "U11"
  | "U12";

/** ratio là 0–1 như mọi tỉ lệ khác của /api/stats; UI tự đổi sang %. */
export type KpiUnit = "seconds" | "ratio" | "days" | "count" | "usd" | "points";

/** not_tracked: app chưa thu thập số này (eval, mock…), KHÔNG phải "giá trị bằng 0". */
export type KpiReason = "insufficient_data" | "not_tracked";

export interface KpiItem {
  key: KpiKey;
  /** null ⇔ có `reason`. */
  value: number | null;
  unit: KpiUnit;
  /** null = không có mục tiêu app tự kiểm được (U1 cần mốc đo tay). */
  target: number | null;
  lower_is_better: boolean;
  /** null khi value hoặc target là null. */
  met: boolean | null;
  sample_size: number;
  reason: KpiReason | null;
  /** Một giá trị cho mỗi tuần trong Kpis.weeks (null = tuần đó không có dữ liệu); [] nếu KPI không có chuỗi theo tuần. */
  weekly: (number | null)[];
}

export interface Kpis {
  /** Thứ Hai của từng tuần, cũ trước (giờ VN). */
  weeks: string[];
  /** Luôn đủ U1 → U12. */
  items: KpiItem[];
}
