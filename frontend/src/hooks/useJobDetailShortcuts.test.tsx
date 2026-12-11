import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useJobDetailShortcuts } from "@/hooks/useJobDetailShortcuts";

describe("useJobDetailShortcuts", () => {
  it("S lưu, X bỏ qua; J/K/Enter không làm gì trên trang chi tiết", () => {
    const h = { save: vi.fn(), ignore: vi.fn() };
    renderHook(() => useJobDetailShortcuts(h, true));
    for (const key of ["s", "X", "j", "k", "Enter"]) fireEvent.keyDown(window, { key });
    expect(h.save).toHaveBeenCalledOnce();
    expect(h.ignore).toHaveBeenCalledOnce();
  });

  it("bỏ qua phím gõ trong ô nhập và trong dialog (vd. dialog Thêm JD)", () => {
    const h = { save: vi.fn(), ignore: vi.fn() };
    renderHook(() => useJobDetailShortcuts(h, true));
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    const textarea = document.createElement("textarea");
    dialog.appendChild(textarea);
    document.body.appendChild(dialog);
    fireEvent.keyDown(textarea, { key: "s" });
    fireEvent.keyDown(dialog, { key: "x" });
    expect(h.save).not.toHaveBeenCalled();
    expect(h.ignore).not.toHaveBeenCalled();
    dialog.remove();
  });

  it("tắt khi enabled = false (JD đang tải / đang gửi)", () => {
    const h = { save: vi.fn(), ignore: vi.fn() };
    renderHook(() => useJobDetailShortcuts(h, false));
    fireEvent.keyDown(window, { key: "s" });
    expect(h.save).not.toHaveBeenCalled();
  });
});
