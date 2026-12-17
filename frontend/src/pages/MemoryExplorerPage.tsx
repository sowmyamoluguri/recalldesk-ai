import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  Clock,
  Database,
  Loader2,
  PlusCircle,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { api } from "../api/client";
import { Badge, formatShortDate, statusVariant } from "../components/Badge";
import type {
  Customer,
  MemoryEventLog,
  MemoryRecallResponse,
  MemoryReflectResponse,
  MemoryRetainResponse,
  MemoryTimelineEvent,
  RecalledMemoryItem,
} from "../types/api";

export function MemoryExplorerPage({
  initialCustomerId,
}: {
  initialCustomerId?: string | null;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerId, setCustomerId] = useState(initialCustomerId || "");
  const [recallQuery, setRecallQuery] = useState("sync failure troubleshooting steps and what worked");
  const [budget, setBudget] = useState<"low" | "mid" | "high">("mid");
  const [recallResp, setRecallResp] = useState<MemoryRecallResponse | null>(null);
  const [reflectResp, setReflectResp] = useState<MemoryReflectResponse | null>(null);
  const [retainText, setRetainText] = useState("");
  const [retainResp, setRetainResp] = useState<MemoryRetainResponse | null>(null);
  const [bankItems, setBankItems] = useState<RecalledMemoryItem[]>([]);
  const [bankSearch, setBankSearch] = useState("");
  const [bankDegraded, setBankDegraded] = useState(false);
  const [bankDegradedReason, setBankDegradedReason] = useState<string | null>(null);
  const [timeline, setTimeline] = useState<MemoryTimelineEvent[]>([]);
  const [logs, setLogs] = useState<MemoryEventLog[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loadingView, setLoadingView] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    api
      .listCustomers()
      .then((list) => {
        setCustomers(list);
        if (initialCustomerId && list.some((c) => c.id === initialCustomerId)) {
          setCustomerId(initialCustomerId);
        } else if (!customerId && list.length > 0) {
          setCustomerId(list[0].id);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load customers"));
  }, [initialCustomerId]);

  const loadCustomerMemoryView = async (cid: string, preserveError = false, searchOverride?: string) => {
    if (!cid) return;
    setLoadingView(true);
    if (!preserveError) setError(null);
    const activeSearch = (searchOverride ?? bankSearch).trim() || undefined;
    try {
      const [bank, tl, opLogs] = await Promise.all([
        api.getBankMemories(cid, activeSearch),
        api.getCustomerTimeline(cid),
        api.getMemoryLogs(cid),
      ]);
      setBankItems(bank.items);
      setBankDegraded(bank.degraded);
      setBankDegradedReason(bank.degraded_reason || null);
      setTimeline(tl);
      setLogs(opLogs);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load memory explorer data");
    } finally {
      setLoadingView(false);
    }
  };

  useEffect(() => {
    if (customerId) void loadCustomerMemoryView(customerId, false, "");
  }, [customerId]);

  const selectedCustomer = customers.find((c) => c.id === customerId) || null;

  const handleRecall = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !recallQuery.trim()) return;
    setBusy("recall");
    setError(null);
    try {
      const res = await api.recallMemory({ customer_id: customerId, query: recallQuery, budget });
      setRecallResp(res);
      await loadCustomerMemoryView(customerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recall failed");
    } finally {
      setBusy(null);
    }
  };

  const handleReflect = async () => {
    if (!customerId || !recallQuery.trim()) return;
    setBusy("reflect");
    setError(null);
    try {
      const res = await api.reflectMemory({ customer_id: customerId, query: recallQuery, budget });
      setReflectResp(res);
      await loadCustomerMemoryView(customerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reflect failed");
    } finally {
      setBusy(null);
    }
  };

  const handleRetain = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customerId || !retainText.trim()) return;
    setBusy("retain");
    setError(null);
    try {
      const res = await api.retainMemory({
        customer_id: customerId,
        content: retainText,
        context: "manual_agent_note",
        tags: ["agent_note"],
      });
      setRetainResp(res);
      setRetainText("");
      await loadCustomerMemoryView(customerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Retain failed");
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmDeleteBank = async () => {
    if (!customerId) return;
    setBusy("delete");
    setError(null);
    setPrivacyNotice(null);
    try {
      const res = await api.deleteBankMemories(customerId);
      setConfirmResetOpen(false);
      if (!res.deleted) {
        setError(res.detail || `Unable to delete Hindsight bank ${res.bank_id}.`);
        await loadCustomerMemoryView(customerId, true);
        return;
      }
      setRecallResp(null);
      setReflectResp(null);
      setRetainResp(null);
      setPrivacyNotice(
        `Successfully reset Hindsight bank ${res.bank_id} for ${selectedCustomer?.name || customerId}: ${res.detail}`
      );
      await loadCustomerMemoryView(customerId);
    } catch (err) {
      setConfirmResetOpen(false);
      setError(err instanceof Error ? err.message : "Delete bank failed");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Hindsight Memory Explorer</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Inspect isolated per-customer Hindsight memory banks, execute live recall/reflect queries, and trace timelines.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Select customer memory bank"
            value={customerId}
            onChange={(e) => {
              setCustomerId(e.target.value);
              setBankSearch("");
              setRecallResp(null);
              setReflectResp(null);
              setRetainResp(null);
              setPrivacyNotice(null);
              setError(null);
            }}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
          >
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.hindsight_bank_id})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            disabled={!customerId || busy === "delete"}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-50"
          >
            {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
            Reset Bank
          </button>
        </div>
      </div>

      {confirmResetOpen && selectedCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-bank-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-xl border border-rose-500/40 bg-[#0e1525] p-5 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="rounded-lg bg-rose-500/15 p-2 text-rose-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div>
                <h2 id="reset-bank-dialog-title" className="text-sm font-semibold text-slate-100">
                  Confirm Hindsight Bank Reset
                </h2>
                <p className="mt-1 text-xs text-slate-300">
                  This will permanently delete all Hindsight long-term memories stored for{" "}
                  <strong className="text-slate-100">{selectedCustomer.name}</strong> ({selectedCustomer.id}).
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-xs space-y-1">
              <div className="text-slate-400">
                Customer: <span className="font-medium text-slate-200">{selectedCustomer.name}</span>
              </div>
              <div className="text-slate-400">
                Hindsight Bank ID:{" "}
                <code className="font-mono text-rose-300">{selectedCustomer.hindsight_bank_id}</code>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                disabled={busy === "delete"}
                className="rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteBank()}
                disabled={busy === "delete"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-rose-500 disabled:opacity-50"
              >
                {busy === "delete" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Confirm Reset Bank
              </button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}
      {privacyNotice && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-200">
          {privacyNotice}
        </div>
      )}

      {bankDegraded && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div>
            <strong>Hindsight Connection Degraded:</strong> {bankDegradedReason} Below, Hindsight bank
            results are clearly separated from local verified ticket/troubleshooting records so nothing is fabricated.
          </div>
        </div>
      )}

      {/* Recall & Reflect Runner */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
              <Search className="h-4 w-4 text-indigo-400" />
              Hindsight Recall & Reflect Runner
            </h2>
            {selectedCustomer && (
              <span className="font-mono text-[11px] text-indigo-300">
                {selectedCustomer.hindsight_bank_id}
              </span>
            )}
          </div>

          <form onSubmit={(e) => void handleRecall(e)} className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              <input
                type="text"
                value={recallQuery}
                onChange={(e) => setRecallQuery(e.target.value)}
                placeholder="Query customer memory (e.g. previous failed steps or preferences)..."
                className="min-w-[220px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100"
              />
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value as "low" | "mid" | "high")}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-200"
              >
                <option value="low">Budget: low</option>
                <option value="mid">Budget: mid</option>
                <option value="high">Budget: high</option>
              </select>
            </div>
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {busy === "recall" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Database className="h-3.5 w-3.5" />}
                Retrieve Memories (Recall)
              </button>
              <button
                type="button"
                onClick={() => void handleReflect()}
                disabled={busy !== null}
                className="inline-flex items-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3.5 py-2 text-xs font-medium text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
              >
                {busy === "reflect" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Synthesize Insight (Reflect)
              </button>
            </div>
          </form>

          {recallResp && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-200">
                  Recall Results ({recallResp.results.length})
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant={recallResp.degraded ? "warning" : "success"}>
                    Source: {recallResp.source}
                  </Badge>
                  <span className="text-[11px] text-slate-400">{recallResp.latency_ms}ms</span>
                </div>
              </div>
              {recallResp.degraded ? (
                <p className="text-amber-300">{recallResp.degraded_reason}</p>
              ) : recallResp.results.length === 0 ? (
                <p className="text-slate-400">No matching memories found in Hindsight bank yet.</p>
              ) : (
                <ul className="space-y-2">
                  {recallResp.results.map((item, idx) => (
                    <li key={idx} className="rounded-lg border border-slate-800 bg-slate-950/60 p-2.5">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <Badge variant="violet">{item.memory_type}</Badge>
                        {item.relevance != null && (
                          <span className="font-mono text-emerald-400">score: {item.relevance}</span>
                        )}
                      </div>
                      <p className="mt-1.5 text-slate-200">{item.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {reflectResp && (
            <div className="rounded-lg border border-violet-500/30 bg-violet-950/20 p-3.5 text-xs space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-violet-200">Hindsight Reflection Reasoning</span>
                <Badge variant={reflectResp.degraded ? "warning" : "violet"}>
                  {reflectResp.source} · {reflectResp.latency_ms}ms
                </Badge>
              </div>
              {reflectResp.degraded ? (
                <p className="text-amber-300">{reflectResp.degraded_reason}</p>
              ) : (
                <>
                  <p className="whitespace-pre-wrap text-slate-200">{reflectResp.reflection_text}</p>
                  {reflectResp.based_on.length > 0 && (
                    <div className="pt-1 text-[11px] text-violet-300/80">
                      Based on {reflectResp.based_on.length} fact(s): {reflectResp.based_on.slice(0, 2).join(" | ")}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Manual Retain + Secret Redaction */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 lg:col-span-5 space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-100">
            <PlusCircle className="h-4 w-4 text-emerald-400" />
            Retain New Fact (With Secret Redaction)
          </h2>
          <p className="text-xs text-slate-400">
            Stores durable customer facts into Hindsight. Payment cards, passwords, and tokens are automatically redacted before retention.
          </p>
          <form onSubmit={(e) => void handleRetain(e)} className="space-y-2.5">
            <textarea
              rows={3}
              value={retainText}
              onChange={(e) => setRetainText(e.target.value)}
              placeholder="e.g. Customer prefers email follow-up and uses macOS M3 with VPN split tunneling."
              className="w-full rounded-lg border border-slate-700 bg-slate-900 p-2.5 text-xs text-slate-100"
            />
            <button
              type="submit"
              disabled={busy !== null || !retainText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              <Brain className="h-3.5 w-3.5" />
              Retain to Hindsight Bank
            </button>
          </form>

          {retainResp && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <Badge variant={retainResp.retained ? "success" : "warning"}>
                  {retainResp.retained ? "Retained in Hindsight" : "Degraded (Not Retained)"}
                </Badge>
                <span className="text-[11px] text-slate-400">{retainResp.latency_ms}ms</span>
              </div>
              <p className="text-slate-300">Sanitized: {retainResp.sanitized_content}</p>
              {retainResp.redacted_fields.length > 0 && (
                <p className="text-emerald-400">
                  Redacted sensitive fields: {retainResp.redacted_fields.join(", ")}
                </p>
              )}
              {retainResp.degraded_reason && (
                <p className="text-amber-300">{retainResp.degraded_reason}</p>
              )}
            </div>
          )}

          {/* Direct Hindsight Bank Units */}
          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Hindsight Bank Units ({bankItems.length})
              </span>
              <Badge variant={bankDegraded ? "warning" : "info"}>
                {bankDegraded ? "Unavailable" : "Live Bank"}
              </Badge>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (customerId) void loadCustomerMemoryView(customerId, false, bankSearch);
              }}
              className="flex gap-1.5"
            >
              <input
                aria-label="Search bank units"
                type="text"
                value={bankSearch}
                onChange={(e) => setBankSearch(e.target.value)}
                placeholder="Filter bank units & timeline..."
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] text-slate-100 placeholder:text-slate-500"
              />
              <button
                type="submit"
                disabled={!customerId || loadingView}
                className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 hover:bg-slate-800 disabled:opacity-50"
              >
                Filter
              </button>
            </form>
            <div className="max-h-44 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
              {loadingView ? (
                <div className="flex items-center gap-2 py-3 text-slate-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-400" />
                  Loading Hindsight bank units...
                </div>
              ) : bankItems.length === 0 ? (
                <p className="text-slate-500">
                  {bankDegraded
                    ? "Connect Hindsight to inspect stored vector/graph units."
                    : "No units stored in this bank yet."}
                </p>
              ) : (
                bankItems.map((b, i) => (
                  <div key={i} className="rounded border border-slate-800 bg-slate-900/50 p-2 text-slate-300">
                    <span className="font-semibold text-indigo-300">[{b.memory_type}]</span> {b.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Feature 2: Customer Memory Timeline + Operation Audit */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 lg:col-span-7">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-100">
            <Clock className="h-4 w-4 text-blue-400" />
            Customer Memory Timeline (Hindsight vs Verified Local Records)
          </h2>
          <div className="max-h-96 space-y-3 overflow-y-auto pr-1">
            {(() => {
              const q = bankSearch.trim().toLowerCase();
              const visibleTimeline = q
                ? timeline.filter(
                    (ev) =>
                      ev.title.toLowerCase().includes(q) ||
                      ev.description.toLowerCase().includes(q) ||
                      ev.category.toLowerCase().includes(q)
                  )
                : timeline;
              if (visibleTimeline.length === 0) {
                return (
                  <p className="text-xs text-slate-500">
                    {q ? `No timeline events match "${bankSearch}".` : "No timeline events recorded yet."}
                  </p>
                );
              }
              return visibleTimeline.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-lg border border-slate-800/80 bg-slate-900/50 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-100">{ev.title}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={ev.source === "hindsight" ? "violet" : "neutral"}>
                        {ev.source === "hindsight" ? "Hindsight Memory" : ev.source}
                      </Badge>
                      <Badge
                        variant={
                          ev.event_type === "resolution"
                            ? "success"
                            : ev.event_type === "failed_attempt" || ev.event_type === "escalation"
                            ? "danger"
                            : "info"
                        }
                      >
                        {ev.category}
                      </Badge>
                    </div>
                  </div>
                  <p className="mt-1.5 text-slate-300">{ev.description}</p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{formatShortDate(ev.date)}</span>
                    {ev.relevance != null && <span>Relevance: {ev.relevance}</span>}
                  </div>
                </div>
              ));
            })()}
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 lg:col-span-5">
          <h2 className="mb-3 text-sm font-semibold text-slate-100">
            Hindsight Operation Audit Log
          </h2>
          <div className="max-h-96 space-y-2 overflow-y-auto pr-1 text-xs">
            {logs.length === 0 ? (
              <p className="text-xs text-slate-500">
                No Hindsight API calls logged for this customer yet. Run Recall, Reflect, or send a support message.
              </p>
            ) : (
              logs.map((l) => (
                <div key={l.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold text-indigo-300 uppercase">
                      {l.operation}
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusVariant(l.status)}>{l.status}</Badge>
                      <span className="text-[11px] text-slate-500">{l.latency_ms}ms</span>
                    </div>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-slate-300">{l.query_or_summary}</p>
                  {l.error_detail && (
                    <p className="mt-1 text-[11px] text-amber-300">{l.error_detail}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
