import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { AppShell } from "@/components/layout/AppShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme";

function renderShell() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider>
          <MemoryRouter initialEntries={["/"]}>
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<div>Nội dung trang Hôm nay</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe("AppShell", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    window.localStorage.clear();
  });

  it("hiển thị sidebar, topbar và nội dung trang", () => {
    renderShell();
    expect(screen.getByRole("navigation", { name: /điều hướng chính/i })).toBeInTheDocument();
    expect(screen.getByText("Nội dung trang Hôm nay")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Hôm nay" })).toBeInTheDocument();
  });

  // Acceptance T-003: "thu gọn được (240px <-> 64px)".
  it("thu gọn/mở rộng sidebar khi bấm nút toggle, và nhớ lựa chọn", async () => {
    const user = userEvent.setup();
    renderShell();

    const toggle = screen.getByRole("button", { name: /thu gọn sidebar/i });
    await user.click(toggle);

    expect(screen.getByRole("button", { name: /mở rộng sidebar/i })).toBeInTheDocument();
    expect(window.localStorage.getItem("job-copilot-sidebar-collapsed")).toBe("true");
  });

  // Acceptance T-003: "mobile thành drawer".
  it("có nút mở menu mobile mở ra drawer điều hướng", async () => {
    const user = userEvent.setup();
    renderShell();

    const openButton = screen.getByRole("button", { name: /mở menu điều hướng/i });
    await user.click(openButton);

    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
