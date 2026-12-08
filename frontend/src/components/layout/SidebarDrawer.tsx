import { SidebarNav } from "@/components/layout/SidebarNav";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";

interface SidebarDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

// ui-spec mục 3: "< 768 sidebar thành drawer" — dùng Sheet của shadcn/ui.
export function SidebarDrawer({ open, onOpenChange }: SidebarDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="left" aria-describedby={undefined}>
        <div className="flex h-14 items-center border-b border-border px-4">
          <SheetTitle>Job Copilot</SheetTitle>
        </div>
        <div className="py-3">
          <SidebarNav collapsed={false} onNavigate={() => onOpenChange(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}
