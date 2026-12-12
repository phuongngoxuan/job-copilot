import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { ThemeToggle } from "@/components/ThemeToggle";
import { ThemeProvider } from "@/lib/theme";

// Acceptance T-003: "Light/dark đúng token" — kiểm tra class `dark` trên <html>
// thay đổi đúng khi bấm nút chuyển theme, và được lưu lại.
describe("ThemeProvider + ThemeToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
  });
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.classList.remove("dark");
  });

  it("mặc định light (không có class dark) khi chưa có lựa chọn lưu trước", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("không lưu theme khi người dùng chưa bấm chuyển — để vẫn theo hệ điều hành ở lần mở sau", () => {
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );
    expect(window.localStorage.getItem("job-copilot-theme")).toBeNull();
  });

  it("bấm nút chuyển theme thì thêm/bỏ class dark và lưu vào localStorage", async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    const button = screen.getByRole("button");
    await user.click(button);

    expect(document.documentElement.classList.contains("dark")).toBe(true);
    expect(window.localStorage.getItem("job-copilot-theme")).toBe("dark");

    await user.click(button);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    expect(window.localStorage.getItem("job-copilot-theme")).toBe("light");
  });
});
