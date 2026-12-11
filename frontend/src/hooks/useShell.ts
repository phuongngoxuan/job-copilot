import { useOutletContext } from "react-router-dom";

/** Những gì trang con (qua <Outlet> của AppShell) dùng từ shell, vd. empty state Inbox mở Thêm JD. */
export interface ShellContext {
  openAddJob: () => void;
}

/** undefined khi trang được render ngoài AppShell (vd. unit test) — trang tự xử lý trường hợp đó. */
export function useShell(): ShellContext | undefined {
  return useOutletContext<ShellContext | undefined>();
}
