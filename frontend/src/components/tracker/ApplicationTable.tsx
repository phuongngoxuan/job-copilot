import { Link } from "react-router-dom";

import { ScoreBadge } from "@/components/inbox/ScoreBadge";
import { NextStep } from "@/components/tracker/NextStep";
import { StatusAge } from "@/components/tracker/StatusAge";
import { StatusSelect } from "@/components/tracker/StatusSelect";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { fullDate, sortForTable } from "@/lib/tracker";
import { cn } from "@/lib/utils";
import type { Application, ApplicationStatus } from "@/types/application";

interface ApplicationTableProps {
  applications: Application[];
  onMove: (id: number, status: ApplicationStatus) => void;
}

// Cùng mật độ với bảng Inbox (row 44px, px-2) cho hai bảng trông như một sản phẩm.
const CELL = "px-2 py-1.5 first:pl-3 last:pr-3";

const titleOf = (app: Application) => app.job.title ?? "Chưa rõ vị trí";
const companyOf = (app: Application) => app.job.company ?? "Chưa rõ công ty";

function JobLink({ app }: { app: Application }) {
  return (
    <Link
      to={`/jobs/${app.job_id}`}
      className="block truncate font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {titleOf(app)}
    </Link>
  );
}

/**
 * Dạng bảng của Tracker (T-025b): xem nhiều đơn cùng lúc, đổi trạng thái bằng ô chọn.
 * < 768px là danh sách thẻ (ui-spec 3: "bảng → danh sách thẻ") — bảng 6 cột không đọc nổi ở 375px.
 */
export function ApplicationTable({ applications, onMove }: ApplicationTableProps) {
  const rows = sortForTable(applications);
  return (
    <>
      <div className="hidden rounded-lg border border-border bg-card md:block">
        <Table aria-label="Danh sách đơn ứng tuyển">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className={cn(CELL, "w-16")}>Điểm</TableHead>
              <TableHead className={CELL}>Vị trí</TableHead>
              <TableHead className={cn(CELL, "w-44")}>Trạng thái</TableHead>
              <TableHead className={CELL}>Ở trạng thái</TableHead>
              <TableHead className={CELL}>Bước tiếp theo</TableHead>
              <TableHead className={cn(CELL, "hidden lg:table-cell")}>Ngày apply</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((app) => (
              <TableRow key={app.id} className="h-11">
                <TableCell className={CELL}>
                  <ScoreBadge score={app.job.final_score} />
                </TableCell>
                <TableCell className={cn(CELL, "max-w-72")}>
                  <JobLink app={app} />
                  <div className="truncate text-xs leading-tight text-muted-foreground">
                    {companyOf(app)}
                  </div>
                </TableCell>
                <TableCell className={CELL}>
                  <StatusSelect app={app} title={titleOf(app)} onMove={onMove} />
                </TableCell>
                <TableCell className={CELL}>
                  <StatusAge app={app} />
                </TableCell>
                <TableCell className={cn(CELL, "max-w-64")}>
                  {app.next_step ? (
                    <NextStep app={app} />
                  ) : (
                    <span className="text-xs text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell
                  className={cn(
                    CELL,
                    "hidden whitespace-nowrap text-xs text-muted-foreground tabular-nums lg:table-cell",
                  )}
                >
                  {app.applied_at ? fullDate(app.applied_at) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <ul aria-label="Danh sách đơn ứng tuyển" className="flex flex-col gap-2 md:hidden">
        {rows.map((app) => (
          <li
            key={app.id}
            aria-label={`${titleOf(app)} – ${companyOf(app)}`}
            className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3"
          >
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1 text-sm">
                <JobLink app={app} />
                <p className="truncate text-xs text-muted-foreground">{companyOf(app)}</p>
              </div>
              <ScoreBadge score={app.job.final_score} />
            </div>
            <StatusAge app={app} />
            <NextStep app={app} />
            <StatusSelect app={app} title={titleOf(app)} onMove={onMove} />
          </li>
        ))}
      </ul>
    </>
  );
}
