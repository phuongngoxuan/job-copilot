import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useStepProgress } from "@/hooks/useStepProgress";

describe("useStepProgress", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("tiến dần theo mốc thời gian và dừng ở bước cuối", () => {
    const { result } = renderHook(() => useStepProgress(true, [1000, 3000]));
    expect(result.current).toBe(0);
    act(() => vi.advanceTimersByTime(1000));
    expect(result.current).toBe(1);
    act(() => vi.advanceTimersByTime(2000));
    expect(result.current).toBe(2);
    act(() => vi.advanceTimersByTime(60_000));
    expect(result.current).toBe(2);
  });

  it("tắt thì về bước 0, bật lại thì đếm lại từ đầu", () => {
    const { result, rerender } = renderHook(({ active }) => useStepProgress(active, [1000]), {
      initialProps: { active: true },
    });
    act(() => vi.advanceTimersByTime(1500));
    expect(result.current).toBe(1);
    rerender({ active: false });
    expect(result.current).toBe(0);
    rerender({ active: true });
    expect(result.current).toBe(0);
  });
});
