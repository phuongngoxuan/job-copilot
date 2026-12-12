import { apiRequest } from "@/api/http";
import type {
  CategoryStats,
  LearnNext,
  MarketFilters,
  SkillsStats,
  SkillTrend,
} from "@/types/stats";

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

export function fetchLearnNext(filters: MarketFilters, signal?: AbortSignal): Promise<LearnNext> {
  return apiRequest<LearnNext>(`/api/stats/learn-next?${query(filters)}`, { signal });
}
