// Khớp backend/app/schemas/stats.py (T-026a). share là tỉ lệ 0–1, không phải phần trăm.

export interface SkillStat {
  skill: string;
  count: number;
  share: number;
  owned: boolean;
}

export interface SkillsStats {
  weeks: number;
  since: string;
  total_jobs: number;
  skills: SkillStat[];
}

export interface SkillTrendSeries {
  skill: string;
  counts: number[];
  // null = tuần đó không có JD nào (khác 0%: không có dữ liệu chứ không phải "không ai cần").
  shares: (number | null)[];
}

export interface SkillTrend {
  weeks: string[];
  totals: number[];
  series: SkillTrendSeries[];
}

export interface CategoryCount {
  value: string;
  count: number;
  share: number;
}

export interface CategoryStats {
  total_jobs: number;
  items: CategoryCount[];
}

export interface LearnNextItem {
  skill: string;
  count: number;
  share: number;
  // null = chưa có JD nào điểm ≥ 65 để so.
  high_score_share: number | null;
}

export interface LearnNext {
  high_score_jobs: number;
  items: LearnNextItem[];
}

// Lương (T-027a): triệu VND/tháng; p25/p50/p75 null khi n = 0.
export interface SalaryBand {
  /** null = mọi level gộp lại; "unknown" = JD không rõ level. */
  level: string | null;
  n: number;
  p25: number | null;
  p50: number | null;
  p75: number | null;
  /** n < 15: UI cảnh báo "ít dữ liệu" thay vì coi là giá thị trường. */
  low_confidence: boolean;
}

export interface SalaryStats {
  skill: string | null;
  overall: SalaryBand;
  /** Chỉ level có dữ liệu, theo thứ tự intern → lead, "unknown" cuối. */
  levels: SalaryBand[];
}

export interface MyMarketRate extends SalaryBand {
  /** 0 = hồ sơ chưa có kỹ năng nào để so → n luôn 0. */
  profile_skills: number;
  min_skill_match: number;
}

export interface MarketFilters {
  weeks: number;
  role: string;
}
