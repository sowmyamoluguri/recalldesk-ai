import React, { useEffect, useState } from "react";
import { Plus, Search, X } from "lucide-react";
import { api } from "../api/client";
import {
  Badge,
  formatShortDate,
  priorityVariant,
  sentimentVariant,
  statusVariant,
} from "../components/Badge";
import type { Customer, Ticket } from "../types/api";

const STATUSES = ["All", "Open", "In Progress", "Resolved", "Escalated"];
const CATEGORIES = [
  "All",
  "Sync & Storage",
  "Billing & Payments",
  "API & Webhooks",
  "Authentication & Access",
  "Shipping & Orders",
  "Performance & Bugs",
  "Technical Troubleshooting",
];

export function TicketsPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [statusFilter, setStatusFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Ticket | null>(null);
  const [editStatus, setEditStatus] = useState("Open");
  const [editSummary, setEditSummary] = useState("");
  const [saving, setSaving] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Create form
  const [newCustomerId, setNewCustomerId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newCategory, setNewCategory] = useState("Sync & Storage");
  const [newPriority, setNewPriority] = useState("High");

  const load = async () => {
    setError(null);
    try {
      const [tList, cList] = await Promise.all([
        api.listTickets({ status: statusFilter, category: categoryFilter, search }),
        api.listCustomers(),
      ]);
      setTickets(tList);
      setCustomers(cList);
      if (!newCustomerId && cList.length > 0) setNewCustomerId(cList[0].id);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load tickets");
    }
  };

  useEffect(() => {
    void load();
  }, [statusFilter, categoryFilter, search]);

  const openTicket = (t: Ticket) => {
    setSelected(t);
    setEditStatus(t.status);
    setEditSummary(t.resolution_summary || "");
  };

  const handleUpdate = async () => {
    if (!selected) return;
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateTicket(selected.id, {
        status: editStatus,
        resolution_summary: editSummary || undefined,
      });
      setSelected(updated);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to update ticket");
    } finally {
      setSaving(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await api.createTicket({
        customer_id: newCustomerId,
        title: newTitle,
        description: newDesc,
        category: newCategory,
        priority: newPriority,
      });
      setShowCreate(false);
      setNewTitle("");
      setNewDesc("");
      await load();
      openTicket(created);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to create ticket");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">Ticket Management</h1>
          <p className="mt-0.5 text-sm text-slate-400">
            Track open, in-progress, resolved, and escalated incidents synced with Hindsight memory.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          Create Ticket
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-200">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800/80 bg-[#0e1525] p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search ticket ID, title, customer..."
            className="w-full rounded-lg border border-slate-700/80 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
        >
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              Status: {s}
            </option>
          ))}
        </select>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="rounded-lg border border-slate-700/80 bg-slate-900 px-3 py-1.5 text-xs text-slate-200"
        >
          {CATEGORIES.map((c) => (
            <option key={c} value={c}>
              Category: {c}
            </option>
          ))}
        </select>
      </div>

      {/* Table + Detail */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="overflow-hidden rounded-xl border border-slate-800/80 bg-[#0e1525] xl:col-span-8">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-800 bg-slate-900/70 text-[11px] uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-3">Ticket</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {tickets.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-slate-500">
                      No tickets match the current filters.
                    </td>
                  </tr>
                ) : (
                  tickets.map((t) => (
                    <tr
                      key={t.id}
                      onClick={() => openTicket(t)}
                      className={`cursor-pointer transition-colors hover:bg-slate-800/40 ${
                        selected?.id === t.id ? "bg-indigo-600/10" : ""
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-200">{t.title}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          <span className="font-mono">{t.id}</span>
                          {t.is_recurring && <Badge variant="warning">Recurring</Badge>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-300">{t.customer_name || t.customer_id}</td>
                      <td className="px-4 py-3 text-slate-400">{t.category}</td>
                      <td className="px-4 py-3">
                        <Badge variant={priorityVariant(t.priority)}>{t.priority}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant(t.status)}>{t.status}</Badge>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{formatShortDate(t.created_at)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 xl:col-span-4">
          {!selected ? (
            <div className="py-12 text-center text-xs text-slate-500">
              Click any ticket row to inspect details, update status, or log a resolution summary.
            </div>
          ) : (
            <div className="space-y-4 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-[11px] text-indigo-400">{selected.id}</span>
                  <h3 className="mt-0.5 text-sm font-semibold text-slate-100">{selected.title}</h3>
                </div>
                <Badge variant={sentimentVariant(selected.sentiment)}>{selected.sentiment}</Badge>
              </div>
              <p className="rounded-lg bg-slate-900/70 p-3 text-slate-300">{selected.description}</p>
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-400">
                <div>Customer: {selected.customer_name}</div>
                <div>Agent: {selected.assigned_agent}</div>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-300">Update Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                >
                  {STATUSES.filter((s) => s !== "All").map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block font-medium text-slate-300">Resolution Summary</label>
                <textarea
                  rows={3}
                  value={editSummary}
                  onChange={(e) => setEditSummary(e.target.value)}
                  placeholder="Describe what worked or why escalated..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
              </div>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleUpdate()}
                className="w-full rounded-lg bg-indigo-600 px-3 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
              >
                {saving ? "Saving & Retaining to Hindsight..." : "Save Ticket Update"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Create Ticket Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-slate-800 bg-[#0e1525] p-5">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Create Support Ticket</h3>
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
                <label className="mb-1 block text-slate-400">Customer</label>
                <select
                  value={newCustomerId}
                  onChange={(e) => setNewCustomerId(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                >
                  {customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.product})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Issue Title</label>
                <input
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Files stopped syncing after OS update"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
              </div>
              <div>
                <label className="mb-1 block text-slate-400">Description</label>
                <textarea
                  required
                  rows={3}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Detailed description of the issue..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-slate-400">Category</label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    {CATEGORIES.filter((c) => c !== "All").map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-slate-400">Priority</label>
                  <select
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-slate-100"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>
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
                  disabled={saving}
                  className="rounded-lg bg-indigo-600 px-3.5 py-2 font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
                >
                  {saving ? "Creating..." : "Create Ticket"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
