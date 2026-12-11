import { apiRequest } from "@/api/http";
import type { Application, ApplicationStatus, Funnel } from "@/types/application";

// Hàm gọi /api/applications (T-024). Component dùng hook trong src/hooks/useApplications.ts.

export function fetchApplications(signal?: AbortSignal): Promise<Application[]> {
  return apiRequest<Application[]>("/api/applications", { signal });
}

export function fetchFunnel(signal?: AbortSignal): Promise<Funnel> {
  return apiRequest<Funnel>("/api/applications/funnel", { signal });
}

export interface StatusPatch {
  status: ApplicationStatus;
  /**
   * Chỉ gửi khi hoàn tác: backend tự điền applied_at = hôm nay khi thẻ vào applied+, và
   * applied_at gửi kèm (kể cả null) thắng giá trị tự điền đó → hoàn tác trả lại đúng giá trị cũ.
   */
  applied_at?: string | null;
}

/** PATCH chỉ gửi field có trong `patch`: backend ghi đúng 1 event và để nguyên field khác. */
export function patchApplicationStatus(id: number, patch: StatusPatch): Promise<Application> {
  return apiRequest<Application>(`/api/applications/${id}`, {
    method: "PATCH",
    body: JSON.stringify(patch),
  });
}
