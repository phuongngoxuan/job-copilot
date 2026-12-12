// Định dạng hiển thị theo ui-spec mục 3: lương "25–35 tr", ngày tương đối, số kiểu Việt Nam.

const VI_NUMBER = new Intl.NumberFormat("vi-VN");

function isForeign(currency: string | null): boolean {
  return currency !== null && currency !== "VND";
}

/** "25–35" hoặc "48" (triệu VND), null nếu không có số. */
function vndAmount(min: number | null, max: number | null): string | null {
  const single = max ?? min;
  if (single === null) return null;
  return min !== null && max !== null && min !== max
    ? `${VI_NUMBER.format(min)}–${VI_NUMBER.format(max)}`
    : VI_NUMBER.format(single);
}

/**
 * Bản ngắn cho bảng: lương ngoại tệ chỉ hiện số đã quy đổi kèm "~" (để biết là ước tính),
 * nguyên văn ngoại tệ xem ở panel. Lương VND giống `formatSalary`.
 */
export function formatSalaryShort(
  min: number | null,
  max: number | null,
  raw: string | null,
  currency: string | null,
): string {
  const vnd = vndAmount(min, max);
  if (isForeign(currency) && vnd !== null) return `~${vnd} tr`;
  return formatSalary(min, max, raw);
}

/** Lương đã lưu bằng triệu VND (backend quy đổi), nên ở đây chỉ việc in ra. */
export function formatSalary(
  min: number | null,
  max: number | null,
  raw: string | null,
  currency: string | null = "VND",
): string {
  // Lương ngoại tệ: giữ nguyên văn JD để người đọc đối chiếu, kèm số đã quy đổi
  // (ui-spec 3: "Up to 2.000 USD (~50 tr)").
  const rawText = raw?.trim();
  const vnd = vndAmount(min, max);
  if (isForeign(currency) && rawText && vnd !== null) {
    return `${rawText} (~${vnd} tr)`;
  }
  if (min !== null && max !== null) {
    return min === max
      ? `${VI_NUMBER.format(min)} tr`
      : `${VI_NUMBER.format(min)}–${VI_NUMBER.format(max)} tr`;
  }
  if (max !== null) return `Đến ${VI_NUMBER.format(max)} tr`;
  if (min !== null) return `Từ ${VI_NUMBER.format(min)} tr`;
  // Không có số: hiện nguyên văn JD (vd. "Cạnh tranh") thay vì đoán.
  return raw?.trim() || "Thoả thuận";
}

export interface ScoreBand {
  label: string;
  // Class Tailwind theo token (ui-spec 2.2 — thang điểm phù hợp), không dùng mã màu.
  className: string;
}

export function scoreBand(score: number | null): ScoreBand {
  if (score === null) {
    return { label: "Chưa chấm", className: "border-border text-muted-foreground" };
  }
  if (score >= 80) {
    return { label: "Rất hợp", className: "border-success/30 bg-success/10 text-success" };
  }
  if (score >= 65) {
    return { label: "Hợp", className: "border-primary/30 bg-primary/10 text-primary" };
  }
  if (score >= 50) {
    return { label: "Cân nhắc", className: "border-warning/30 bg-warning/10 text-warning" };
  }
  return { label: "Bỏ qua", className: "border-border bg-muted text-muted-foreground" };
}

const DAY_MS = 24 * 60 * 60 * 1000;

export function formatRelativeDate(iso: string, now: Date = new Date()): string {
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / DAY_MS);
  if (days <= 0) return "hôm nay";
  if (days < 14) return `${days} ngày trước`;
  if (days < 60) return `${Math.floor(days / 7)} tuần trước`;
  if (days < 365) return `${Math.floor(days / 30)} tháng trước`;
  return `${Math.floor(days / 365)} năm trước`;
}

export function formatFullDate(iso: string): string {
  return new Date(iso).toLocaleString("vi-VN", { dateStyle: "full", timeStyle: "short" });
}
