import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { ApiError } from "@/api/http";
import { createJob, fetchJob, fetchJobs, patchJobStatus, reanalyzeJob } from "@/api/jobs";
import { filtersToApiQuery } from "@/hooks/useJobFilters";
import type { JobFilters, JobStatus } from "@/types/job";

export const JOBS_KEY = ["jobs"] as const;

/** Một JD theo id; `null` = chưa cần (vd. chỉ tải khi gặp 409 trùng để biết ngày thêm). */
export function useJob(id: number | null) {
  return useQuery({
    queryKey: [...JOBS_KEY, "detail", id],
    queryFn: ({ signal }) =>
      id === null ? Promise.reject(new Error("no job id")) : fetchJob(id, signal),
    enabled: id !== null,
    // 404 (JD đã xoá / link sai) thử lại cũng vô ích, chỉ làm trang "Không tìm thấy" hiện chậm.
    retry: (failureCount, error) =>
      !(error instanceof ApiError && error.status < 500) && failureCount < 1,
  });
}

/** Thêm JD (text/URL). Toast + điều hướng do dialog quyết định vì tuỳ việc dialog còn mở hay không. */
export function useCreateJob() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: createJob,
    // 201 và 202 đều đã có dòng mới trong DB → Inbox phải tải lại để JD mới hiện ở đầu.
    onSuccess: () => client.invalidateQueries({ queryKey: JOBS_KEY }),
  });
}

export function useJobs(filters: JobFilters) {
  const query = filtersToApiQuery(filters);
  return useQuery({
    // Key là chuỗi query đã chuẩn hoá: hai bộ lọc giống nhau dùng chung cache.
    queryKey: [...JOBS_KEY, query.toString()],
    queryFn: ({ signal }) => fetchJobs(query, signal),
    // Đổi trang/bộ lọc vẫn giữ bảng cũ trong lúc tải, tránh nháy về skeleton.
    placeholderData: keepPreviousData,
  });
}

const STATUS_DONE: Record<JobStatus, string> = {
  new: "Đã chuyển về Mới",
  saved: "Đã lưu",
  ignored: "Đã bỏ qua",
};

/** Đổi trạng thái 1 hoặc nhiều JD. Backend chưa có endpoint hàng loạt nên gửi từng PATCH. */
export function useSetJobStatus() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: number[]; status: JobStatus }) => {
      await Promise.all(ids.map((id) => patchJobStatus(id, status)));
      return { count: ids.length, status };
    },
    onSuccess: ({ count, status }) => {
      toast.success(count > 1 ? `${STATUS_DONE[status]} ${count} JD` : STATUS_DONE[status]);
    },
    onError: (error) => toast.error(`Không đổi được trạng thái: ${error.message}`),
    // Kể cả khi lỗi một phần: vài PATCH có thể đã thành công, nên luôn tải lại danh sách.
    onSettled: () => client.invalidateQueries({ queryKey: JOBS_KEY }),
  });
}

export function useReanalyzeJobs() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (ids: number[]) => {
      // Tuần tự, không song song: mỗi lần là một lời gọi Claude — tránh dồn rate limit/chi phí.
      let failed = 0;
      for (const id of ids) {
        try {
          const result = await reanalyzeJob(id);
          if (result.message !== null) failed += 1;
        } catch (error) {
          // Một JD lỗi (404/500) không được chặn các JD còn lại; tổng kết ở toast.
          console.warn(`reanalyze job ${id} failed`, error);
          failed += 1;
        }
      }
      return { total: ids.length, failed };
    },
    onSuccess: ({ total, failed }) => {
      if (failed === 0) toast.success(`Đã phân tích lại ${total} JD`);
      else toast.error(`${failed}/${total} JD phân tích lại thất bại`);
    },
    onError: (error) => toast.error(`Phân tích lại lỗi: ${error.message}`),
    onSettled: () => client.invalidateQueries({ queryKey: JOBS_KEY }),
  });
}
