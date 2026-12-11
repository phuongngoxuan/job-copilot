import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

function Demo() {
  const [value, setValue] = useState("a");
  return (
    <Tabs value={value} onValueChange={setValue}>
      <TabsList aria-label="Nguồn">
        <TabsTrigger value="a">A</TabsTrigger>
        <TabsTrigger value="b">B</TabsTrigger>
        <TabsTrigger value="c" disabled>
          C
        </TabsTrigger>
      </TabsList>
      <TabsContent value="a">Nội dung A</TabsContent>
      <TabsContent value="b">Nội dung B</TabsContent>
      <TabsContent value="c">Nội dung C</TabsContent>
    </Tabs>
  );
}

describe("Tabs", () => {
  it("có role tablist/tab/tabpanel và chỉ hiện panel đang chọn", () => {
    render(<Demo />);
    expect(screen.getByRole("tablist", { name: "Nguồn" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Nội dung A");
    expect(screen.queryByText("Nội dung B")).not.toBeInTheDocument();
  });

  it("click đổi tab, tab disabled không chọn được", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    await user.click(screen.getByRole("tab", { name: "B" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Nội dung B");
    await user.click(screen.getByRole("tab", { name: "C" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Nội dung B");
  });

  it("mũi tên trái/phải chuyển tab và bỏ qua tab disabled (roving tabindex)", async () => {
    const user = userEvent.setup();
    render(<Demo />);
    screen.getByRole("tab", { name: "A" }).focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "B" })).toHaveFocus();
    expect(screen.getByRole("tab", { name: "B" })).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "A" })).toHaveAttribute("tabindex", "-1");
    // Sau B là C (disabled) → vòng về A.
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("tab", { name: "A" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("tab", { name: "B" })).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Nội dung B");
  });
});
