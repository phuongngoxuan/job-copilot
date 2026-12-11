import { fireEvent, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { useInboxShortcuts, type InboxShortcutHandlers } from "@/hooks/useInboxShortcuts";

function handlers(): InboxShortcutHandlers {
  return { next: vi.fn(), prev: vi.fn(), save: vi.fn(), ignore: vi.fn(), open: vi.fn() };
}

describe("useInboxShortcuts", () => {
  it("maps J/K/S/X/Enter to the handlers", () => {
    const h = handlers();
    renderHook(() => useInboxShortcuts(h, true));
    for (const key of ["j", "k", "s", "x", "Enter"]) fireEvent.keyDown(window, { key });
    expect(h.next).toHaveBeenCalledOnce();
    expect(h.prev).toHaveBeenCalledOnce();
    expect(h.save).toHaveBeenCalledOnce();
    expect(h.ignore).toHaveBeenCalledOnce();
    expect(h.open).toHaveBeenCalledOnce();
  });

  it("ignores keys typed into an input", () => {
    const h = handlers();
    renderHook(() => useInboxShortcuts(h, true));
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "s" });
    expect(h.save).not.toHaveBeenCalled();
    input.remove();
  });

  it("still handles J/S on a focused button, but leaves Enter to the button", () => {
    const h = handlers();
    renderHook(() => useInboxShortcuts(h, true));
    const button = document.createElement("button");
    document.body.appendChild(button);
    fireEvent.keyDown(button, { key: "j" });
    fireEvent.keyDown(button, { key: "s" });
    fireEvent.keyDown(button, { key: "Enter" });
    expect(h.next).toHaveBeenCalledOnce();
    expect(h.save).toHaveBeenCalledOnce();
    expect(h.open).not.toHaveBeenCalled();
    button.remove();
  });

  it("ignores keys inside an open listbox (Select typeahead)", () => {
    const h = handlers();
    renderHook(() => useInboxShortcuts(h, true));
    const listbox = document.createElement("div");
    listbox.setAttribute("role", "listbox");
    const option = document.createElement("div");
    listbox.appendChild(option);
    document.body.appendChild(listbox);
    fireEvent.keyDown(option, { key: "s" });
    expect(h.save).not.toHaveBeenCalled();
    listbox.remove();
  });

  it("ignores keys on a focused Select trigger (combobox typeahead)", () => {
    const h = handlers();
    renderHook(() => useInboxShortcuts(h, true));
    const trigger = document.createElement("button");
    trigger.setAttribute("role", "combobox");
    document.body.appendChild(trigger);
    fireEvent.keyDown(trigger, { key: "s" });
    expect(h.save).not.toHaveBeenCalled();
    trigger.remove();
  });

  it("ignores modifier combos and does nothing when disabled", () => {
    const h = handlers();
    const { rerender } = renderHook(({ on }) => useInboxShortcuts(h, on), {
      initialProps: { on: true },
    });
    fireEvent.keyDown(window, { key: "s", ctrlKey: true });
    rerender({ on: false });
    fireEvent.keyDown(window, { key: "j" });
    expect(h.save).not.toHaveBeenCalled();
    expect(h.next).not.toHaveBeenCalled();
  });
});
