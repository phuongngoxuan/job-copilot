import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { fetchMyMarketRate, fetchSalary } from "@/api/stats";
import { DEFAULT_RATE_LEVEL, parseRateLevel, type RateLevel } from "@/lib/salary";

export interface SalaryFilters {
  skill: string;
  level: RateLevel;
}

/** Bộ lọc trong URL như trang Thị trường: reload và gửi link đều giữ nguyên. */
export function useSalaryFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo<SalaryFilters>(
    () => ({
      skill: params.get("skill")?.trim() ?? "",
      level: parseRateLevel(params.get("level")),
    }),
    [params],
  );
  const setFilters = useCallback(
    (patch: Partial<SalaryFilters>) =>
      setParams(
        (prev) => {
          const next = {
            skill: prev.get("skill") ?? "",
            level: parseRateLevel(prev.get("level")),
            ...patch,
          };
          const out = new URLSearchParams();
          if (next.skill.trim()) out.set("skill", next.skill.trim());
          if (next.level !== DEFAULT_RATE_LEVEL) out.set("level", next.level);
          return out;
        },
        { replace: true },
      ),
    [setParams],
  );
  return { filters, setFilters };
}

export function useSalaryStats(skill: string) {
  return useQuery({
    queryKey: ["stats", "salary", skill],
    queryFn: ({ signal }) => fetchSalary(skill, signal),
    // Giữ biểu đồ cũ trong lúc tải bộ lọc mới, không nháy về skeleton mỗi lần gõ.
    placeholderData: keepPreviousData,
  });
}

export function useMyMarketRate(level: RateLevel) {
  return useQuery({
    queryKey: ["stats", "my-market-rate", level],
    // Luôn gửi level: profile chưa có level, bỏ trống thì backend gộp mọi level → giá vô nghĩa.
    queryFn: ({ signal }) => fetchMyMarketRate(level, signal),
    placeholderData: keepPreviousData,
  });
}
