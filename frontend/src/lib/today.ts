import type { Application, ApplicationStatus } from "@/types/application";
import type { SkillLevel } from "@/types/profile";

// Logic thuần của trang Hôm nay (T-028b), tách khỏi component để test không cần render.

// Ngày "hôm nay" theo giờ Việt Nam như backend (/api/stats/today): mở app lúc 6h sáng ở Hà Nội
// thì UTC vẫn là hôm qua, và lời chào/danh sách việc sẽ lệch một ngày.
const VN_PARTS = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Ho_Chi_Minh",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

/** Ngày (YYYY-MM-DD) và giờ hiện tại ở Việt Nam. */
export function vnNow(now: Date = new Date()): { date: string; hour: number } {
  const parts = Object.fromEntries(VN_PARTS.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) };
}

export function greeting(hour: number): string {
  if (hour < 11) return "Chào buổi sáng";
  if (hour < 18) return "Chào buổi chiều";
  return "Chào buổi tối";
}

const WEEKDAYS = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

/** Ngày dạng YYYY-MM-DD → mốc UTC 00:00 của ngày đó: tính thứ/cộng ngày không lệch múi giờ. */
function utcDay(isoDate: string): Date {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
}

/** "2027-01-11" → "Thứ Hai, 11/01" (ui-spec 4.1). */
export function dayHeading(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${WEEKDAYS[utcDay(isoDate).getUTCDay()]}, ${day}/${month}`;
}

const SHORT_WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** "2026-12-18" → "T6 18/12": ngày hẹn trong danh sách việc, đọc nhanh là thứ mấy. */
export function shortDayLabel(isoDate: string): string {
  const [, month, day] = isoDate.split("-");
  return `${SHORT_WEEKDAYS[utcDay(isoDate).getUTCDay()]} ${day}/${month}`;
}

export function addDays(isoDate: string, days: number): string {
  const date = utcDay(isoDate);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export const TODO_DAYS = 7;

// Đơn đã khép lại thì ngày hẹn cũ không còn là việc phải làm. Offer vẫn còn: hạn trả lời offer.
const CLOSED: ReadonlySet<ApplicationStatus> = new Set(["rejected", "ghosted"]);

export interface Todo {
  app: Application;
  /** next_date đã qua mà đơn vẫn đang chạy — việc bị lỡ, cần làm trước tiên. */
  overdue: boolean;
}

/** "Việc cần làm" (ui-spec 4.1): next_date từ hôm nay tới 6 ngày sau (7 ngày) + việc quá hạn. */
export function upcomingTodos(apps: Application[], today: string): Todo[] {
  const last = addDays(today, TODO_DAYS - 1);
  return apps
    .filter((a) => a.next_date !== null && a.next_date <= last && !CLOSED.has(a.status))
    .map((app) => ({ app, overdue: (app.next_date ?? "") < today }))
    // Chuỗi YYYY-MM-DD so sánh theo thứ tự chữ = thứ tự ngày.
    .sort((x, y) => (x.app.next_date ?? "").localeCompare(y.app.next_date ?? ""));
}

/** Kỹ năng JD yêu cầu mà hồ sơ chưa có — dòng "Thiếu: …" của mỗi JD. */
export function missingSkills(required: string[] | null, owned: SkillLevel[]): string[] {
  // Backend đã normalize tên kỹ năng ở cả JD và hồ sơ; hạ chữ thường chỉ để chắc chắn.
  const have = new Set(owned.map((s) => s.name.toLowerCase()));
  return (required ?? []).filter((skill) => !have.has(skill.toLowerCase()));
}
