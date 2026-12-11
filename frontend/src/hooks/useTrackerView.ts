import { useState } from "react";

import { parseTrackerView, type TrackerView } from "@/lib/tracker";

const STORAGE_KEY = "job-copilot-tracker-view";

function readStored(): TrackerView {
  try {
    return parseTrackerView(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    // localStorage có thể bị chặn (chế độ riêng tư) — dùng Kanban mặc định.
    return "kanban";
  }
}

/** Kanban hay Bảng ở Tracker, nhớ qua các lần mở app (T-025b). */
export function useTrackerView(): [TrackerView, (view: TrackerView) => void] {
  const [view, setView] = useState<TrackerView>(readStored);

  const choose = (next: TrackerView) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Không lưu được thì vẫn đổi được, chỉ mất lựa chọn sau khi reload.
    }
    setView(next);
  };

  return [view, choose];
}
