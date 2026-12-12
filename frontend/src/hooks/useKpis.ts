import { useQuery } from "@tanstack/react-query";

import { fetchKpis } from "@/api/stats";
import { DEFAULT_WEEKS } from "@/lib/market";

/** ui-spec 4.11: sparkline 8 tuần — cùng khoảng mặc định với trang Thị trường. */
export const KPI_WEEKS = DEFAULT_WEEKS;

export function useKpis() {
  return useQuery({
    // Dưới ["stats"]: lưu hồ sơ làm cũ mọi thống kê (useSaveProfile), U8 phụ thuộc kỹ năng hồ sơ.
    queryKey: ["stats", "kpi", KPI_WEEKS],
    queryFn: ({ signal }) => fetchKpis(KPI_WEEKS, signal),
  });
}
