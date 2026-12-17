import {
  Activity,
  Brain,
  Database,
  LayoutDashboard,
  Lightbulb,
  Menu,
  MessageSquareText,
  PlayCircle,
  Settings,
  Ticket as TicketIcon,
  Users,
  X,
} from "lucide-react";
import type { NavPage, SystemHealth } from "../types/api";

interface SidebarProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  health: SystemHealth | null;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard; badge?: string }> = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "support", label: "AI Support", icon: MessageSquareText },
  { id: "customers", label: "Customers", icon: Users },
  { id: "tickets", label: "Tickets", icon: TicketIcon },
  { id: "memory", label: "Memory Explorer", icon: Brain, badge: "Hindsight" },
  { id: "insights", label: "AI Insights", icon: Lightbulb },
  { id: "demo", label: "Demo Center", icon: PlayCircle, badge: "60s" },
  { id: "settings", label: "Settings", icon: Settings },
];

export function Sidebar({
  activePage,
  onNavigate,
  health,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const hsConnected = health?.hindsight_status === "connected";
  const groqConnected = health?.groq_status === "connected";

  const content = (
    <aside className="flex h-full w-64 flex-col border-r border-slate-800/80 bg-[#0c1220]">
      <div className="flex items-center justify-between border-b border-slate-800/80 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 ring-1 ring-indigo-500/40">
            <Brain className="h-5 w-5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight text-slate-100">
              RecallDesk AI
            </div>
            <div className="text-[11px] text-slate-400">Support That Never Forgets</div>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200 lg:hidden"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary Navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                active
                  ? "bg-indigo-600/15 text-indigo-300 ring-1 ring-indigo-500/30"
                  : "text-slate-400 hover:bg-slate-800/60 hover:text-slate-200"
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? "text-indigo-400" : "text-slate-500"}`} />
                {item.label}
              </span>
              {item.badge && (
                <span className="rounded-md bg-violet-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300 ring-1 ring-violet-500/25">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-800/80 p-3.5 text-xs">
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 space-y-2">
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Database className="h-3.5 w-3.5 text-indigo-400" />
              Hindsight Memory
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                hsConnected ? "text-emerald-400" : "text-amber-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  hsConnected ? "bg-emerald-400" : "bg-amber-400"
                }`}
              />
              {health ? (hsConnected ? "Live" : health.hindsight_status) : "..."}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Activity className="h-3.5 w-3.5 text-violet-400" />
              Groq LLM
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                groqConnected ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  groqConnected ? "bg-emerald-400" : "bg-slate-500"
                }`}
              />
              {health ? (groqConnected ? "Live" : health.groq_status === "unconfigured" ? "Fallback" : health.groq_status) : "..."}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-400">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Activity className="h-3.5 w-3.5 text-cyan-400" />
              Band AI
            </span>
            <span
              className={`inline-flex items-center gap-1 font-medium ${
                health?.band_status === "connected" ? "text-emerald-400" : "text-slate-400"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  health?.band_status === "connected" ? "bg-emerald-400" : "bg-slate-500"
                }`}
              />
              {health ? (health.band_status === "connected" ? "Live" : health.band_status || "unconfigured") : "..."}
            </span>
          </div>
        </div>
      </div>
    </aside>
  );

  return (
    <>
      <div className="hidden lg:block lg:shrink-0">{content}</div>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 h-full">{content}</div>
        </div>
      )}
    </>
  );
}

export function MobileTopBar({
  title,
  onOpenMenu,
}: {
  title: string;
  onOpenMenu: () => void;
}) {
  return (
    <header className="flex items-center justify-between border-b border-slate-800/80 bg-[#0c1220] px-4 py-3 lg:hidden">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onOpenMenu}
          className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800"
          aria-label="Open menu"
        >
          <Menu className="h-5 w-5" />
        </button>
        <span className="text-sm font-semibold text-slate-100">{title}</span>
      </div>
      <span className="text-xs font-medium text-indigo-400">RecallDesk AI</span>
    </header>
  );
}
