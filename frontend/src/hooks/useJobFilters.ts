import { useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import type { JobFilters, JobSort } from "@/types/job";

// Bộ lọc Inbox sống trong URL query, không trong state: reload, back/forward và gửi link
// đều giữ nguyên bộ lọc (acceptance T-015), và chỉ có MỘT nguồn sự thật.

export const PAGE_SIZE = 20;

export const DEFAULT_FILTERS: JobFilters = {
  q: "",
  minScore: 0,
  level: "",
  workMode: "",
  skill: "",
  source: "",
  onlyNew: false,
  sort: "-created_at",
  page: 1,
};

const SORTS: readonly JobSort[] = [
  "created_at",
  "-created_at",
  "final_score",
  "-final_score",
  "salary_max",
  "-salary_max",
];

// Tên trong URL = tên query của /api/jobs, để link dễ đọc và khớp backend.
const TEXT_KEYS = [
  ["q", "q"],
  ["level", "level"],
  ["workMode", "work_mode"],
  ["skill", "skill"],
  ["source", "source"],
] as const;

function toInt(value: string | null, fallback: number): number {
  const n = Number(value);
  return value !== null && Number.isInteger(n) ? n : fallback;
}

export function parseFilters(params: URLSearchParams): JobFilters {
  const filters: JobFilters = { ...DEFAULT_FILTERS };
  for (const [field, key] of TEXT_KEYS) {
    filters[field] = params.get(key)?.trim() ?? "";
  }
  // URL có thể bị sửa tay: giá trị sai thì về mặc định thay vì gửi lên API để nhận 422.
  filters.minScore = Math.min(100, Math.max(0, toInt(params.get("min_score"), 0)));
  filters.onlyNew = params.get("new") === "1";
  const sort = params.get("sort");
  filters.sort = SORTS.find((s) => s === sort) ?? DEFAULT_FILTERS.sort;
  filters.page = Math.max(1, toInt(params.get("page"), 1));
  return filters;
}

export function filtersToSearchParams(filters: JobFilters): URLSearchParams {
  const params = new URLSearchParams();
  for (const [field, key] of TEXT_KEYS) {
    if (filters[field]) params.set(key, filters[field]);
  }
  if (filters.minScore > 0) params.set("min_score", String(filters.minScore));
  if (filters.onlyNew) params.set("new", "1");
  if (filters.sort !== DEFAULT_FILTERS.sort) params.set("sort", filters.sort);
  if (filters.page > 1) params.set("page", String(filters.page));
  return params;
}

/** Query gửi lên GET /api/jobs. "Chỉ chưa xử lý" = status `new`. */
export function filtersToApiQuery(filters: JobFilters): URLSearchParams {
  const query = filtersToSearchParams(filters);
  query.delete("new");
  if (filters.onlyNew) query.set("status", "new");
  query.set("sort", filters.sort);
  query.set("page", String(filters.page));
  query.set("page_size", String(PAGE_SIZE));
  return query;
}

export function useJobFilters() {
  const [params, setParams] = useSearchParams();
  const filters = useMemo(() => parseFilters(params), [params]);

  const setFilters = useCallback(
    (patch: Partial<JobFilters>) => {
      setParams(
        (prev) => {
          const next = { ...parseFilters(prev), ...patch };
          // Đổi bộ lọc mà giữ trang 5 thì dễ ra trang rỗng → về trang 1, trừ khi chính là đổi trang.
          if (!("page" in patch)) next.page = 1;
          return filtersToSearchParams(next);
        },
        // Gõ tìm kiếm không nên tạo một mục history cho mỗi ký tự.
        { replace: true },
      );
    },
    [setParams],
  );

  const reset = useCallback(() => setParams(new URLSearchParams(), { replace: true }), [
    setParams,
  ]);

  return { filters, setFilters, reset };
}
