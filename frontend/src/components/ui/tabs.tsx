import * as React from "react";

import { cn } from "@/lib/utils";

// Tabs theo đúng API của shadcn/ui (Tabs, TabsList, TabsTrigger, TabsContent) và mẫu ARIA
// "Tabs with automatic activation". Vì sao tự viết: shadcn Tabs cần @radix-ui/react-tabs,
// gói này chưa có trong lockfile và lượt tự động không được phép `npm install`.
// Khi có người cài được: `npx shadcn@latest add tabs` ghi đè file này, code gọi không phải sửa.

interface TabsContextValue {
  baseId: string;
  value: string;
  setValue: (value: string) => void;
}

const TabsContext = React.createContext<TabsContextValue | null>(null);

function useTabs(): TabsContextValue {
  const context = React.useContext(TabsContext);
  if (!context) throw new Error("TabsTrigger/TabsContent phải nằm trong <Tabs>");
  return context;
}

// id phải hợp lệ trong CSS selector/aria: value như "url" ok, nhưng useId sinh ":r1:".
const idOf = (baseId: string, kind: "tab" | "panel", value: string) =>
  `${baseId}-${kind}-${value}`.replace(/:/g, "");

interface TabsProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
  onValueChange: (value: string) => void;
}

function Tabs({ value, onValueChange, className, ...props }: TabsProps) {
  const baseId = React.useId();
  const context = React.useMemo(
    () => ({ baseId, value, setValue: onValueChange }),
    [baseId, value, onValueChange],
  );
  return (
    <TabsContext.Provider value={context}>
      <div className={cn("flex flex-col gap-4", className)} {...props} />
    </TabsContext.Provider>
  );
}

function TabsList({ className, onKeyDown, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event);
    const keys = ["ArrowLeft", "ArrowRight", "Home", "End"];
    if (event.defaultPrevented || !keys.includes(event.key)) return;
    const tabs = Array.from(
      event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=tab]:not(:disabled)"),
    );
    const current = tabs.findIndex((tab) => tab === document.activeElement);
    if (tabs.length === 0 || current === -1) return;
    event.preventDefault();
    let next = current;
    if (event.key === "ArrowRight") next = (current + 1) % tabs.length;
    if (event.key === "ArrowLeft") next = (current - 1 + tabs.length) % tabs.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = tabs.length - 1;
    tabs[next]?.focus();
    tabs[next]?.click();
  };

  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex h-10 items-center justify-center rounded-md bg-muted p-1 text-muted-foreground",
        className,
      )}
      onKeyDown={handleKeyDown}
      {...props}
    />
  );
}

interface TabsTriggerProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  value: string;
}

function TabsTrigger({ value, className, onClick, ...props }: TabsTriggerProps) {
  const tabs = useTabs();
  const selected = tabs.value === value;
  return (
    <button
      type="button"
      role="tab"
      id={idOf(tabs.baseId, "tab", value)}
      aria-selected={selected}
      // Panel của tab chưa chọn không được render → chỉ trỏ aria-controls khi panel tồn tại.
      aria-controls={selected ? idOf(tabs.baseId, "panel", value) : undefined}
      data-state={selected ? "active" : "inactive"}
      // Roving tabindex: Tab chỉ dừng ở tab đang chọn, mũi tên di chuyển giữa các tab.
      tabIndex={selected ? 0 : -1}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium ring-offset-background transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground data-[state=active]:shadow-sm",
        className,
      )}
      onClick={(event) => {
        onClick?.(event);
        if (!event.defaultPrevented) tabs.setValue(value);
      }}
      {...props}
    />
  );
}

interface TabsContentProps extends React.HTMLAttributes<HTMLDivElement> {
  value: string;
}

function TabsContent({ value, className, ...props }: TabsContentProps) {
  const tabs = useTabs();
  // Giống Radix mặc định: panel không chọn thì không render (state form nằm ở component cha).
  if (tabs.value !== value) return null;
  return (
    <div
      role="tabpanel"
      id={idOf(tabs.baseId, "panel", value)}
      aria-labelledby={idOf(tabs.baseId, "tab", value)}
      className={cn(
        "ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
        className,
      )}
      {...props}
    />
  );
}

export { Tabs, TabsContent, TabsList, TabsTrigger };
