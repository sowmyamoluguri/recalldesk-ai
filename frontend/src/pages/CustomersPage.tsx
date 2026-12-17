import React, { useEffect, useMemo, useState } from "react";
import {
  Brain,
  Building2,
  Mail,
  MessageSquareText,
  Plus,
  Search,
  Server,
  ShieldAlert,
  UserPlus,
  X,
} from "lucide-react";
import { api } from "../api/client";
import { Badge, formatShortDate, sentimentVariant, statusVariant } from "../components/Badge";
import type {
  Conversation,
  Customer,
  CustomerBrief,
  NavPage,
  Ticket,
  TroubleshootingAttempt,
} from "../types/api";

export function CustomersPage({
  onSelectForSupport,
  onNavigate,
}: {
  onSelectForSupport: (customerId: string) => void;
  onNavigate: (page: NavPage) => void;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string>("");
  const [brief, setBrief] = useState<CustomerBrief | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [attempts, setAttempts] = useState<TroubleshootingAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  // Create customer form state
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newProduct, setNewProduct] = useState("CloudSync Pro");
  const [newTier, setNewTier] = useState("Pro");
  const [newCommPref, setNewCommPref] = useState("Short, direct technical steps");
  const [creating, setCreating] = useState(false);

  const loadCustomers = async (q?: string) => {
    setLoading(true);
    setError(null);
    try {
      const list = await api.listCustomers(q);
      setCustomers(list);
      if (!selectedId && list.length > 0) {
        setSelectedId(list[0].id);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load customers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCustomers();
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    Promise.all([
      api.getCustomerBrief(selectedId),
      api.listTickets({ customer_id: selectedId }),
      api.listConversations(selectedId),
      api.listResolutions(selectedId),
    ])
      .then(([b, t, c, a]) => {
        setBrief(b);
        setTickets(t);
        setConversations(c);
        setAttempts(a);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load customer details"));
  }, [selectedId]);

  const selected = useMemo(
    () => customers.find((c) => c.id === selectedId) || null,
    [customers, selectedId]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.product.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [customers, search]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    try {
      const created = await api.createCustomer({
        name: newName,
        email: newEmail,
        company: newCompany || undefined,
        product: newProduct,
        plan_tier: newTier,
        communication_preference: newCommPref,
        known_preferences: [newCommPref],
        tech_environment: { onboarding: "2026" },
      });
      setShowCreate(false);
      setNewName("");
      setNewEmail("");
      setNewCompany("");
      await loadCustomers();
      setSelectedId(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create customer");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Customers & Memory Profiles</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Directory of customers with isolated Hindsight memory banks, preferences, and ticket history.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <UserPlus className="h-4 w-4" />
          New Customer
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Directory List */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 lg:col-span-4">
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, email, product, ID..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900 py-2 pl-9 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-500">Loading customers...</div>
          ) : (
            <div className="max-h-[620px] space-y-2 overflow-y-auto pr-1">
              {filtered.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`w-full rounded-xl border p-3 text-left transition-colors ${
                    c.id === selectedId
                      ? "border-indigo-500/50 bg-indigo-600/15"
                      : "border-slate-800/80 bg-slate-900/50 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-slate-100">{c.name}</span>
                    <Badge variant={statusVariant(c.status)}>{c.status}</Badge>
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {c.company || c.email} · {c.product}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <Badge variant={sentimentVariant(c.sentiment_label)}>
                      {c.sentiment_label}
                    </Badge>
                    <span className="font-mono text-slate-500">{c.id}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Profile Detail */}
        <div className="space-y-4 lg:col-span-8">
          {!selected ? (
            <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-12 text-center text-sm text-slate-500">
              Select a customer from the directory to inspect their profile and memory bank.
            </div>
          ) : (
            <>
              <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-semibold text-slate-100">{selected.name}</h2>
                      <Badge variant={statusVariant(selected.status)}>{selected.status}</Badge>
                      <Badge variant="violet">{selected.plan_tier}</Badge>
                      {selected.is_demo && <Badge variant="neutral">Demo Identity</Badge>}
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
                      <span className="flex items-center gap-1">
                        <Mail className="h-3.5 w-3.5" /> {selected.email}
                      </span>
                      {selected.company && (
                        <span className="flex items-center gap-1">
                          <Building2 className="h-3.5 w-3.5" /> {selected.company}
                        </span>
                      )}
                      <span className="font-mono text-slate-500">{selected.hindsight_bank_id}</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onSelectForSupport(selected.id);
                        onNavigate("support");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                    >
                      <MessageSquareText className="h-3.5 w-3.5" />
                      Open in AI Support
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectForSupport(selected.id);
                        onNavigate("memory");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800"
                    >
                      <Brain className="h-3.5 w-3.5 text-violet-400" />
                      Memory Explorer
                    </button>
                  </div>
                </div>

                {selected.recurring_issue_count > 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
                    <span>
                      <strong>Recurring Issues Detected:</strong> {selected.recurring_issue_count} repeat
                      incident(s) tracked for {selected.product}.
                    </span>
                  </div>
                )}

                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
                    <div className="mb-1.5 flex items-center gap-1.5 font-semibold text-slate-300">
                      <Server className="h-3.5 w-3.5 text-blue-400" />
                      Technical Environment
                    </div>
                    <pre className="whitespace-pre-wrap font-mono text-[11px] text-slate-400">
                      {JSON.stringify(selected.tech_environment, null, 2)}
                    </pre>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-3.5 text-xs">
                    <div className="mb-1.5 font-semibold text-slate-300">
                      Preferences & Communication Style
                    </div>
                    <p className="text-slate-300">{selected.communication_preference}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selected.known_preferences.map((pref) => (
                        <Badge key={pref} variant="info">
                          {pref}
                        </Badge>
                      ))}
                    </div>
                  </div>
                </div>

                {brief && (
                  <div className="mt-4 rounded-lg border border-indigo-500/25 bg-indigo-950/20 p-3.5 text-xs">
                    <div className="font-semibold text-indigo-300">Memory Summary & Next Action</div>
                    <p className="mt-1 text-slate-300">{brief.recommended_next_action}</p>
                  </div>
                )}
              </div>

              {/* Tickets & Troubleshooting History */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4">
                  <h3 className="mb-3 text-sm font-semibold text-slate-100">
                    Previous Tickets ({tickets.length})
                  </h3>
                  <div className="space-y-2">
                    {tickets.length === 0 ? (
                      <p className="text-xs text-slate-500">No tickets yet.</p>
                    ) : (
                      tickets.map((t) => (
                        <div key={t.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-200">{t.title}</span>
                            <Badge variant={statusVariant(t.status)}>{t.status}</Badge>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">
                            {t.id} · {t.category} · {formatShortDate(t.created_at)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4">
                  <h3 className="mb-3 text-sm font-semibold text-slate-100">
                    Troubleshooting Memory ({attempts.length}) & Chats ({conversations.length})
                  </h3>
                  <div className="space-y-2">
                    {attempts.length === 0 ? (
                      <p className="text-xs text-slate-500">No troubleshooting attempts logged.</p>
                    ) : (
                      attempts.map((a) => (
                        <div key={a.id} className="rounded-lg border border-slate-800 bg-slate-900/50 p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-slate-200">{a.solution_step}</span>
                            <Badge
                              variant={
                                a.outcome === "success"
                                  ? "success"
                                  : a.outcome === "failed"
                                  ? "danger"
                                  : "warning"
                              }
                            >
                              {a.outcome}
                            </Badge>
                          </div>
                          <div className="mt-1 text-[11px] text-slate-400">{a.notes || a.problem_summary}</div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Create Customer Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0e1525] p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Create Customer & Memory Bank</h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={(e) => void handleCreate(e)} className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block text-slate-400">Full Name</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  placeholder="Jordan Lee"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Email</label>
                <input
                  required
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  placeholder="jordan@example-demo.io"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Product</label>
                  <input
                    required
                    value={newProduct}
                    onChange={(e) => setNewProduct(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Plan Tier</label>
                  <select
                    value={newTier}
                    onChange={(e) => setNewTier(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    <option value="Starter">Starter</option>
                    <option value="Growth">Growth</option>
                    <option value="Pro">Pro</option>
                    <option value="Enterprise">Enterprise</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Company</label>
                <input
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  placeholder="Acme Systems"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Communication Preference</label>
                <input
                  value={newCommPref}
                  onChange={(e) => setNewCommPref(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {creating ? "Creating..." : "Create Customer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
