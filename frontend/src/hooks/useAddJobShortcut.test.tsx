import { fireEvent, render, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useAddJobShortcut } from "@/hooks/useAddJobShortcut";

describe("useAddJobShortcut", () => {
  it("N (thường hoặc hoa) mở dialog", () => {
    const open = vi.fn();
    renderHook(() => useAddJobShortcut(open));
    fireEvent.keyDown(window, { key: "n" });
    fireEvent.keyDown(window, { key: "N", shiftKey: true });
    expect(open).toHaveBeenCalledTimes(2);
  });

  it("không mở khi đang gõ trong ô nhập hoặc khi có Ctrl/⌘ (Ctrl+N là cửa sổ mới)", () => {
    const open = vi.fn();
    renderHook(() => useAddJobShortcut(open));
    const { getByRole } = render(<input aria-label="Tìm" />);
    fireEvent.keyDown(getByRole("textbox"), { key: "n" });
    fireEvent.keyDown(window, { key: "n", ctrlKey: true });
    fireEvent.keyDown(window, { key: "n", metaKey: true });
    expect(open).not.toHaveBeenCalled();
  });

  it("không mở khi focus đang ở trong một dialog khác (panel chi tiết)", () => {
    const open = vi.fn();
    renderHook(() => useAddJobShortcut(open));
    const { getByRole } = render(
      <div role="dialog">
        <button type="button">Lưu</button>
      </div>,
    );
    fireEvent.keyDown(getByRole("button"), { key: "n" });
    expect(open).not.toHaveBeenCalled();
  });
});
