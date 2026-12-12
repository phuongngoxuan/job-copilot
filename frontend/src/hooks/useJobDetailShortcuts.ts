import { useEffect, useRef } from "react";

import { shouldIgnoreShortcut } from "@/hooks/useInboxShortcuts";

// Phím tắt trang chi tiết JD: cùng S/X với Inbox để thói quen tay không đổi giữa hai màn.
// Không dùng lại useInboxShortcuts vì J/K/Enter không có nghĩa ở đây (không có danh sách).

export interface JobDetailShortcutHandlers {
  save: () => void;
  ignore: () => void;
}

const KEY_MAP: Record<string, keyof JobDetailShortcutHandlers> = { s: "save", x: "ignore" };

export function useJobDetailShortcuts(handlers: JobDetailShortcutHandlers, enabled: boolean): void {
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!enabled) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (shouldIgnoreShortcut(event.target, event.key)) return;
      const action = KEY_MAP[event.key.toLowerCase()];
      if (!action) return;
      event.preventDefault();
      ref.current[action]();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
