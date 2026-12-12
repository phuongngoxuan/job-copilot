import "@testing-library/jest-dom/vitest";

// jsdom không implement matchMedia — ThemeProvider dùng nó để suy ra theme
// hệ điều hành khi chưa có lựa chọn lưu trong localStorage.
if (!window.matchMedia) {
  window.matchMedia = (query: string): MediaQueryList =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
