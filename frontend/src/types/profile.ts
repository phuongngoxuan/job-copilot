// Hợp đồng /api/profile (T-020a, backend/app/schemas/profile.py).

export interface SkillLevel {
  name: string;
  /** 1 = đã học qua … 5 = thành thạo, dùng hằng ngày. */
  level: number;
}

/** Body của PUT — ghi đè toàn bộ hồ sơ, không phải patch. */
export interface ProfileInput {
  full_cv_text: string | null;
  skills: SkillLevel[];
  target_roles: string[];
  /** Triệu VND/tháng, > 0; null = chưa đặt. */
  salary_expect_min: number | null;
  preferred_locations: string[];
  preferred_company_types: string[];
  dealbreakers: string[];
}

export interface Profile extends ProfileInput {
  /** null = chưa từng lưu hồ sơ. */
  updated_at: string | null;
}
