import { formatSalary, formatSalaryShort } from "@/lib/format";
import type { JobSummary } from "@/types/job";

// JD chưa trích xuất xong thì "không có số" KHÔNG có nghĩa là "Thoả thuận" → hiện "—".
// `short`: bản cho bảng — ngoại tệ chỉ hiện "~48 tr" kèm mã tiền nhỏ; nguyên văn ở panel.
export function JobSalary({ job, short = false }: { job: JobSummary; short?: boolean }) {
  if (job.ingest_status !== "done") return <span className="text-muted-foreground">—</span>;
  const { salary_min: min, salary_max: max, salary_raw: raw, salary_currency: currency } = job;
  if (!short) return <>{formatSalary(min, max, raw, currency)}</>;
  const text = formatSalaryShort(min, max, raw, currency);
  const converted = text.startsWith("~") && currency;
  return (
    <span title={formatSalary(min, max, raw, currency)}>
      {text}
      {converted ? <span className="ml-1 text-xs text-muted-foreground">{currency}</span> : null}
    </span>
  );
}
