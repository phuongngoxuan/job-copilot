import { describe, expect, it } from "vitest";

import {
  addDays,
  dayHeading,
  greeting,
  missingSkills,
  shortDayLabel,
  upcomingTodos,
  vnNow,
} from "@/lib/today";
import type { Application } from "@/types/application";

function app(id: number, overrides: Partial<Application>): Application {
  return {
    id,
    job_id: id,
    job: { id, title: `Job ${id}`, company: "ABC", final_score: null },
    status: "applied",
    applied_at: null,
    next_step: null,
    next_date: null,
    notes: null,
    status_changed_at: "2026-12-01T00:00:00Z",
    created_at: "2026-12-01T00:00:00Z",
    updated_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

describe("vnNow", () => {
  it("dùng ngày giờ Việt Nam, không phải UTC", () => {
    // 18:30 UTC ngày 11 = 01:30 sáng ngày 12 ở Hà Nội.
    expect(vnNow(new Date("2026-12-11T18:30:00Z"))).toEqual({ date: "2026-12-12", hour: 1 });
  });
});

describe("greeting", () => {
  it("theo giờ trong ngày", () => {
    expect(greeting(7)).toBe("Chào buổi sáng");
    expect(greeting(13)).toBe("Chào buổi chiều");
    expect(greeting(20)).toBe("Chào buổi tối");
  });
});

describe("dayHeading", () => {
  it("thứ + ngày/tháng", () => {
    expect(dayHeading("2027-01-11")).toBe("Thứ Hai, 11/01");
    expect(dayHeading("2026-12-13")).toBe("Chủ Nhật, 13/12");
  });
});

describe("shortDayLabel", () => {
  it("thứ viết tắt + ngày/tháng", () => {
    expect(shortDayLabel("2026-12-18")).toBe("T6 18/12");
    expect(shortDayLabel("2026-12-20")).toBe("CN 20/12");
  });
});

describe("addDays", () => {
  it("qua tháng/năm", () => {
    expect(addDays("2026-12-29", 7)).toBe("2027-01-05");
  });
});

describe("upcomingTodos", () => {
  const today = "2026-12-12";

  it("chỉ lấy next_date trong 7 ngày tới (kể cả hôm nay), sớm nhất trước", () => {
    const apps = [
      app(1, { next_date: "2026-12-18", next_step: "Hạn chót" }), // ngày thứ 7 → có
      app(2, { next_date: "2026-12-19", next_step: "Quá xa" }), // ngày thứ 8 → không
      app(3, { next_date: today, next_step: "Hôm nay" }),
      app(4, { next_date: null, next_step: "Không có ngày" }),
    ];
    expect(upcomingTodos(apps, today).map((t) => t.app.id)).toEqual([3, 1]);
  });

  it("việc quá hạn vẫn hiện, đánh dấu overdue, nằm đầu danh sách", () => {
    const todos = upcomingTodos(
      [app(1, { next_date: "2026-12-14" }), app(2, { next_date: "2026-12-10" })],
      today,
    );
    expect(todos.map((t) => [t.app.id, t.overdue])).toEqual([
      [2, true],
      [1, false],
    ]);
  });

  it("đơn đã kết thúc (bị từ chối, mất liên lạc) không còn việc cần làm", () => {
    const apps = [
      app(1, { status: "rejected", next_date: today }),
      app(2, { status: "ghosted", next_date: today }),
      app(3, { status: "offer", next_date: today }),
    ];
    expect(upcomingTodos(apps, today).map((t) => t.app.id)).toEqual([3]);
  });
});

describe("missingSkills", () => {
  it("kỹ năng JD yêu cầu mà hồ sơ chưa có, không phân biệt hoa thường, giữ thứ tự JD", () => {
    expect(
      missingSkills(["python", "Kafka", "docker", "fastapi"], [
        { name: "Python", level: 4 },
        { name: "fastapi", level: 3 },
      ]),
    ).toEqual(["Kafka", "docker"]);
  });

  it("JD chưa trích xuất → không có gì để so", () => {
    expect(missingSkills(null, [])).toEqual([]);
  });
});
