import { apiRequest } from "@/api/http";
import type { Application, ApplicationStatus } from "@/types/application";

// Hàm gọi /api/applications (T-024). Component dùng hook trong src/hooks/useApplications.ts.

export function fetchApplications(signal?: AbortSignal): Promise<Application[]> {
  return apiRequest<Application[]>("/api/applications", { signal });
}

/** PATCH chỉ gửi `status`: backend ghi đúng 1 event và chỉ đổi field được gửi. */
export function patchApplicationStatus(
  id: number,
  status: ApplicationStatus,
): Promise<Application> {
  return apiRequest<Application>(`/api/applications/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ status }),
  });
}
