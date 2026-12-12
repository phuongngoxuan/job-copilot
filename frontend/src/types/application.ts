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
