import { apiRequest } from "@/api/http";
import type {
  JobCreateInput,
  JobDetail,
  JobIngestResult,
  JobPage,
  JobStatus,
  JobSummary,
} from "@/types/job";

// Hàm gọi /api/jobs (T-013). Component không gọi trực tiếp — dùng hook trong src/hooks/useJobs.ts.

export function fetchJobs(query: URLSearchParams, signal?: AbortSignal): Promise<JobPage> {
  return apiRequest<JobPage>(`/api/jobs?${query.toString()}`, { signal });
}

export function fetchJob(id: number, signal?: AbortSignal): Promise<JobDetail> {
  return apiRequest<JobDetail>(`/api/jobs/${id}`, { signal });
}

/** 201 = đã phân tích; 202 = đã lưu nhưng AI lỗi; 409/413/422 ném ApiError. */
export function createJob(input: JobCreateInput): Promise<JobIngestResult> {
  return apiRequest<JobIngestResult>("/api/jobs", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function patchJobStatus(id: number, status: JobStatus): Promise<JobSummary> {
  return apiRequest<JobSummary>(`/api/jobs/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function reanalyzeJob(id: number): Promise<JobIngestResult> {
  return apiRequest(`/api/jobs/${id}/reanalyze`, { method: "POST" });
}
