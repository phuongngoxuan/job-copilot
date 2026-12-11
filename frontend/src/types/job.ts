// Khớp với backend/app/schemas/job.py (T-013). Đổi schema backend thì phải đổi file này.

export type JobStatus = "new" | "saved" | "ignored";
export type IngestStatus = "pending" | "done" | "failed";
export type JobSort =
  | "created_at"
  | "-created_at"
  | "final_score"
  | "-final_score"
  | "salary_max"
  | "-salary_max";

export interface JobSummary {
  id: number;
  source: string;
  source_url: string | null;
  title: string | null;
  company: string | null;
  location: string | null;
  work_mode: string | null;
  level: string | null;
  // Triệu VND (CLAUDE.md: lương lưu bằng triệu VND, quy đổi bằng code ở backend).
  salary_min: number | null;
  salary_max: number | null;
  salary_currency: string | null;
  salary_raw: string | null;
  years_exp_min: number | null;
  skills_required: string[] | null;
  skills_nice: string[] | null;
  company_type: string | null;
  red_flags: string[] | null;
  green_flags: string[] | null;
  summary_vi: string | null;
  final_score: number | null;
  status: JobStatus;
  ingest_status: IngestStatus;
  extraction_ver: string | null;
  posted_at: string | null;
  created_at: string;
}

export interface JobDetail extends JobSummary {
  raw_text: string;
  rule_score: number | null;
  ai_score: number | null;
}

/** POST /api/jobs và /reanalyze. `message` khác null = đã lưu JD nhưng AI lỗi (HTTP 202). */
export interface JobIngestResult {
  job: JobDetail;
  message: string | null;
}

/** Đúng một trong hai: text dán vào hoặc URL để backend tự tải. */
export type JobCreateInput = { text: string } | { url: string };

/**
 * router state khi điều hướng tới /jobs để mở sẵn panel một JD (từ dialog Thêm JD).
 * `openJob` (nếu có) chỉ để hiện ngay trong lúc Inbox tải bản mới nhất theo id.
 */
export interface InboxLocationState {
  openJobId?: number;
  openJob?: JobSummary;
}

/**
 * router state khi từ Inbox mở trang /jobs/:id: query bộ lọc của Inbox lúc đó, để link
 * "← Inbox" quay về đúng danh sách đã lọc (bộ lọc nằm trong URL, link trơn "/jobs" làm mất nó).
 */
export interface JobDetailLocationState {
  inboxSearch?: string;
}

export interface JobPage {
  items: JobSummary[];
  total: number;
  page: number;
  page_size: number;
}

export interface JobFilters {
  q: string;
  minScore: number;
  level: string;
  workMode: string;
  skill: string;
  source: string;
  onlyNew: boolean;
  sort: JobSort;
  page: number;
}
