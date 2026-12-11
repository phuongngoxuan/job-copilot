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

/**
 * Dạng bảng của Tracker (T-025b): xem nhiều đơn cùng lúc, đổi trạng thái bằng ô chọn.
 * Màn hẹp ẩn bớt cột và gộp "số ngày" xuống dưới tên công ty thay vì cuộn ngang.
 */
export function ApplicationTable({ applications, onMove }: ApplicationTableProps) {
  return (
    <div className="rounded-lg border border-border bg-card">
      <Table aria-label="Danh sách đơn ứng tuyển">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead className={cn(CELL, "w-16")}>Điểm</TableHead>
            <TableHead className={CELL}>Vị trí</TableHead>
            <TableHead className={cn(CELL, "w-36 sm:w-44")}>Trạng thái</TableHead>
            <TableHead className={cn(CELL, "hidden md:table-cell")}>Ở trạng thái</TableHead>
            <TableHead className={cn(CELL, "hidden md:table-cell")}>Bước tiếp theo</TableHead>
            <TableHead className={cn(CELL, "hidden lg:table-cell")}>Ngày apply</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sortForTable(applications).map((app) => {
            const title = app.job.title ?? "Chưa rõ vị trí";
            return (
              <TableRow key={app.id} className="h-11">
                <TableCell className={CELL}>
                  <ScoreBadge score={app.job.final_score} />
                </TableCell>
                <TableCell className={cn(CELL, "max-w-0 sm:max-w-72")}>
                  <Link
                    to={`/jobs/${app.job_id}`}
                    className="block truncate font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {title}
                  </Link>
                  <div className="truncate text-xs leading-tight text-muted-foreground">
                    {app.job.company ?? "Chưa rõ công ty"}
                  </div>
                  <div className="md:hidden">
                    <StatusAge app={app} />
                  </div>
                </TableCell>
                <TableCell className={CELL}>
                  <StatusSelect app={app} title={title} onMove={onMove} />
                </TableCell>
                <TableCell className={cn(CELL, "hidden md:table-cell")}>
                  <StatusAge app={app} />
                </TableCell>
                <TableCell className={cn(CELL, "hidden max-w-64 md:table-cell")}>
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
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
