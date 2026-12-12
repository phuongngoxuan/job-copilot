import type { JobSummary } from "@/types/job";

// Nhãn tiếng Việt cho giá trị enum của backend (app/ai/schemas.py). Giá trị lạ → hiện nguyên văn.

export const LEVEL_LABELS: Record<string, string> = {
  intern: "Intern",
  fresher: "Fresher",
  junior: "Junior",
  middle: "Middle",
  senior: "Senior",
  lead: "Lead",
};

export const WORK_MODE_LABELS: Record<string, string> = {
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
};

export const SOURCE_LABELS: Record<string, string> = {
  manual: "Dán text",
  url: "URL",
  email: "Email",
};

/** JD chưa trích xuất xong (pending/failed) chưa có tiêu đề — nói rõ lý do thay vì để trống. */
export function jobTitle(job: JobSummary): string {
  if (job.title) return job.title;
  if (job.ingest_status === "failed") return "Phân tích lỗi — chưa có tiêu đề";
  if (job.ingest_status === "pending") return "Đang phân tích…";
  return "Không rõ vị trí";
}

export function labelOf(map: Record<string, string>, value: string | null): string {
  if (!value || value === "unknown") return "—";
  return map[value] ?? value;
}
