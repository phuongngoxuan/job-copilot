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

/** true = phím này thuộc về phần tử đang focus (ô nhập, dropdown, dialog), không phải phím tắt. */
export function shouldIgnoreShortcut(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  // Đang gõ trong ô lọc thì "s"/"x" là chữ, không phải lệnh.
  if (target.isContentEditable) return true;
  if (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)) return true;
  // Trong dropdown/dialog, phím thuộc về nó: Radix Select có typeahead cả khi đang đóng
  // (focus ở trigger role=combobox) — "s" sẽ vừa đổi Level thành Senior vừa lưu JD.
  if (target.closest("[role=listbox],[role=combobox],[role=dialog],[role=menu]")) return true;
  // Chỉ Enter mới cần giữ hành vi gốc của nút/link/checkbox (bấm nút). J/K/S/X vẫn chạy,
  // nếu không thì vừa tick checkbox hay bấm "Sau" là phím tắt "chết" cho tới khi click ra ngoài.
  if (key !== "Enter") return false;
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
      if (shouldIgnoreShortcut(event.target, event.key)) return;
      const action = KEY_MAP[event.key.length === 1 ? event.key.toLowerCase() : event.key];
      if (!action) return;
      event.preventDefault();
      ref.current[action]();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled]);
}
