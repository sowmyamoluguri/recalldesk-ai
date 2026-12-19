import { useState } from "react";
import { CheckCircle2, Database, Lock, RefreshCw, Server, ShieldCheck } from "lucide-react";
import { Badge, statusVariant } from "../components/Badge";
import type { SystemHealth } from "../types/api";

export function SettingsPage({
  health,
  onRefreshHealth,
}: {
  health: SystemHealth | null;
  onRefreshHealth: () => Promise<void>;
}) {
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshHealth();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Settings, Health & Privacy</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Verify live Hindsight Cloud/Local connectivity, Groq LLM configuration, and privacy safeguards.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          Re-check Connections
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Database className="h-4 w-4 text-indigo-400" />
              Hindsight Memory
            </span>
            <Badge variant={statusVariant(health?.hindsight_status || "unconfigured")}>
              {health?.hindsight_status || "Checking..."}
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Mode: <span className="font-mono text-slate-200">{health?.hindsight_mode}</span>
          </p>
          <p className="break-all font-mono text-[11px] text-slate-400">{health?.hindsight_url}</p>
          <p className="text-xs text-slate-300">{health?.hindsight_detail}</p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Server className="h-4 w-4 text-violet-400" />
              Groq LLM Service
            </span>
            <Badge variant={statusVariant(health?.groq_status || "unconfigured")}>
              {health?.groq_status || "Checking..."}
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Model: <span className="font-mono text-slate-200">{health?.groq_model}</span>
          </p>
          <p className="text-xs text-slate-300">
            {health?.groq_detail ||
              (health?.groq_status === "connected"
                ? "Live Groq completions enabled with prompt-injection boundary wrappers."
                : "GROQ_API_KEY not configured — deterministic fallback templates active for offline testing.")}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Server className="h-4 w-4 text-cyan-400" />
              Band AI Rooms
            </span>
            <Badge variant={statusVariant(health?.band_status || "unconfigured")}>
              {health?.band_status || "unconfigured"}
            </Badge>
          </div>
          <p className="text-xs text-slate-400">Band REST escalation (event and task delivery)</p>
          <p className="text-xs text-slate-300">
            {health?.band_detail ||
              "BAND_API_KEY not configured — awaiting Band AI credentials; escalations persist locally."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              SQLite Database
            </span>
            <Badge variant={statusVariant(health?.database || "error")}>
              {health?.database || "Checking..."}
            </Badge>
          </div>
          <p className="text-xs text-slate-400">
            Environment: <span className="font-mono text-slate-200">{health?.app_env}</span>
          </p>
          <p className="text-xs text-slate-300">
            Stores structured customer profiles, tickets, conversations, troubleshooting outcomes, and memory audit logs.
          </p>
        </div>
      </div>

      {/* Security & Privacy Notice */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-emerald-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Privacy, Secret Redaction & Memory Isolation Architecture
          </h2>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-xs text-slate-300">
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Lock className="h-3.5 w-3.5 text-indigo-400" />
              Pre-Retention Secret Redaction
            </div>
            <p className="text-slate-400">
              Before any text is sent to <code className="font-mono text-slate-200">Hindsight.aretain()</code>,
              RecallDesk strips payment card numbers, Bearer/API tokens, JWTs, passwords, and SSNs so credentials
              are never persisted in long-term memory.
            </p>
          </div>
          <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold text-slate-100">
              <Database className="h-3.5 w-3.5 text-violet-400" />
              Strict Per-Customer Bank Isolation
            </div>
            <p className="text-slate-400">
              Every customer maps to a dedicated Hindsight <code className="font-mono text-slate-200">bank_id</code>{" "}
              (<code className="font-mono text-slate-200">recalldesk_cust_&lt;id&gt;</code>). Queries never cross
              bank boundaries, and banks can be wiped on demand in Memory Explorer.
            </p>
          </div>
        </div>
      </div>

      {/* Environment Variable Reference */}
      <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5 text-xs space-y-2">
        <h3 className="font-semibold text-slate-100">Backend Environment Configuration (.env)</h3>
        <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-950 p-3.5 font-mono text-[11px] text-slate-300">
{`APP_NAME=RecallDesk AI
GROQ_API_KEY=
GROQ_MODEL=openai/gpt-oss-120b
GROQ_TIMEOUT_SECONDS=12
HINDSIGHT_API_URL=https://api.hindsight.ai   # or http://localhost:8888 for local Hindsight
HINDSIGHT_API_KEY=                                  # required for Hindsight Cloud
HINDSIGHT_MEMORY_BANK_PREFIX=recalldesk_cust_
HINDSIGHT_TIMEOUT_SECONDS=10
BAND_API_URL=https://app.band.ai
BAND_API_KEY=                                          # optional: enables Tier-2 Band AI room escalations
BAND_ESCALATION_CHAT_ID=                               # optional: target Band room ID
BAND_TIMEOUT_SECONDS=15
CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173
# Leave DATABASE_URL unset to use backend/recalldesk.db`}
        </pre>
      </div>
    </div>
  );
}
