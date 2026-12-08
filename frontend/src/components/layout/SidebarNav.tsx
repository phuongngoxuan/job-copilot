import { NavLink, useLocation } from "react-router-dom";

import { NAV_ITEMS } from "@/components/layout/navItems";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

interface SidebarNavProps {
  collapsed: boolean;
  /** Số lượng hiển thị dạng badge, theo đường dẫn (vd. "/jobs" -> số JD mới). */
  badgeCounts?: Partial<Record<string, number>>;
  onNavigate?: () => void;
}

function isNavItemActive(pathname: string, to: string): boolean {
  if (to === "/") {
    return pathname === "/";
  }
  return pathname === to || pathname.startsWith(`${to}/`);
}

// Danh sách điều hướng dùng chung cho sidebar desktop (thu gọn được) và drawer mobile.
//
// Lưu ý: className phải luôn là string (không dùng dạng hàm của NavLink) vì
// khi thu gọn, link này được bọc trong <TooltipTrigger asChild> — Radix Slot
// gộp className bằng cách nối chuỗi, nếu className là hàm nó sẽ bị ép thành
// chuỗi qua Function.prototype.toString() và hỏng giao diện.
export function SidebarNav({ collapsed, badgeCounts, onNavigate }: SidebarNavProps) {
  const { pathname } = useLocation();

  return (
    <nav aria-label="Điều hướng chính" className="flex flex-col gap-1 px-2">
      {NAV_ITEMS.map((item) => {
        const badge = badgeCounts?.[item.to];
        const active = isNavItemActive(pathname, item.to);
        const link = (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            end={item.to === "/"}
            // Khi thu gọn chỉ còn icon (aria-hidden), cần aria-label để trình đọc màn hình có tên link.
            aria-label={collapsed ? item.label : undefined}
            className={cn(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
              collapsed && "justify-center px-2",
              active && "bg-muted text-foreground",
            )}
          >
            <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {!collapsed && badge ? (
              <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-xs font-semibold text-primary-foreground">
                {badge}
              </span>
            ) : null}
          </NavLink>
        );

        if (!collapsed) {
          return link;
        }

        return (
          <Tooltip key={item.to}>
            <TooltipTrigger asChild>{link}</TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
}
