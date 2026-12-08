import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";

import { Sidebar } from "@/components/layout/Sidebar";
import { SidebarDrawer } from "@/components/layout/SidebarDrawer";
import { Topbar } from "@/components/layout/Topbar";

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

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSE_STORAGE_KEY, String(collapsed));
    } catch {
      // Không lưu được thì vẫn hoạt động, chỉ mất trạng thái sau khi reload.
    }
  }, [collapsed]);

  return (
    <div className="flex h-screen w-full overflow-hidden bg-background text-foreground">
      <Sidebar collapsed={collapsed} onToggleCollapsed={() => setCollapsed((c) => !c)} />
      <SidebarDrawer open={mobileNavOpen} onOpenChange={setMobileNavOpen} />
      <div className="flex flex-1 flex-col overflow-hidden">
        <Topbar onOpenMobileNav={() => setMobileNavOpen(true)} />
        <main className="flex-1 overflow-y-auto p-4 md:p-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
