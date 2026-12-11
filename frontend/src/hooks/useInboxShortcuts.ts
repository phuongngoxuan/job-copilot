import { useEffect, useRef } from "react";

// Phím tắt Inbox (ui-spec 4.2): J/K di chuyển dòng, S lưu, X bỏ qua, Enter mở chi tiết.

export interface InboxShortcutHandlers {
  next: () => void;
  prev: () => void;
  save: () => void;
  ignore: () => void;
  open: () => void;
}

const KEY_MAP: Record<string, keyof InboxShortcutHandlers> = {
  j: "next",
  k: "prev",
  s: "save",
  x: "ignore",
  Enter: "open",
};

function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  // Đang gõ trong ô lọc thì "s"/"x" là chữ, không phải lệnh.
  if (target.isContentEditable) return true;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  // Enter trên nút/checkbox/link phải giữ hành vi gốc của phần tử đó.
  return ["BUTTON", "A"].includes(target.tagName) || target.getAttribute("role") === "checkbox";
}

export function useInboxShortcuts(handlers: InboxShortcutHandlers, enabled: boolean): void {
  // Giữ handler mới nhất trong ref để chỉ gắn listener một lần, không gắn lại mỗi lần render.
  const ref = useRef(handlers);
  ref.current = handlers;

  useEffect(() => {
    if (!enabled) return undefined;
    function onKeyDown(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
      if (isTypingTarget(event.target)) return;
      const action = KEY_MAP[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action) return;
      event.preventDefault();
      ref.current[action]();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
