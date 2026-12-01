---
name: prompt-change
description: Quy trình thay đổi prompt LLM có đo lường. Dùng khi tạo prompt mới hoặc sửa prompt trong backend/app/ai/prompts/, hoặc khi task yêu cầu cải thiện chất lượng trích xuất/phân tích. Đảm bảo mọi thay đổi prompt có version và có số liệu eval trước/sau.
---

# Thay đổi prompt

1. **Không sửa file prompt cũ.** Copy `<task>_vN.md` thành `<task>_v(N+1).md` và sửa bản mới.
2. Ghi ở đầu file mới một comment: thay đổi gì, nhằm sửa lỗi nào (trích ví dụ JD bị sai).
3. Đổi version đang dùng trong `app/core/config.py` (vd. `prompt_extract_version = "extract_jd_v2"`).
4. Chạy eval:
   ```bash
   cd backend && uv run python -m evals.run_extract_eval --prompt extract_jd_v(N+1) --compare evals/baseline.json
   ```
5. Đọc báo cáo trong `evals/reports/`. Quy tắc chấp nhận:
   - Không trường nào giảm quá 3 điểm %.
   - Trường mục tiêu tăng ít nhất 3 điểm %, HOẶC chi phí/latency giảm ≥ 20% mà chất lượng không giảm.
   - Không đạt → thử tối đa 3 phiên bản. Vẫn không đạt → giữ version cũ, ghi kết quả vào PR (kết quả âm tính vẫn có giá trị).
6. Đạt → cập nhật `evals/baseline.json` bằng kết quả mới (trong cùng PR).
7. PR phải có bảng: trường | v cũ | v mới | chênh lệch, cộng với chi phí trung bình/JD và latency p50.

Mẹo viết prompt cho Claude:
- Đặt dữ liệu trong thẻ XML, hướng dẫn ở ngoài thẻ.
- Đưa 2–3 ví dụ (few-shot) đúng những trường hay sai.
- Dùng tool use + `tool_choice` để ép output đúng schema; không parse JSON từ text tự do.
- Phần hướng dẫn cố định để ở đầu (dễ cache), phần thay đổi để cuối.
