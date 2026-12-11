import { apiRequest } from "@/api/http";
import type { JobPage, JobStatus, JobSummary } from "@/types/job";

// Hàm gọi /api/jobs (T-013). Component không gọi trực tiếp — dùng hook trong src/hooks/useJobs.ts.

export function fetchJobs(query: URLSearchParams, signal?: AbortSignal): Promise<JobPage> {
  return apiRequest<JobPage>(`/api/jobs?${query.toString()}`, { signal });
}

export function patchJobStatus(id: number, status: JobStatus): Promise<JobSummary> {
  return apiRequest<JobSummary>(`/api/jobs/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}

export function reanalyzeJob(id: number): Promise<{ job: JobSummary; message: string | null }> {
  return apiRequest(`/api/jobs/${id}/reanalyze`, { method: "POST" });
}
