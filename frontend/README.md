# Job Copilot — Frontend

Vite + React 18 + TypeScript (strict) + Tailwind + shadcn/ui.

## Lệnh

```bash
npm ci
npm run dev        # http://localhost:5173, proxy /api -> http://localhost:8000
npm run lint
npm run typecheck
npm run test -- --run
npm run build
npx playwright test tests/visual/shell.spec.ts --workers=1
```

Xem `docs/ui-spec.md` ở gốc repo cho design system và đặc tả từng màn hình.
