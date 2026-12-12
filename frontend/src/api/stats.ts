import { apiRequest } from "@/api/http";
import type {
  CategoryStats,
  LearnNext,
  MarketFilters,
  MyMarketRate,
  SalaryStats,
  SkillsStats,
  SkillTrend,
} from "@/types/stats";
import type { Kpis } from "@/types/kpi";
import type { TodaySummary } from "@/types/today";

// Hàm gọi /api/stats (T-026a). Component dùng hook trong src/hooks/useMarketStats.ts.

function query({ weeks, role }: MarketFilters): URLSearchParams {
  const params = new URLSearchParams({ weeks: String(weeks) });
  if (role) params.set("role", role);
  return params;
}

export function fetchSkills(filters: MarketFilters, signal?: AbortSignal): Promise<SkillsStats> {
  return apiRequest<SkillsStats>(`/api/stats/skills?${query(filters)}`, { signal });
}

export function fetchSkillTrend(
  filters: MarketFilters,
  skills: string[],
  signal?: AbortSignal,
): Promise<SkillTrend> {
  const params = query(filters);
  // Backend nhận `skills` lặp lại (?skills=a&skills=b), không phải chuỗi phẩy.
  for (const skill of skills) params.append("skills", skill);
  return apiRequest<SkillTrend>(`/api/stats/skills/trend?${params}`, { signal });
}

export function fetchCategory(
  kind: "work-mode" | "company-type",
  filters: MarketFilters,
  signal?: AbortSignal,
): Promise<CategoryStats> {
  return apiRequest<CategoryStats>(`/api/stats/${kind}?${query(filters)}`, { signal });
}

export function fetchSalary(skill: string, signal?: AbortSignal): Promise<SalaryStats> {
  const params = new URLSearchParams();
  if (skill) params.set("skill", skill);
  return apiRequest<SalaryStats>(`/api/stats/salary?${params}`, { signal });
}

export function fetchMyMarketRate(level: string, signal?: AbortSignal): Promise<MyMarketRate> {
  const params = new URLSearchParams({ level });
  return apiRequest<MyMarketRate>(`/api/stats/my-market-rate?${params}`, { signal });
}

export function fetchToday(signal?: AbortSignal): Promise<TodaySummary> {
  return apiRequest<TodaySummary>("/api/stats/today", { signal });
}

export function fetchKpis(weeks: number, signal?: AbortSignal): Promise<Kpis> {
  const params = new URLSearchParams({ weeks: String(weeks) });
  return apiRequest<Kpis>(`/api/stats/kpi?${params}`, { signal });
}

export function fetchLearnNext(filters: MarketFilters, signal?: AbortSignal): Promise<LearnNext> {
  return apiRequest<LearnNext>(`/api/stats/learn-next?${query(filters)}`, { signal });
}
