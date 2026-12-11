import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/http";
import {
  addSkill,
  addTag,
  draftFromProfile,
  draftToInput,
  fieldErrorsFromApi,
  validateDraft,
} from "@/lib/profileForm";
import type { Profile } from "@/types/profile";

const EMPTY: Profile = {
  full_cv_text: null,
  skills: [],
  target_roles: [],
  salary_expect_min: null,
  preferred_locations: [],
  preferred_company_types: [],
  dealbreakers: [],
  updated_at: null,
};

describe("draft ↔ input (form lưu/đọc được)", () => {
  it("round trip giữ nguyên dữ liệu", () => {
    const profile: Profile = {
      ...EMPTY,
      full_cv_text: "CV",
      skills: [{ name: "python", level: 3 }],
      salary_expect_min: 30,
      preferred_locations: ["Hà Nội"],
      updated_at: "2026-12-10T00:00:00Z",
    };
    expect(draftToInput(draftFromProfile(profile))).toEqual({
      full_cv_text: "CV",
      skills: [{ name: "python", level: 3 }],
      target_roles: [],
      salary_expect_min: 30,
      preferred_locations: ["Hà Nội"],
      preferred_company_types: [],
      dealbreakers: [],
    });
  });

  it("chữ đang gõ dở (chưa Enter) vẫn được gửi khi lưu", () => {
    const draft = {
      ...draftFromProfile(EMPTY),
      newSkill: { name: "docker", level: 4 },
      tagText: { ...draftFromProfile(EMPTY).tagText, preferred_locations: "Hà Nội, Remote" },
    };
    const input = draftToInput(draft);
    expect(input.skills).toEqual([{ name: "docker", level: 4 }]);
    expect(input.preferred_locations).toEqual(["Hà Nội", "Remote"]);
  });

  it("lương trống và CV chỉ có khoảng trắng → null", () => {
    const draft = { ...draftFromProfile(EMPTY), salary: "  ", cv: "  \n" };
    expect(draftToInput(draft)).toMatchObject({ salary_expect_min: null, full_cv_text: null });
  });
});

describe("validateDraft (lỗi validate hiển thị)", () => {
  it.each(["0", "-5", "abc", "12.5", "10001"])("lương %s → lỗi", (salary) => {
    const errors = validateDraft({ ...draftFromProfile(EMPTY), salary });
    expect(errors.salary_expect_min).toBeTruthy();
  });

  it("lương hợp lệ hoặc trống → không lỗi", () => {
    expect(validateDraft({ ...draftFromProfile(EMPTY), salary: "30" })).toEqual({});
    expect(validateDraft({ ...draftFromProfile(EMPTY), salary: "" })).toEqual({});
  });

  it("CV quá 50.000 ký tự → lỗi", () => {
    const errors = validateDraft({ ...draftFromProfile(EMPTY), cv: "x".repeat(50_001) });
    expect(errors.full_cv_text).toBeTruthy();
  });
});

describe("fieldErrorsFromApi", () => {
  it("422 FastAPI → lỗi theo từng ô", () => {
    const error = new ApiError(422, "x", {
      detail: [
        { loc: ["body", "salary_expect_min"], msg: "Input should be greater than 0" },
        { loc: ["body", "skills", 0, "level"], msg: "Input should be less than or equal to 5" },
      ],
    });
    const errors = fieldErrorsFromApi(error);
    expect(errors.salary_expect_min).toMatch(/lớn hơn 0/);
    expect(errors.skills).toMatch(/1–5/);
    expect(errors.form).toBeUndefined();
  });

  it("lỗi khác → thông báo chung", () => {
    expect(fieldErrorsFromApi(new ApiError(500, "Lỗi máy chủ (500)", null)).form).toMatch(
      /500/,
    );
    expect(fieldErrorsFromApi(new Error("Failed to fetch")).form).toBeTruthy();
  });
});

describe("addTag / addSkill", () => {
  it("addTag bỏ trống, gộp khoảng trắng, chống trùng không phân biệt hoa thường", () => {
    expect(addTag(["Remote"], "  remote ")).toEqual(["Remote"]);
    expect(addTag(["Remote"], "   ")).toEqual(["Remote"]);
    expect(addTag([], " Hà   Nội ")).toEqual(["Hà Nội"]);
    expect(addTag(["Remote"], "Hà Nội, remote,, Đà Nẵng")).toEqual(["Remote", "Hà Nội", "Đà Nẵng"]);
  });

  it("addSkill trùng tên → cập nhật mức thay vì thêm dòng", () => {
    const skills = [{ name: "python", level: 2 }];
    expect(addSkill(skills, "Python", 4)).toEqual([{ name: "python", level: 4 }]);
    expect(addSkill(skills, "react", 3)).toEqual([...skills, { name: "react", level: 3 }]);
    expect(addSkill(skills, " ", 3)).toBe(skills);
  });
});
