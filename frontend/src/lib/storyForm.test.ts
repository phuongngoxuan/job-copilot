import { describe, expect, it } from "vitest";

import { ApiError } from "@/api/http";
import {
  countStarWords,
  draftFromStory,
  draftToInput,
  fieldErrorsFromApi,
  storyPreview,
  validateDraft,
  WORD_LIMIT,
} from "@/lib/storyForm";
import type { Story } from "@/types/story";

const STORY: Story = {
  id: 7,
  project: "Job Copilot",
  title: "Giảm thời gian phản hồi API",
  situation: "API chậm",
  task: null,
  action: "Tôi thêm index",
  result: "p95 từ 1.2s xuống 450ms",
  metrics: null,
  tech: ["postgresql"],
  tags: ["performance"],
  created_at: "2026-12-01T08:00:00Z",
  updated_at: "2026-12-10T08:00:00Z",
};

describe("draftFromStory / draftToInput", () => {
  it("story mới → form trống, mọi ô là chuỗi rỗng", () => {
    const draft = draftFromStory(null);
    expect(draft.title).toBe("");
    expect(draft.task).toBe("");
    expect(draft.tech).toEqual([]);
  });

  it("đi vòng story → draft → input giữ nguyên dữ liệu, null vẫn là null", () => {
    const input = draftToInput(draftFromStory(STORY));
    expect(input).toEqual({
      project: "Job Copilot",
      title: "Giảm thời gian phản hồi API",
      situation: "API chậm",
      task: null,
      action: "Tôi thêm index",
      result: "p95 từ 1.2s xuống 450ms",
      metrics: null,
      tech: ["postgresql"],
      tags: ["performance"],
    });
  });

  it("ô chỉ có khoảng trắng → null; tiêu đề được trim", () => {
    const draft = { ...draftFromStory(null), title: "  Mentor junior  ", project: "X", task: "   " };
    const input = draftToInput(draft);
    expect(input.title).toBe("Mentor junior");
    expect(input.task).toBeNull();
  });

  it("chữ đang gõ dở trong ô Tech/Tags (chưa Enter) vẫn được gửi", () => {
    const draft = {
      ...draftFromStory(STORY),
      tagText: { tech: "redis, kafka", tags: "Leadership" },
    };
    const input = draftToInput(draft);
    expect(input.tech).toEqual(["postgresql", "redis", "kafka"]);
    expect(input.tags).toEqual(["performance", "Leadership"]);
  });
});

describe("validateDraft", () => {
  it("thiếu dự án và tiêu đề → lỗi ở cả hai ô", () => {
    const errors = validateDraft(draftFromStory(null));
    expect(errors.project).toBeDefined();
    expect(errors.title).toBeDefined();
  });

  it("story hợp lệ → không lỗi", () => {
    expect(validateDraft(draftFromStory(STORY))).toEqual({});
  });

  it("một ô STAR quá 5.000 ký tự → lỗi đúng ô đó", () => {
    const draft = { ...draftFromStory(STORY), action: "a".repeat(5_001) };
    expect(Object.keys(validateDraft(draft))).toEqual(["action"]);
  });

  it("metrics quá 500 ký tự → lỗi", () => {
    const draft = { ...draftFromStory(STORY), metrics: "x".repeat(501) };
    expect(validateDraft(draft).metrics).toBeDefined();
  });

  it("tag dài hơn 60 ký tự → lỗi ở Tags", () => {
    const draft = { ...draftFromStory(STORY), tags: ["t".repeat(61)] };
    expect(validateDraft(draft).tags).toBeDefined();
  });
});

describe("countStarWords", () => {
  it("đếm từ cách nhau bởi khoảng trắng trong 4 ô STAR, bỏ Metrics", () => {
    const draft = {
      ...draftFromStory(null),
      situation: "a b",
      task: "  c  ",
      action: "d\ne",
      result: "",
      metrics: "không tính",
    };
    expect(countStarWords(draft)).toBe(5);
  });

  it("giới hạn khớp backend (350 từ ≈ 2 phút nói)", () => {
    expect(WORD_LIMIT).toBe(350);
  });
});

describe("fieldErrorsFromApi", () => {
  it("422 có loc → lỗi theo ô", () => {
    const error = new ApiError(422, "x", { detail: [{ loc: ["body", "title"] }] });
    expect(Object.keys(fieldErrorsFromApi(error))).toEqual(["title"]);
  });

  it("lỗi khác → lỗi chung kèm thông báo của server", () => {
    const error = new ApiError(404, "Không tìm thấy story #7.", null);
    expect(fieldErrorsFromApi(error).form).toContain("Không tìm thấy story #7.");
  });
});

describe("storyPreview", () => {
  it("lấy Result trước (phần người phỏng vấn nhớ nhất), không có thì Action/Situation", () => {
    expect(storyPreview(STORY)).toBe("p95 từ 1.2s xuống 450ms");
    expect(storyPreview({ ...STORY, result: null })).toBe("Tôi thêm index");
    expect(storyPreview({ ...STORY, result: null, action: null, situation: null })).toBeNull();
  });
});
