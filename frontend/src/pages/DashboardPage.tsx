import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  FolderOpen,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Ticket as TicketIcon,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { api } from "../api/client";
import type { DashboardAnalytics, NavPage, SystemHealth } from "../types/api";

const CHART_COLORS = ["#6366f1", "#8b5cf6", "#38bdf8", "#10b981", "#f59e0b", "#f43f5e"];

export function DashboardPage({
  health,
  onNavigate,
}: {
  health: SystemHealth | null;
  onNavigate: (page: NavPage) => void;
}) {
  const [data, setData] = useState<DashboardAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getDashboardAnalytics();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load dashboard analytics");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 animate-pulse rounded-lg bg-slate-800/70" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-6 text-rose-200">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-semibold">Unable to load dashboard metrics</h3>
            <p className="mt-1 text-sm text-rose-300/80">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-lg bg-rose-500/20 px-3 py-2 text-xs font-medium hover:bg-rose-500/30"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!data) return null;

  const kpis = [
    {
      label: "Total Customers",
      value: data.total_customers,
      sub: "Isolated Hindsight banks",
      icon: Users,
      accent: "text-blue-400 bg-blue-500/10",
    },
    {
      label: "Total Support Tickets",
      value: data.total_tickets,
      sub: `${data.in_progress_tickets} in progress`,
      icon: TicketIcon,
      accent: "text-indigo-400 bg-indigo-500/10",
    },
    {
      label: "Open Tickets",
      value: data.open_tickets,
      sub: "Awaiting resolution",
      icon: FolderOpen,
      accent: "text-amber-400 bg-amber-500/10",
    },
    {
      label: "Resolved Tickets",
      value: data.resolved_tickets,
      sub: `${data.successful_resolutions_count} verified fixes`,
      icon: CheckCircle2,
      accent: "text-emerald-400 bg-emerald-500/10",
    },
    {
      label: "Recurring Issues",
      value: data.recurring_issues_count,
      sub: "Flagged across history",
      icon: AlertTriangle,
      accent: "text-orange-400 bg-orange-500/10",
    },
    {
      label: "Escalated Tickets",
      value: data.escalated_tickets,
      sub: "Priority Tier-2 queue",
      icon: ShieldAlert,
      accent: "text-rose-400 bg-rose-500/10",
    },
    {
      label: "AI Resolution Rate",
      value: `${data.ai_resolution_rate}%`,
      sub: "Of resolved tickets by AI",
      icon: Sparkles,
      accent: "text-violet-400 bg-violet-500/10",
    },
    {
      label: "Memory Interactions",
      value: data.memory_powered_interactions,
      sub: `${data.failed_attempts_count} failed steps blocked`,
      icon: Brain,
      accent: "text-cyan-400 bg-cyan-500/10",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-100">
            Support Operations Dashboard
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Live metrics derived from SQLite ticket records, troubleshooting outcomes, and saved memory provenance. Seeded sample records are included.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate("demo")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            <Brain className="h-3.5 w-3.5" />
            Launch 60s Memory Demo
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {health && health.hindsight_status !== "connected" && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <span className="font-semibold">Hindsight Degraded Mode:</span> {health.hindsight_detail} Configure{" "}
            <code className="rounded bg-amber-950/60 px-1 py-0.5 font-mono">HINDSIGHT_API_KEY</code> or run local Hindsight on{" "}
            <code className="rounded bg-amber-950/60 px-1 py-0.5 font-mono">http://localhost:8888</code> in Settings.
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 transition-colors hover:border-slate-700"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-400">{kpi.label}</span>
                <div className={`rounded-lg p-2 ${kpi.accent}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-2.5 text-2xl font-semibold tracking-tight text-slate-100">
                {kpi.value}
              </div>
              <div className="mt-1 text-xs text-slate-500">{kpi.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Ticket Volume Over Time</h2>
          <p className="mb-4 text-xs text-slate-400">Created vs resolved tickets by date</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.ticket_volume_over_time}>
                <defs>
                  <linearGradient id="ticketsGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="resolvedGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Area type="monotone" dataKey="tickets" stroke="#6366f1" fill="url(#ticketsGrad)" name="Total Tickets" />
                <Area type="monotone" dataKey="resolved" stroke="#10b981" fill="url(#resolvedGrad)" name="Resolved" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Issue Category Distribution</h2>
          <p className="mb-4 text-xs text-slate-400">Tickets grouped by classified domain</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.issue_category_distribution} layout="vertical" margin={{ left: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis type="number" stroke="#64748b" fontSize={11} allowDecimals={false} />
                <YAxis dataKey="category" type="category" stroke="#94a3b8" fontSize={11} width={130} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="count" radius={[0, 6, 6, 0]} name="Tickets">
                  {data.issue_category_distribution.map((_, idx) => (
                    <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Resolution Outcome Tracking</h2>
          <p className="mb-4 text-xs text-slate-400">Verified fixes vs failed attempts</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.resolution_outcome_breakdown}
                  dataKey="count"
                  nameKey="outcome"
                  cx="50%"
                  cy="50%"
                  innerRadius={45}
                  outerRadius={75}
                  paddingAngle={4}
                >
                  <Cell fill="#10b981" />
                  <Cell fill="#f43f5e" />
                  <Cell fill="#f59e0b" />
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-slate-400">
            {data.resolution_outcome_breakdown.map((item, idx) => (
              <span key={item.outcome} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: ["#10b981", "#f43f5e", "#f59e0b"][idx] }}
                />
                {item.outcome}: {item.count}
              </span>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Customer Sentiment Distribution</h2>
          <p className="mb-4 text-xs text-slate-400">Current sentiment posture across accounts</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.sentiment_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="sentiment" stroke="#94a3b8" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="customers" radius={[6, 6, 0, 0]} name="Customers">
                  <Cell fill="#10b981" />
                  <Cell fill="#64748b" />
                  <Cell fill="#f59e0b" />
                  <Cell fill="#f43f5e" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
          <h2 className="text-sm font-semibold text-slate-100">Recurring Complaint Trends</h2>
          <p className="mb-4 text-xs text-slate-400">Repeat incidents vs total daily volume</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.recurring_complaint_trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: "#0f172a",
                    borderColor: "#334155",
                    borderRadius: "8px",
                    fontSize: "12px",
                  }}
                />
                <Bar dataKey="total" fill="#334155" radius={[4, 4, 0, 0]} name="Total" />
                <Bar dataKey="recurring" fill="#8b5cf6" radius={[4, 4, 0, 0]} name="Recurring" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
