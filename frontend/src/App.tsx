import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { queryClient } from "@/api/queryClient";
import { AppShell } from "@/components/layout/AppShell";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/lib/theme";
import { InboxPage } from "@/pages/Inbox";
import { InterviewPage } from "@/pages/Interview";
import { MarketPage } from "@/pages/Market";
import { MockInterviewPage } from "@/pages/MockInterview";
import { MyProgressPage } from "@/pages/MyProgress";
import { SalaryPage } from "@/pages/Salary";
import { SettingsPage } from "@/pages/Settings";
import { StoriesPage } from "@/pages/Stories";
import { TodayPage } from "@/pages/Today";
import { TrackerPage } from "@/pages/Tracker";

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
