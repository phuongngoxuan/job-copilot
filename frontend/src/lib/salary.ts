// Logic thuần của trang Lương (ui-spec 4.7), tách khỏi component để test không cần DOM.
import { LEVEL_LABELS } from "@/components/inbox/labels";
import type { SalaryBand } from "@/types/stats";

const VI_NUMBER = new Intl.NumberFormat("vi-VN");

/** Level người dùng chọn cho "Giá thị trường của bạn". Không có "unknown": đó là nhóm dữ liệu. */
export const RATE_LEVELS = ["intern", "fresher", "junior", "middle", "senior", "lead"] as const;
export type RateLevel = (typeof RATE_LEVELS)[number];
/**
 * Profile chưa có cột level (T-027a) nên phải chọn tay. Middle là mặc định vì chủ repo đã đi làm
 * vài năm; đổi một lần là URL giữ lại.
 */
export const DEFAULT_RATE_LEVEL: RateLevel = "middle";

export function parseRateLevel(value: string | null): RateLevel {
  return RATE_LEVELS.find((l) => l === value) ?? DEFAULT_RATE_LEVEL;
}

export function bandLabel(level: string | null): string {
  if (level === null) return "Tất cả level";
  if (level === "unknown") return "Không rõ level";
  return LEVEL_LABELS[level] ?? level;
}

export function formatMillions(value: number | null): string {
  return value === null ? "—" : `${VI_NUMBER.format(value)} tr`;
}

export function formatRange(band: SalaryBand): string {
  if (band.p25 === null || band.p75 === null) return "—";
  if (band.p25 === band.p75) return formatMillions(band.p25);
  return `${VI_NUMBER.format(band.p25)}–${VI_NUMBER.format(band.p75)} tr`;
}

export type Expectation = "below" | "within" | "above";

/** Lương mong muốn so với P25–P75; null khi thiếu một trong hai phía để so. */
export function compareExpectation(expect: number | null, band: SalaryBand): Expectation | null {
  if (expect === null || band.p25 === null || band.p75 === null) return null;
  if (expect < band.p25) return "below";
  if (expect > band.p75) return "above";
  return "within";
}

const AXIS_STEP = 10;

/**
 * Mốc cuối trục chung cho mọi hàng: các level phải cùng thang mới so được với nhau. Tính cả
 * lương mong muốn để vạch đó không rơi ra ngoài biểu đồ.
 */
export function axisMax(bands: SalaryBand[], expect: number | null): number {
  const dataTop = Math.max(0, ...bands.map((b) => b.p75 ?? 0));
  // Lương mong muốn quá cao (vd. 500 tr) không được ép mọi bar thành vạch mỏng: kẹp ở 1,5× P75
  // lớn nhất, vạch mong muốn khi đó nằm ở mép phải (positionOf kẹp 100%).
  const wanted = expect === null ? 0 : dataTop > 0 ? Math.min(expect, dataTop * 1.5) : expect;
  const top = Math.max(dataTop, wanted);
  return Math.max(AXIS_STEP, Math.ceil(top / AXIS_STEP) * AXIS_STEP);
}

/** Vị trí (%) của một mức lương trên trục 0–max. */
export function positionOf(value: number, max: number): number {
  return Math.min(100, Math.max(0, (value / max) * 100));
}
