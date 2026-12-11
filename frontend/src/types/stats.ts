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

export interface MarketFilters {
  weeks: number;
  role: string;
}
