import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it } from "vitest";

import { SidebarNav } from "@/components/layout/SidebarNav";
import { NAV_ITEMS } from "@/components/layout/navItems";
import { TooltipProvider } from "@/components/ui/tooltip";

// Acceptance T-003: "Sidebar đủ mục ui-spec mục 3; điều hướng được".
describe("SidebarNav", () => {
  it("hiển thị đủ 10 mục theo đúng tên và thứ tự trong ui-spec mục 3", () => {
    render(
      <MemoryRouter>
        <SidebarNav collapsed={false} />
      </MemoryRouter>,
    );

    const labels = NAV_ITEMS.map((item) => item.label);
    expect(labels).toEqual([
      "Hôm nay",
      "Inbox",
      "Tracker",
      "Thị trường",
      "Lương",
      "Câu chuyện",
      "Phỏng vấn",
      "Mock interview",
      "Tiến độ của tôi",
      "Cài đặt",
    ]);

    for (const label of labels) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
  });

  it("mỗi mục là một liên kết điều hướng tới đúng route", () => {
    render(
      <MemoryRouter>
        <SidebarNav collapsed={false} />
      </MemoryRouter>,
    );

    const inboxLink = screen.getByRole("link", { name: /inbox/i });
    expect(inboxLink).toHaveAttribute("href", "/jobs");
  });

  it("khi collapsed=true, không hiển thị nhãn chữ (chỉ icon)", () => {
    render(
      <MemoryRouter>
        <TooltipProvider>
          <SidebarNav collapsed={true} />
        </TooltipProvider>
      </MemoryRouter>,
    );

    expect(screen.queryByText("Inbox")).not.toBeInTheDocument();
  });

  it("hiển thị badge số lượng khi có badgeCounts cho route đó", () => {
    render(
      <MemoryRouter>
        <SidebarNav collapsed={false} badgeCounts={{ "/jobs": 12 }} />
      </MemoryRouter>,
    );

    expect(screen.getByText("12")).toBeInTheDocument();
  });
});
