import { Menu, Plus, Search } from "lucide-react";
import { useLocation } from "react-router-dom";
import { toast } from "sonner";

import { NAV_ITEMS } from "@/components/layout/navItems";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ThemeToggle";

interface TopbarProps {
  onOpenMobileNav: () => void;
  onAddJob: () => void;
}

function pageTitleFor(pathname: string): string {
  const match = NAV_ITEMS.find((item) =>
    item.to === "/" ? pathname === "/" : pathname.startsWith(item.to),
  );
  return match?.label ?? "Job Copilot";
}

// ui-spec mục 3: topbar 56px — tiêu đề trang, tìm kiếm ⌘K, "+ Thêm JD",
// nút theme, trạng thái chi phí AI hôm nay.
export function Topbar({ onOpenMobileNav, onAddJob }: TopbarProps) {
  const location = useLocation();

  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b border-border px-4 md:px-6">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label="Mở menu điều hướng"
        onClick={onOpenMobileNav}
      >
        <Menu className="h-4 w-4" />
      </Button>

      <h1 className="text-base font-semibold text-foreground">
        {pageTitleFor(location.pathname)}
      </h1>

      <button
        type="button"
        className="ml-2 hidden items-center gap-2 rounded-md border border-input bg-background px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted sm:flex"
        onClick={() => toast.info("Command palette sẽ có ở bản sau")}
      >
        <Search className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Tìm kiếm</span>
        <kbd className="ml-4 rounded border border-border px-1 font-mono text-xs">
          ⌘K
        </kbd>
      </button>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden font-mono text-xs text-muted-foreground lg:inline">
          Chi phí AI hôm nay: $0.00
        </span>
        <Button
          size="sm"
          aria-label="Thêm JD"
          aria-keyshortcuts="N"
          title="Thêm JD (N)"
          onClick={onAddJob}
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">Thêm JD</span>
        </Button>
        <ThemeToggle />
      </div>
    </header>
  );
}
