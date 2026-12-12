import { useEffect, useRef } from "react";

import { shouldIgnoreShortcut } from "@/hooks/useInboxShortcuts";

/** Phím tắt toàn cục `N` = Thêm JD (ui-spec mục 3 và 4.3). Gắn một lần ở AppShell. */
export function useAddJobShortcut(onOpen: () => void): void {
  // Ref để listener không phải gắn lại mỗi lần AppShell render.
  const ref = useRef(onOpen);
  ref.current = onOpen;

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // Ctrl/⌘+N là "cửa sổ mới" của trình duyệt — không được chiếm.
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (event.key.toLowerCase() !== "n") return;
      if (shouldIgnoreShortcut(event.target, event.key)) return;
      event.preventDefault();
      ref.current();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
