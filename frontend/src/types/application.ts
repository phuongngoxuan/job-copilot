// Khớp backend/app/schemas/application.py (T-024).

export const APPLICATION_STATUSES = [
  "saved",
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
  "ghosted",
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Một bước của phễu. Backend trả saved → offer theo thứ tự; rejected/ghosted là lối ra, không phải bước. */
export interface FunnelStage {
  status: ApplicationStatus;
  /** Số đơn từng tới bước này (kể cả đơn đã đi tiếp hoặc bị từ chối sau đó). */
  reached: number;
  /** reached / reached của bước trước; null ở bước đầu hoặc khi bước trước = 0. */
  conversion_rate: number | null;
}

export interface Funnel {
  stages: FunnelStage[];
  /** Số đơn đang ở từng trạng thái (backend luôn trả đủ 7 key). */
  current: Record<ApplicationStatus, number>;
  total: number;
}

export interface ApplicationJob {
  id: number;
  title: string | null;
  company: string | null;
  final_score: number | null;
}

export interface Application {
  id: number;
  job_id: number;
  job: ApplicationJob;
  status: ApplicationStatus;
  applied_at: string | null;
  next_step: string | null;
  next_date: string | null;
  notes: string | null;
  /** Lần đổi trạng thái gần nhất — gốc của "số ngày ở cột này". */
  status_changed_at: string;
  created_at: string;
  updated_at: string;
}
