import {
  APPLICATION_STATUSES,
  type Application,
  type ApplicationStatus,
} from "@/types/application";

// Logic thuần của Tracker (T-025a), tách khỏi component để test không cần render.

export const STATUS_LABEL: Record<ApplicationStatus, string> = {
  saved: "Đã lưu",
  applied: "Đã apply",
  screening: "Sàng lọc",
  interview: "Phỏng vấn",
  offer: "Offer",
  rejected: "Bị từ chối",
  ghosted: "Mất liên lạc",
};

// ui-spec 2.2 "Trạng thái ứng tuyển". Bảng màu Tailwind mặc định (không phải mã hex) vì design
// token chưa có 7 màu trạng thái; chỉ dùng cho chấm màu nhỏ ở tiêu đề cột nên đủ tương phản cả 2 theme.
export const STATUS_DOT: Record<ApplicationStatus, string> = {
  saved: "bg-slate-400",
  applied: "bg-blue-500",
  screening: "bg-violet-500",
  interview: "bg-amber-500",
  offer: "bg-green-600",
  rejected: "bg-red-400",
  ghosted: "bg-gray-400",
};

export const STALE_AFTER_DAYS = 14;

// Đơn đã có kết quả thì "lâu không cập nhật" là bình thường, cảnh báo chỉ gây nhiễu.
const FINAL_STATUSES: ReadonlySet<ApplicationStatus> = new Set(["offer", "rejected", "ghosted"]);

const DAY_MS = 24 * 60 * 60 * 1000;

export function daysInStatus(statusChangedAt: string, now: Date = new Date()): number {
  return Math.max(0, Math.floor((now.getTime() - new Date(statusChangedAt).getTime()) / DAY_MS));
}

export function isStale(app: Application, now: Date = new Date()): boolean {
  return (
    !FINAL_STATUSES.has(app.status) && daysInStatus(app.status_changed_at, now) > STALE_AFTER_DAYS
  );
}

export function groupByStatus(apps: Application[]): Record<ApplicationStatus, Application[]> {
  // fromEntries trả Record<string, …>; ép kiểu an toàn vì key lấy đủ từ APPLICATION_STATUSES.
  const groups = Object.fromEntries(
    APPLICATION_STATUSES.map((s) => [s, [] as Application[]]),
  ) as Record<ApplicationStatus, Application[]>;
  for (const a of apps) groups[a.status].push(a);
  // Thẻ vừa chuyển cột nằm trên cùng — người dùng thấy ngay chỗ thẻ mình vừa thả.
  for (const list of Object.values(groups)) {
    list.sort((x, y) => y.status_changed_at.localeCompare(x.status_changed_at));
  }
  return groups;
}

/** Bản sao danh sách với một thẻ đã đổi trạng thái — dùng cho cập nhật lạc quan trước khi server trả lời. */
export function withStatus(
  apps: Application[],
  id: number,
  status: ApplicationStatus,
  now: Date = new Date(),
): Application[] {
  return apps.map((a) =>
    a.id === id ? { ...a, status, status_changed_at: now.toISOString() } : a,
  );
}
