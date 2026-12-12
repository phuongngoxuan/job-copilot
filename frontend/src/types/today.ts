// Khớp backend/app/schemas/today.py (T-028b): 4 thẻ KPI của trang Hôm nay, tính theo giờ VN.

export interface TodaySummary {
  today: string;
  new_since_yesterday: number;
  /** JD chưa xử lý (status new) điểm ≥ 80. */
  very_good: number;
  /** Đơn ở "Phỏng vấn" có next_date từ hôm nay trở đi. */
  upcoming_interviews: number;
  /** Đơn có applied_at trong tuần này (Thứ Hai–Chủ Nhật). */
  applied_this_week: number;
  apply_target_week: number;
}
