import { useEffect, useState } from "react";

/**
 * Chỉ số bước đang chạy cho tiến trình nhiều bước (ui-spec mục 3: "Đang đọc JD… → Đang phân tích…").
 *
 * Vì sao dựa trên thời gian: POST /api/jobs là MỘT request đồng bộ, backend không báo tiến độ.
 * Hiện các bước theo mốc ước lượng để người dùng biết app vẫn đang làm (một lần trích xuất mất
 * vài giây); bước cuối giữ nguyên cho tới khi request xong, không bao giờ "báo xong" giả.
 *
 * @param thresholdsMs mốc (ms, tính từ lúc bắt đầu) chuyển sang bước 1, 2, ...
 */
export function useStepProgress(active: boolean, thresholdsMs: readonly number[]): number {
  const [step, setStep] = useState(0);
  // Chuỗi hoá để mảng literal tạo mới mỗi render không làm effect chạy lại và reset bước.
  const key = thresholdsMs.join(",");

  useEffect(() => {
    setStep(0);
    if (!active) return undefined;
    const timers = key
      .split(",")
      .filter(Boolean)
      .map((ms, index) => window.setTimeout(() => setStep(index + 1), Number(ms)));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, [active, key]);

  return active ? step : 0;
}
