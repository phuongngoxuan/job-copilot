import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { queryClient } from "@/api/queryClient";
import { AppShell } from "@/components/layout/AppShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme";
import { InboxPage } from "@/pages/InboxPage";
import { InterviewPage } from "@/pages/InterviewPage";
import { JobDetailPage } from "@/pages/JobDetailPage";
import { MarketPage } from "@/pages/MarketPage";
import { MockInterviewPage } from "@/pages/MockInterviewPage";
import { MyProgressPage } from "@/pages/MyProgressPage";
import { SalaryPage } from "@/pages/SalaryPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StoriesPage } from "@/pages/StoriesPage";
import { TodayPage } from "@/pages/TodayPage";
import { TrackerPage } from "@/pages/TrackerPage";

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <TooltipProvider delayDuration={200}>
          <BrowserRouter
            future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
          >
            <Routes>
              <Route element={<AppShell />}>
                <Route index element={<TodayPage />} />
                <Route path="jobs" element={<InboxPage />} />
                <Route path="jobs/:id" element={<JobDetailPage />} />
                <Route path="tracker" element={<TrackerPage />} />
                <Route path="market" element={<MarketPage />} />
                <Route path="salary" element={<SalaryPage />} />
                <Route path="stories" element={<StoriesPage />} />
                <Route path="interview" element={<InterviewPage />} />
                <Route path="mock" element={<MockInterviewPage />} />
                <Route path="me" element={<MyProgressPage />} />
                <Route path="settings" element={<SettingsPage />} />
              </Route>
            </Routes>
          </BrowserRouter>
          <Toaster richColors closeButton position="top-right" />
        </TooltipProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
