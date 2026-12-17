import { useEffect, useState } from "react";
import { ArrowRight, Lightbulb, RefreshCw } from "lucide-react";
import { api } from "../api/client";
import { Badge } from "../components/Badge";
import type { InsightItem, NavPage } from "../types/api";

export function InsightsPage({
  onSelectCustomer,
  onNavigate,
}: {
  onSelectCustomer: (customerId: string) => void;
  onNavigate: (page: NavPage) => void;
}) {
  const [insights, setInsights] = useState<InsightItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setInsights(await api.getInsights());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load insights");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">AI Support Insights</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Evidence-backed operational patterns derived from customer history, recurring issues, and verified resolutions.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Recompute Insights
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-4 text-xs text-rose-200">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-slate-800 bg-slate-900/50" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {insights.map((ins) => {
            const badgeVar =
              ins.severity === "critical"
                ? "danger"
                : ins.severity === "warning"
                ? "warning"
                : ins.severity === "positive"
                ? "success"
                : "info";

            return (
              <div
                key={ins.id}
                className="flex flex-col justify-between rounded-xl border border-slate-800/80 bg-[#0e1525] p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Lightbulb className="h-4 w-4 text-violet-400" />
                      <h2 className="text-sm font-semibold text-slate-100">{ins.title}</h2>
                    </div>
                    <Badge variant={badgeVar}>{ins.category}</Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-300">{ins.summary}</p>
                  <div className="mt-3 rounded-lg border border-slate-800 bg-slate-900/60 p-3">
                    <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                      Supporting Records
                    </div>
                    <ul className="space-y-1 text-xs text-slate-300">
                      {ins.evidence.map((ev, idx) => (
                        <li key={idx}>• {ev}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                {ins.customer_ids.length > 0 && (
                  <div className="mt-4 flex flex-wrap items-center gap-2 pt-2">
                    <span className="text-[11px] text-slate-500">Jump to customer:</span>
                    {ins.customer_ids.slice(0, 3).map((cid) => (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => {
                          onSelectCustomer(cid);
                          onNavigate("memory");
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-indigo-500/30 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-500/20"
                      >
                        {cid}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
