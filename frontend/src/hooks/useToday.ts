import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

import { fetchJobs } from "@/api/jobs";
import { fetchToday } from "@/api/stats";
import { JOBS_KEY, useSetJobStatus } from "@/hooks/useJobs";
import type { JobStatus } from "@/types/job";

export const TOP_JOBS = 5;
// Dưới ["stats"]: lưu hồ sơ làm cũ mọi thống kê (useSaveProfile) thì thẻ KPI cũng tải lại.
const TODAY_KEY = ["stats", "today"] as const;

export function useTodaySummary() {
  return useQuery({
    queryKey: TODAY_KEY,
    queryFn: ({ signal }) => fetchToday(signal),
  });
}

/**
 * "Nên xem hôm nay": 5 JD chưa xử lý điểm cao nhất. Backend xếp điểm null cuối rồi tới id giảm
 * dần, nên khi chưa JD nào có điểm (chưa có T-022) danh sách tự thành "mới nhất trước".
 */
export function useTopJobs() {
  const query = new URLSearchParams({
    status: "new",
    sort: "-final_score",
    page: "1",
    page_size: String(TOP_JOBS),
  });
  return useQuery({
    // Dưới JOBS_KEY: Lưu/Bỏ qua ở đây hay ở Inbox đều invalidate JOBS_KEY → JD vừa xử lý rời danh sách.
    queryKey: [...JOBS_KEY, "today-top"],
    queryFn: ({ signal }) => fetchJobs(query, signal),
  });
}

/** Lưu/Bỏ qua từ trang Hôm nay: như Inbox, thêm tải lại thẻ "rất hợp" (đếm JD chưa xử lý). */
export function useTodayTriage() {
  const client = useQueryClient();
  // mutate ổn định giữa các lần render (TanStack Query), object kết quả thì không.
  const { mutate, isPending, variables } = useSetJobStatus();
  const triage = useCallback(
    (id: number, status: JobStatus) =>
      mutate(
        { ids: [id], status },
        { onSettled: () => void client.invalidateQueries({ queryKey: TODAY_KEY }) },
      ),
    [client, mutate],
  );
  return { triage, pendingId: isPending ? (variables?.ids[0] ?? null) : null };
}
