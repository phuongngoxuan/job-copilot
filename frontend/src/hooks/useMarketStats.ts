import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { fetchCategory, fetchLearnNext, fetchSkills, fetchSkillTrend } from "@/api/stats";
import { DEFAULT_WEEKS, parseWeeks } from "@/lib/market";
import type { MarketFilters } from "@/types/stats";

const STATS_KEY = ["stats"] as const;
// Giữ số cũ trong lúc tải bộ lọc mới: biểu đồ không nháy về skeleton mỗi lần gõ vai trò.
const common = { placeholderData: keepPreviousData };

/** Bộ lọc nằm trong URL như Inbox: reload và gửi link đều giữ nguyên. */
export function useMarketFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo<MarketFilters>(
    () => ({ weeks: parseWeeks(params.get("weeks")), role: params.get("role")?.trim() ?? "" }),
    [params],
  );
  const setFilters = useCallback(
    (patch: Partial<MarketFilters>) =>
      setParams(
        (prev) => {
          const next = { weeks: parseWeeks(prev.get("weeks")), role: prev.get("role") ?? "", ...patch };
          const out = new URLSearchParams();
          if (next.weeks !== DEFAULT_WEEKS) out.set("weeks", String(next.weeks));
          if (next.role.trim()) out.set("role", next.role.trim());
          return out;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { filters, setFilters };
}

export function useSkillStats(filters: MarketFilters) {
  return useQuery({
    ...common,
    queryKey: [...STATS_KEY, "skills", filters],
    queryFn: ({ signal }) => fetchSkills(filters, signal),
  });
}

export function useSkillTrend(filters: MarketFilters, skills: string[]) {
  return useQuery({
    ...common,
    queryKey: [...STATS_KEY, "trend", filters, skills],
    queryFn: ({ signal }) => fetchSkillTrend(filters, skills, signal),
    // Backend trả 422 khi không có kỹ năng nào → không gọi.
    enabled: skills.length > 0,
  });
}

export function useCategoryStats(kind: "work-mode" | "company-type", filters: MarketFilters) {
  return useQuery({
    ...common,
    queryKey: [...STATS_KEY, kind, filters],
    queryFn: ({ signal }) => fetchCategory(kind, filters, signal),
  });
}

export function useLearnNext(filters: MarketFilters) {
  return useQuery({
    ...common,
    queryKey: [...STATS_KEY, "learn-next", filters],
    queryFn: ({ signal }) => fetchLearnNext(filters, signal),
  });
}
