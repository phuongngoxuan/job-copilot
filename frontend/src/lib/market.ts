// Logic thuần của trang Thị trường (ui-spec 4.6), tách khỏi component để test không cần DOM.

export const WEEK_OPTIONS = [4, 8, 12] as const;
export const DEFAULT_WEEKS = 8;
/** Backend nhận tối đa 5 kỹ năng cho /skills/trend (MAX_TREND_SKILLS). */
export const TREND_SLOTS = 5;

export const WORK_MODE_CHART_LABELS: Record<string, string> = {
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
  unknown: "Không rõ",
};

export const COMPANY_TYPE_LABELS: Record<string, string> = {
  product: "Product",
  outsource: "Outsource",
  startup: "Startup",
  bank: "Ngân hàng",
  unknown: "Không rõ",
};

/**
 * Màu theo VỊ TRÍ ô (slot), không theo thứ hạng: bỏ chọn một kỹ năng thì các kỹ năng còn lại
 * giữ nguyên màu. Bảng 5 màu đã chạy validator CVD (skill dataviz), token ở index.css.
 */
export const SERIES_STROKE = [
  "stroke-chart-1",
  "stroke-chart-2",
  "stroke-chart-3",
  "stroke-chart-4",
  "stroke-chart-5",
] as const;
export const SERIES_BG = ["bg-chart-1", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-5"] as const;

export function parseWeeks(value: string | null): number {
  const n = Number(value);
  return WEEK_OPTIONS.find((w) => w === n) ?? DEFAULT_WEEKS;
}

export function formatShare(share: number | null): string {
  return share === null ? "—" : `${Math.round(share * 100)}%`;
}

export type TrendSlots = (string | null)[];

export function defaultTrendSlots(skills: string[]): TrendSlots {
  const top = skills.slice(0, TREND_SLOTS);
  return [...top, ...Array<null>(TREND_SLOTS - top.length).fill(null)];
}

export function toggleTrendSkill(slots: TrendSlots, skill: string): TrendSlots {
  const at = slots.indexOf(skill);
  if (at !== -1) return slots.map((s, i) => (i === at ? null : s));
  const free = slots.indexOf(null);
  if (free === -1) return slots;
  return slots.map((s, i) => (i === free ? skill : s));
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Toạ độ đường xu hướng, tách thành nhiều đoạn tại tuần `null` (tuần không có JD):
 * nối qua tuần đó hoặc coi là 0% đều là bịa dữ liệu.
 */
export function lineSegments(
  values: (number | null)[],
  { width, height, max }: { width: number; height: number; max: number },
): Point[][] {
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  const segments: Point[][] = [];
  let current: Point[] = [];
  values.forEach((value, i) => {
    if (value === null) {
      if (current.length) segments.push(current);
      current = [];
      return;
    }
    const x = values.length > 1 ? i * step : width / 2;
    current.push({ x, y: height - (max > 0 ? (value / max) * height : 0) });
  });
  if (current.length) segments.push(current);
  return segments;
}

export interface DonutSegment {
  value: string;
  /** Theo pathLength = 100 của vòng tròn SVG. */
  start: number;
  length: number;
}

export function donutSegments(items: { value: string; share: number }[]): DonutSegment[] {
  let start = 0;
  const segments: DonutSegment[] = [];
  for (const item of items) {
    const length = item.share * 100;
    if (length > 0) segments.push({ value: item.value, start, length });
    start += length;
  }
  return segments;
}
