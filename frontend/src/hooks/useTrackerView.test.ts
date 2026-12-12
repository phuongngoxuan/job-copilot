import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { useTrackerView } from "./useTrackerView";

describe("useTrackerView", () => {
  afterEach(() => window.localStorage.clear());

  it("mặc định Kanban khi chưa từng chọn", () => {
    const { result } = renderHook(() => useTrackerView());
    expect(result.current[0]).toBe("kanban");
  });

  it("chọn Bảng → lưu lại, lần mount sau (≈ reload) vẫn là Bảng", () => {
    const first = renderHook(() => useTrackerView());
    act(() => first.result.current[1]("table"));
    expect(first.result.current[0]).toBe("table");
    first.unmount();

    const second = renderHook(() => useTrackerView());
    expect(second.result.current[0]).toBe("table");
  });

  it("giá trị lạ trong localStorage → về Kanban", () => {
    window.localStorage.setItem("job-copilot-tracker-view", "grid");
    const { result } = renderHook(() => useTrackerView());
    expect(result.current[0]).toBe("kanban");
  });
});
