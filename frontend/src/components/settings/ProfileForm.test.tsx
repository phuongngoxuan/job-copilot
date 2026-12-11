import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ProfileForm } from "@/components/settings/ProfileForm";
import type { Profile } from "@/types/profile";

// T-020b: hành vi của form chạy được trong CI (CI chỉ chạy vitest, không chạy Playwright).

const PROFILE: Profile = {
  full_cv_text: null,
  skills: [{ name: "python", level: 2 }],
  target_roles: [],
  salary_expect_min: 30,
  preferred_locations: [],
  preferred_company_types: [],
  dealbreakers: [],
  updated_at: "2026-12-10T08:00:00Z",
};

/** Giả lập fetch: skill-options trả [], PUT trả `putResponse`. Trả về danh sách body PUT. */
function mockFetch(putResponse: { status: number; body: unknown }): unknown[] {
  const puts: unknown[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string, init?: RequestInit) => {
      if (init?.method === "PUT") {
        puts.push(JSON.parse(String(init.body)));
        return Promise.resolve(
          new Response(JSON.stringify(putResponse.body), { status: putResponse.status }),
        );
      }
      return Promise.resolve(
        new Response(JSON.stringify(url.endsWith("skill-options") ? [] : PROFILE)),
      );
    }),
  );
  return puts;
}

function renderForm() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ProfileForm profile={PROFILE} />
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("ProfileForm", () => {
  it("lương 0 → lỗi dưới ô, ô được focus, không gửi PUT", async () => {
    const puts = mockFetch({ status: 200, body: PROFILE });
    const user = userEvent.setup();
    renderForm();

    const salary = screen.getByLabelText("Lương mong muốn tối thiểu");
    await user.clear(salary);
    await user.type(salary, "0");
    await user.click(screen.getByRole("button", { name: "Lưu hồ sơ" }));

    expect(salary).toHaveAttribute("aria-invalid", "true");
    expect(salary).toHaveFocus();
    expect(screen.getByText(/lớn hơn 0/)).toBeInTheDocument();
    expect(puts).toHaveLength(0);
  });

  it("422 từ server → lỗi hiện ở phần Kỹ năng", async () => {
    mockFetch({
      status: 422,
      body: { detail: [{ loc: ["body", "skills", 0, "level"], msg: "too big" }] },
    });
    const user = userEvent.setup();
    renderForm();

    await user.click(screen.getByRole("button", { name: "Lưu hồ sơ" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Kỹ năng không hợp lệ/);
  });

  it("kỹ năng gõ dở chưa Enter vẫn được lưu; Hoàn tác xoá chữ gõ dở", async () => {
    const puts = mockFetch({ status: 200, body: PROFILE });
    const user = userEvent.setup();
    renderForm();

    const input = screen.getByLabelText("Thêm kỹ năng");
    await user.type(input, "golang");
    await user.click(screen.getByRole("button", { name: "Hoàn tác" }));
    expect(input).toHaveValue("");

    await user.type(input, "docker");
    await user.click(screen.getByRole("button", { name: "Lưu hồ sơ" }));
    await vi.waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toMatchObject({
      skills: [
        { name: "python", level: 2 },
        { name: "docker", level: 3 },
      ],
    });
  });
});
