import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { describe, expect, it } from "vitest";

import {
  DEFAULT_FILTERS,
  filtersToApiQuery,
  filtersToSearchParams,
  parseFilters,
  useJobFilters,
} from "@/hooks/useJobFilters";

function wrapperAt(url: string) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <MemoryRouter
        initialEntries={[url]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        {children}
      </MemoryRouter>
    );
  };
}

describe("parseFilters", () => {
  it("returns defaults for an empty query", () => {
    expect(parseFilters(new URLSearchParams())).toEqual(DEFAULT_FILTERS);
  });

  it("reads every filter from the URL (reload keeps filters)", () => {
    const params = new URLSearchParams(
      "q=python&min_score=65&level=senior&work_mode=remote&skill=docker&source=topcv&new=1&sort=-final_score&page=3",
    );
    expect(parseFilters(params)).toEqual({
      q: "python",
      minScore: 65,
      level: "senior",
      workMode: "remote",
      skill: "docker",
      source: "topcv",
      onlyNew: true,
      sort: "-final_score",
      page: 3,
    });
  });

  it("ignores invalid values instead of sending them to the API", () => {
    const params = new URLSearchParams("min_score=abc&sort=hack&page=-2");
    const parsed = parseFilters(params);
    expect(parsed.minScore).toBe(0);
    expect(parsed.sort).toBe(DEFAULT_FILTERS.sort);
    expect(parsed.page).toBe(1);
  });

  it("clamps min_score to 0..100", () => {
    expect(parseFilters(new URLSearchParams("min_score=500")).minScore).toBe(100);
  });
});

describe("filtersToSearchParams", () => {
  it("omits defaults so the URL stays short", () => {
    expect(filtersToSearchParams(DEFAULT_FILTERS).toString()).toBe("");
  });

  it("round-trips through parseFilters", () => {
    const filters = { ...DEFAULT_FILTERS, q: "react", skill: "python", onlyNew: true, page: 2 };
    expect(parseFilters(filtersToSearchParams(filters))).toEqual(filters);
  });
});

describe("filtersToApiQuery", () => {
  it("maps UI filters to the /api/jobs query names", () => {
    const query = filtersToApiQuery({
      ...DEFAULT_FILTERS,
      minScore: 50,
      workMode: "hybrid",
      onlyNew: true,
      page: 2,
    });
    expect(query.get("min_score")).toBe("50");
    expect(query.get("work_mode")).toBe("hybrid");
    expect(query.get("status")).toBe("new");
    expect(query.get("page")).toBe("2");
    expect(query.get("page_size")).toBe("20");
    expect(query.has("q")).toBe(false);
  });
});

describe("useJobFilters", () => {
  it("reads filters from the current URL", () => {
    const { result } = renderHook(() => useJobFilters(), {
      wrapper: wrapperAt("/jobs?skill=docker"),
    });
    expect(result.current.filters.skill).toBe("docker");
  });

  it("writes changes to the URL and resets to page 1", () => {
    const { result } = renderHook(
      () => ({ hook: useJobFilters(), location: useLocation() }),
      { wrapper: wrapperAt("/jobs?page=4") },
    );
    act(() => result.current.hook.setFilters({ skill: "python" }));
    expect(result.current.hook.filters.skill).toBe("python");
    expect(result.current.hook.filters.page).toBe(1);
    expect(result.current.location.search).toBe("?skill=python");
  });

  it("keeps the page when only the page changes", () => {
    const { result } = renderHook(() => useJobFilters(), {
      wrapper: wrapperAt("/jobs?skill=go"),
    });
    act(() => result.current.setFilters({ page: 3 }));
    expect(result.current.filters).toMatchObject({ skill: "go", page: 3 });
  });

  it("reset clears every filter", () => {
    const { result } = renderHook(() => useJobFilters(), {
      wrapper: wrapperAt("/jobs?skill=go&q=x"),
    });
    act(() => result.current.reset());
    expect(result.current.filters).toEqual(DEFAULT_FILTERS);
  });
});
