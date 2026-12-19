import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Brain,
  CheckCircle2,
  Database,
  Loader2,
  Play,
  Sparkles,
  UploadCloud,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { Badge } from "../components/Badge";
import type { Customer, MemoryComparisonResponse, NavPage } from "../types/api";

const DEMO_PRESETS = [
  {
    customerId: "CUST-1001",
    label: "Sarah Mitchell — CloudSync Pro (Sync Failure)",
    prompt: "My files stopped syncing again. What should I do?",
  },
  {
    customerId: "CUST-1002",
    label: "Marcus Vance — VaultPay Billing (Payment Failure)",
    prompt: "Our renewal payment failed again. Should I just retry it in the billing portal?",
  },
  {
    customerId: "CUST-1003",
    label: "Priya Nair — EdgeStream API (429 Rate Limits)",
    prompt: "We are getting 429 rate-limit errors on /v2/events again in production.",
  },
];

export function DemoCenterPage({
  onSelectCustomer,
  onNavigate,
}: {
  onSelectCustomer: (customerId: string) => void;
  onNavigate: (page: NavPage) => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState("CUST-1001");
  const [query, setQuery] = useState(DEMO_PRESETS[0].prompt);
  const [comparison, setComparison] = useState<MemoryComparisonResponse | null>(null);
  const [comparing, setComparing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .listCustomers()
      .then(setCustomers)
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load customers"));
  }, []);

  const runComparison = async (overrideCustomerId?: string, overrideQuery?: string) => {
    const targetCustomerId = overrideCustomerId ?? customerId;
    const targetQuery = (overrideQuery ?? query).trim();
    if (!targetCustomerId) {
      setError("Please select a customer before running a comparison.");
      return;
    }
    if (!targetQuery) {
      setError("Please enter a support prompt to compare.");
      return;
    }
    setComparing(true);
    setError(null);
    try {
      const res = await api.compareMemory({ customer_id: targetCustomerId, message: targetQuery });
      setComparison(res);
    } catch (e) {
      setComparison(null);
      setError(e instanceof Error ? e.message : "Failed to run comparison");
    } finally {
      setComparing(false);
    }
  };

  const handleSyncDemo = async () => {
    setSyncing(true);
    setSyncResult(null);
    setError(null);
    try {
      const res = await api.syncDemoToHindsight();
      setSyncResult(
        `Synced ${res.synced_banks} customer bank(s), retained ${res.retained_facts} fact(s). Degraded customers: ${res.degraded_customers}.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sync failed");
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">
            Hackathon Demo Center — Memory vs No Memory
          </h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Compare stateless replies with RecallDesk memory. Settings shows whether memory uses Hindsight or SQLite fallback; guided records are synthetic sample data.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleSyncDemo()}
          disabled={syncing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3.5 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
        >
          {syncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UploadCloud className="h-3.5 w-3.5" />}
          Sync Demo Dataset to Hindsight
        </button>
      </div>

      {syncResult && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {syncResult}
        </div>
      )}
      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Guided 60-Second Demo Flow */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-100">Guided 60-Second Judge Walkthrough</h2>
          <Badge variant="violet">Recommended Scenario: Liam Chen (sample data)</Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-4 text-xs">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="font-semibold text-indigo-300">1. First Demo Interaction</div>
            <p className="mt-1 text-slate-400">
              Start a new conversation for Liam Chen (CUST-1006). Ask: &quot;We are seeing duplicate conflict files under /Footage/2026. What should I check?&quot;
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCustomer("CUST-1006");
                onNavigate("support");
              }}
              className="mt-2 inline-flex items-center gap-1 text-indigo-400 hover:underline"
            >
              Open First Interaction <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="font-semibold text-indigo-300">2. Record the Failed Step</div>
            <p className="mt-1 text-slate-400">
              Record &quot;Checked whether one affected file was queued in the sync client&quot; as Failed. SQLite saves it even when Hindsight is unconfigured.
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCustomer("CUST-1006");
                onNavigate("support");
              }}
              className="mt-2 inline-flex items-center gap-1 text-indigo-400 hover:underline"
            >
              Open Outcome Tracker <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="font-semibold text-indigo-300">3. Recall in a New Conversation</div>
            <p className="mt-1 text-slate-400">
              Open a new conversation for Liam and repeat the prompt. RecallDesk reads the failure from SQLite and avoids recommending it again.
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCustomer("CUST-1006");
                onNavigate("support");
              }}
              className="mt-2 inline-flex items-center gap-1 text-indigo-400 hover:underline"
            >
              Start New Conversation <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3">
            <div className="font-semibold text-indigo-300">4. Verify the Recalled Fix</div>
            <p className="mt-1 text-slate-400">
              After confirming the synthetic fix, record &quot;Enabled advisory file-locking on shared media folders&quot; as Worked. A further conversation should surface it as a verified candidate.
            </p>
            <button
              type="button"
              onClick={() => {
                onSelectCustomer("CUST-1006");
                onNavigate("support");
              }}
              className="mt-2 inline-flex items-center gap-1 text-emerald-400 hover:underline"
            >
              Verify Fix in Support <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Comparison Input */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-3">
        <div className="flex flex-wrap gap-2">
          {DEMO_PRESETS.map((p) => (
            <button
              key={p.customerId}
              type="button"
              onClick={() => {
                setCustomerId(p.customerId);
                setQuery(p.prompt);
                setComparison(null);
                setError(null);
              }}
              className={`rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                customerId === p.customerId
                  ? "border-indigo-500/50 bg-indigo-600/20 text-indigo-200"
                  : "border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row">
          <select
            aria-label="Comparison customer"
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setComparison(null);
              setError(null);
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 sm:w-64"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.product})
              </option>
            ))}
          </select>
          <input
            aria-label="Comparison support prompt"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Enter customer support message to compare..."
            className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
          />
          <button
            type="button"
            onClick={() => void runComparison()}
            disabled={comparing || !customerId || !query.trim()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
          >
            {comparing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
            Compare Responses
          </button>
        </div>
      </div>

      {/* Comparison Results */}
      {comparing && (
        <div className="flex items-center gap-2 rounded-xl border border-indigo-500/30 bg-indigo-500/10 px-4 py-3 text-xs text-indigo-200">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-400" />
          Running side-by-side stateless and memory-enabled comparison...
        </div>
      )}
      {comparison && (
        <div className="space-y-4">
          {comparison.hindsight_degraded && (
            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong>Hindsight operation degraded:</strong> {comparison.degraded_reason} Any successful Hindsight recall remains shown below; SQLite troubleshooting outcomes are also used.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* A. Stateless */}
            <div className="rounded-xl border border-rose-500/30 bg-[#0e1525] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-rose-300">
                  A. Stateless AI (No Memory)
                </span>
                <Badge variant="danger">0 Memories Used</Badge>
              </div>
              <p className="text-xs text-slate-400">
                Forgets prior complaints, repeats failed troubleshooting steps, ignores preferences.
              </p>
              <div className="whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-900/70 p-4 text-xs leading-relaxed text-slate-300">
                {comparison.stateless_response}
              </div>
            </div>

            {/* B. RecallDesk Memory Mode */}
            <div className="rounded-xl border border-emerald-500/35 bg-[#0e1525] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-emerald-300">
                  <Brain className="h-4 w-4" />
                  B. RecallDesk AI ({comparison.hindsight_degraded ? (comparison.highlights.hindsight_memories_used > 0 ? "Mixed Memory (degraded)" : "SQLite Memory Fallback") : "Hindsight Recall Available"})
                </span>
                <Badge variant={comparison.hindsight_degraded ? "warning" : "success"}>
                  {comparison.highlights.hindsight_memories_used} Hindsight Memories · {comparison.llm_mode}
                </Badge>
              </div>
              <p className="text-xs text-slate-400">
                {"SQLite troubleshooting outcomes are always consulted; any Hindsight recall is counted and shown separately."}
              </p>
              <div className="whitespace-pre-wrap rounded-lg border border-emerald-500/20 bg-slate-900/70 p-4 text-xs leading-relaxed text-slate-100">
                {comparison.memory_enabled_response}
              </div>
            </div>
          </div>

          {/* Highlights Breakdown */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs">
            <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-rose-300">
                <XCircle className="h-4 w-4" />
                Avoided Repeated Troubleshooting
              </div>
              {comparison.highlights.avoided_repeated_troubleshooting.length === 0 ? (
                <p className="text-slate-500">None flagged for this query.</p>
              ) : (
                <ul className="space-y-1 text-slate-300">
                  {comparison.highlights.avoided_repeated_troubleshooting.map((s) => (
                    <li key={s}>• {s}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Personalized Recommendations
              </div>
              <ul className="space-y-1 text-slate-300">
                {comparison.highlights.personalized_recommendations.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4">
              <div className="mb-2 flex items-center gap-1.5 font-semibold text-indigo-300">
                <Database className="h-4 w-4" />
                Remembered Context & Past Issues
              </div>
              <ul className="space-y-1 text-slate-300">
                {comparison.highlights.referenced_past_issues.map((s) => (
                  <li key={s}>• {s}</li>
                ))}
                {comparison.highlights.remembered_context.slice(0, 2).map((s, idx) => (
                  <li key={idx} className="text-indigo-200">
                    • {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {comparison.hindsight_reflection && (
            <div className="rounded-xl border border-violet-500/30 bg-violet-950/20 p-4 text-xs">
              <div className="mb-1 flex items-center gap-1.5 font-semibold text-violet-300">
                <Sparkles className="h-4 w-4" />
                Hindsight Reflect Output Used
              </div>
              <p className="text-violet-100">{comparison.hindsight_reflection}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
