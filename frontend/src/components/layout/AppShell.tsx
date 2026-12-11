import { useCallback, useState } from "react";
import { Outlet } from "react-router-dom";

import { AddJobDialog } from "@/components/add-job/AddJobDialog";
import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarDrawer } from "@/components/layout/SidebarDrawer";
import { Topbar } from "@/components/layout/Topbar";
import { useAddJobShortcut } from "@/hooks/useAddJobShortcut";
import type { ShellContext } from "@/hooks/useShell";

const COLLAPSE_STORAGE_KEY = "job-copilot-sidebar-collapsed";
// ui-spec mục 3: 768–1023 sidebar thu gọn mặc định; >=1024 đầy đủ.
const DEFAULT_COLLAPSE_BREAKPOINT = 1024;

function getInitialCollapsed(): boolean {
  try {
    const stored = window.localStorage.getItem(COLLAPSE_STORAGE_KEY);
    if (stored !== null) {
      return stored === "true";
    }
  } catch {
    // Bỏ qua lỗi đọc localStorage, dùng suy luận theo kích thước màn hình.
  }
  return window.innerWidth < DEFAULT_COLLAPSE_BREAKPOINT;
}

export function AppShell() {
  const [collapsed, setCollapsed] = useState(getInitialCollapsed);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Dialog Thêm JD sống ở shell (không ở từng trang) vì mở được từ mọi nơi: topbar, phím N,
  // empty state Inbox — và request chạy nền vẫn hoàn tất khi người dùng chuyển trang.
  const [addJobOpen, setAddJobOpen] = useState(false);
  const openAddJob = useCallback(() => setAddJobOpen(true), []);
  useAddJobShortcut(openAddJob);

  // Chỉ lưu khi người dùng tự bấm thu gọn/mở rộng: lưu ngay lúc mount sẽ ghi đè
  // mặc định theo kích thước màn hình (< 1024px thu gọn) ở các lần mở sau.
  const toggleCollapsed = () => {
    const next = !collapsed;
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
    } catch {
      // Không lưu được thì vẫn hoạt động, chỉ mất trạng thái sau khi reload.
    }
    setCollapsed(next);
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <Sidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <SidebarDrawer open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} onAddJob={openAddJob} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet context={{ openAddJob } satisfies ShellContext} />
        </main>
      </div>
      <AddJobDialog open={addJobOpen} onOpenChange={setAddJobOpen} />
    </div>
  );
}
