import { useCallback, useEffect, useState } from "react";
import { api } from "./api/client";
import { MobileTopBar, Sidebar } from "./components/Sidebar";
import { CustomersPage } from "./pages/CustomersPage";
import { DashboardPage } from "./pages/DashboardPage";
import { DemoCenterPage } from "./pages/DemoCenterPage";
import { InsightsPage } from "./pages/InsightsPage";
import { MemoryExplorerPage } from "./pages/MemoryExplorerPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SupportWorkspacePage } from "./pages/SupportWorkspacePage";
import { TicketsPage } from "./pages/TicketsPage";
import type { NavPage, SystemHealth } from "./types/api";

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: "Dashboard",
  support: "AI Support Workspace",
  customers: "Customer Profiles",
  tickets: "Ticket Management",
  memory: "Memory Explorer",
  insights: "AI Insights",
  demo: "Demo Center",
  settings: "Settings & Health",
};

export function App() {
  const [activePage, setActivePage] = useState<NavPage>("dashboard");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>("CUST-1001");
  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  const refreshHealth = useCallback(async () => {
    try {
      setHealth(await api.getHealth());
    } catch {
      setHealth(null);
    }
  }, []);

  useEffect(() => {
    void refreshHealth();
  }, [refreshHealth]);

  return (
    <div className="flex min-h-screen bg-[#090d16] text-slate-100">
      <Sidebar
        activePage={activePage}
        onNavigate={setActivePage}
        health={health}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar
          title={PAGE_TITLES[activePage]}
          onOpenMenu={() => setMobileOpen(true)}
        />

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-6">
          {activePage === "dashboard" && (
            <DashboardPage health={health} onNavigate={setActivePage} />
          )}
          {activePage === "support" && (
            <SupportWorkspacePage initialCustomerId={selectedCustomerId} />
          )}
          {activePage === "customers" && (
            <CustomersPage
              onSelectForSupport={setSelectedCustomerId}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "tickets" && <TicketsPage />}
          {activePage === "memory" && (
            <MemoryExplorerPage initialCustomerId={selectedCustomerId} />
          )}
          {activePage === "insights" && (
            <InsightsPage
              onSelectCustomer={setSelectedCustomerId}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "demo" && (
            <DemoCenterPage
              onSelectCustomer={setSelectedCustomerId}
              onNavigate={setActivePage}
            />
          )}
          {activePage === "settings" && (
            <SettingsPage health={health} onRefreshHealth={refreshHealth} />
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
