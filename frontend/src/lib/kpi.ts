import type { KpiItem, KpiKey, KpiUnit } from "@/types/kpi";

// Hiển thị KPI cá nhân (design.md mục 16) cho trang /me. Backend trả số thô + đơn vị; mọi chữ và
// cách định dạng nằm ở đây để test được mà không cần render.

/** U6 có 2 mục tiêu: tỉ lệ được liên hệ (backend kiểm `met`) và ≥ 40 apply (UI hiện cạnh). */
export const APPLY_TARGET_TOTAL = 40;

export interface KpiMeta {
  title: string;
  /** Cách app đo — người đọc cần biết số này đến từ đâu mới tin được nó. */
  measure: string;
  /** Mục tiêu viết sẵn khi không diễn đạt được bằng "≥/≤ số" (U1 so với mốc đo tay, U7 "tăng"). */
  targetText?: string;
  /** Hậu tố sau mục tiêu, vd. "/tháng" cho KPI tính theo tháng. */
  targetSuffix?: string;
  /** Danh từ sau số đếm (đơn vị "count"). */
  noun?: string;
  /** not_tracked: task nào sẽ làm cho KPI này đo được. */
  trackedBy?: string;
  /** insufficient_data vì thiếu cả một tính năng (không chỉ thiếu mẫu): nói rõ tính năng đó. */
  needs?: string;
}

export const KPI_META: Record<KpiKey, KpiMeta> = {
  U1: {
    title: "Thời gian lọc JD",
    measure: "Trung vị thời gian từ lúc JD vào app đến khi bạn Lưu/Bỏ qua",
    targetText: "Giảm ≥ 70% so với mốc đo tay",
  },
  U2: {
    title: "Gợi ý đúng ý mình",
    measure: "% JD bạn quyết định giống gợi ý nên apply của app",
    needs: "Cần gợi ý nên apply (T-023)",
  },
  U3: {
    title: "Không bỏ lỡ job tốt",
    measure: "% đơn đã apply mà app chấm dưới 50 điểm",
    needs: "Cần điểm phù hợp (T-022)",
  },
  U4: {
    title: "Độ chính xác trích xuất",
    measure: "Eval trên 40 JD đã gán nhãn",
    trackedBy: "Sẽ đo khi có eval runner (T-034)",
  },
  U5: {
    title: "Dùng đều đặn",
    measure: "Số ngày có thao tác trong app, 7 ngày gần nhất",
  },
  U6: {
    title: "Phễu ứng tuyển",
    measure: "% đơn đã gửi được nhà tuyển dụng liên hệ",
  },
  U7: {
    title: "Phỏng vấn tiến bộ",
    measure: "Điểm mock 3 buổi gần nhất so với 3 buổi đầu",
    targetText: "Tăng ≥ 1 điểm (thang 5)",
    trackedBy: "Sẽ đo khi có chấm điểm mock (T-043)",
  },
  U8: {
    title: "Biết giá trị thị trường",
    measure: "Số JD có ghi lương đứng sau “Giá của bạn” (mọi level)",
    noun: "JD",
  },
  U9: {
    title: "Biết học gì tiếp",
    measure: "Kỹ năng thiếu đã bổ sung vào hồ sơ mỗi tháng",
    targetSuffix: "/tháng",
    noun: "kỹ năng",
    trackedBy: "Cần lưu lịch sử kỹ năng của hồ sơ (chưa có task)",
  },
  U10: {
    title: "Chi phí AI",
    measure: "Tổng chi phí gọi AI trong tháng này",
    targetSuffix: "/tháng",
  },
  U11: {
    title: "Tốc độ phân tích JD",
    measure: "Trung vị thời gian trích xuất xong một JD",
  },
  U12: {
    title: "Ổn định",
    measure: "Số lần app hỏng khiến bạn không dùng được",
    targetText: "0 lần/tháng",
    noun: "lần",
    trackedBy: "Sẽ đo khi có observability (T-050)",
  },
};

const ONE_DECIMAL = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });
const USD = new Intl.NumberFormat("vi-VN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const WHOLE = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 0 });

/** U1 có thể là vài giờ, U11 vài giây → tự chọn đơn vị thay vì luôn in giây. */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${ONE_DECIMAL.format(seconds)} giây`;
  if (seconds < 3600) return `${WHOLE.format(seconds / 60)} phút`;
  if (seconds < 86_400) return `${ONE_DECIMAL.format(seconds / 3600)} giờ`;
  return `${ONE_DECIMAL.format(seconds / 86_400)} ngày`;
}

function formatAmount(value: number, unit: KpiUnit, key: KpiKey): string {
  switch (unit) {
    case "seconds":
      return formatDuration(value);
    case "ratio":
      return `${Math.round(value * 100)}%`;
    case "days":
      return `${WHOLE.format(value)}/7 ngày`;
    case "usd":
      return `${USD.format(value)} USD`;
    case "points":
      return `${value > 0 ? "+" : ""}${ONE_DECIMAL.format(value)} điểm`;
    case "count": {
      const noun = KPI_META[key].noun;
      return noun ? `${WHOLE.format(value)} ${noun}` : WHOLE.format(value);
    }
  }
}

/** null khi không có giá trị: UI hiện lý do (kpiStatus) thay cho một con số gây hiểu nhầm. */
export function formatKpiValue(item: KpiItem): string | null {
  return item.value === null ? null : formatAmount(item.value, item.unit, item.key);
}

/** Giá trị một tuần của sparkline, cùng định dạng với giá trị chính. */
export function formatKpiWeek(item: KpiItem, value: number | null): string {
  return value === null ? "không có dữ liệu" : formatAmount(value, item.unit, item.key);
}

export function formatKpiTarget(item: KpiItem): string | null {
  const meta = KPI_META[item.key];
  if (meta.targetText) return meta.targetText;
  if (item.target === null) return null;
  const sign = item.lower_is_better ? "≤" : "≥";
  return `${sign} ${formatAmount(item.target, item.unit, item.key)}${meta.targetSuffix ?? ""}`;
}

export type KpiTone = "success" | "warning" | "muted";

export interface KpiStatus {
  label: string;
  tone: KpiTone;
}

export function kpiStatus(item: KpiItem): KpiStatus {
  if (item.reason === "not_tracked") return { label: "Chưa đo được", tone: "muted" };
  if (item.reason === "insufficient_data" || item.value === null) {
    return { label: "Chưa đủ dữ liệu", tone: "muted" };
  }
  if (item.met === null) return { label: "Chưa có mốc so sánh", tone: "muted" };
  return item.met ? { label: "Đạt", tone: "success" } : { label: "Chưa đạt", tone: "warning" };
}

/** "2026-12-14" → "14/12" (Thứ Hai của tuần). */
export function formatWeek(monday: string): string {
  const [, month, day] = monday.split("-");
  return `${day}/${month}`;
}
