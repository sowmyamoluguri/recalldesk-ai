import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Brain,
  CheckCircle2,
  Database,
  HelpCircle,
  Loader2,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  User,
  Wrench,
  XCircle,
} from "lucide-react";
import { api } from "../api/client";
import { Badge, formatShortDate, sentimentVariant, statusVariant } from "../components/Badge";
import type {
  Conversation,
  Customer,
  CustomerBrief,
  MessageItem,
  SupportMessageResponse,
  TroubleshootingAttempt,
} from "../types/api";

const CUSTOM_STEP_VALUE = "__custom__";

interface StepOption {
  step: string;
  status: "success" | "failed" | "suggested";
  attemptId?: string;
  issueCategory?: string;
}

export function SupportWorkspacePage({
  initialCustomerId,
}: {
  initialCustomerId?: string | null;
}) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(initialCustomerId || "");
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [brief, setBrief] = useState<CustomerBrief | null>(null);
  const [resolutions, setResolutions] = useState<TroubleshootingAttempt[]>([]);
  const [selectedStep, setSelectedStep] = useState<string>(CUSTOM_STEP_VALUE);
  const [customStep, setCustomStep] = useState<string>("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [escalating, setEscalating] = useState(false);
  const [recordingOutcome, setRecordingOutcome] = useState(false);
  const [loadingCustomers, setLoadingCustomers] = useState(true);
  const [loadingContext, setLoadingContext] = useState(false);
  const [lastResult, setLastResult] = useState<SupportMessageResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [outcomeBanner, setOutcomeBanner] = useState<string | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const customStepInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setLoadingCustomers(true);
    api
      .listCustomers()
      .then((list) => {
        setCustomers(list);
        if (initialCustomerId && list.some((c) => c.id === initialCustomerId)) {
          setSelectedCustomerId(initialCustomerId);
        } else if (!selectedCustomerId && list.length > 0) {
          setSelectedCustomerId(list[0].id);
        }
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load customers"))
      .finally(() => setLoadingCustomers(false));
  }, [initialCustomerId]);

  useEffect(() => {
    if (!selectedCustomerId) return;
    setLoadingContext(true);
    setError(null);
    setLastResult(null);
    setOutcomeBanner(null);
    setActiveConvId(null);
    setConversations([]);
    setResolutions([]);
    setCustomStep("");

    Promise.all([
      api.listConversations(selectedCustomerId),
      api.getCustomerBrief(selectedCustomerId),
      api.listResolutions(selectedCustomerId),
    ])
      .then(([convs, briefData, resolutionList]) => {
        setConversations(convs);
        setBrief(briefData);
        setResolutions(resolutionList);
        setActiveConvId(convs[0]?.id || null);
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Failed to load customer context"))
      .finally(() => setLoadingContext(false));
  }, [selectedCustomerId]);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.product.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedCustomerId) || null,
    [customers, selectedCustomerId]
  );

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeConvId) || null,
    [conversations, activeConvId]
  );

  const messages: MessageItem[] = activeConversation?.messages || [];

  const stepOptions = useMemo<StepOption[]>(() => {
    const map = new Map<string, StepOption>();
    const add = (opt: StepOption) => {
      const key = opt.step.trim().toLowerCase();
      if (!key) return;
      if (!map.has(key)) {
        map.set(key, opt);
      }
    };

    // Prioritize latest resolution log records for this customer
    for (const att of resolutions) {
      add({
        step: att.solution_step,
        status: att.outcome,
        attemptId: att.id,
        issueCategory: att.issue_category,
      });
    }
    for (const step of lastResult?.analysis.unverified_suggested_steps || []) {
      add({ step, status: "suggested", issueCategory: lastResult?.analysis.issue_category });
    }
    for (const step of lastResult?.analysis.candidate_successful_solutions || []) {
      add({ step, status: "success", issueCategory: lastResult?.analysis.issue_category });
    }
    for (const step of brief?.previous_successful_solutions || []) {
      add({ step, status: "success" });
    }
    for (const step of lastResult?.analysis.avoided_failed_steps || []) {
      add({ step, status: "failed", issueCategory: lastResult?.analysis.issue_category });
    }
    for (const step of brief?.failed_solutions_to_avoid || []) {
      add({ step, status: "failed" });
    }
    return Array.from(map.values());
  }, [resolutions, lastResult, brief]);

  const unverifiedRecommendations = useMemo(() => {
    const items = stepOptions.filter((o) => o.status === "suggested").map((o) => o.step);
    return Array.from(new Set(items));
  }, [stepOptions]);

  useEffect(() => {
    if (stepOptions.length === 0) {
      setSelectedStep(CUSTOM_STEP_VALUE);
      return;
    }
    const stillValid =
      selectedStep === CUSTOM_STEP_VALUE ||
      stepOptions.some((o) => o.step.toLowerCase() === selectedStep.toLowerCase());
    if (!stillValid || selectedStep === CUSTOM_STEP_VALUE) {
      const firstUnverified = stepOptions.find((o) => o.status === "suggested");
      const firstCandidate = stepOptions.find((o) => o.status === "success");
      setSelectedStep(firstUnverified?.step || firstCandidate?.step || stepOptions[0].step);
    }
  }, [stepOptions, selectedCustomerId]);

  const effectiveStep = (selectedStep === CUSTOM_STEP_VALUE ? customStep : selectedStep).trim();
  const matchedOption = useMemo(
    () => stepOptions.find((o) => o.step.toLowerCase() === effectiveStep.toLowerCase()) || null,
    [stepOptions, effectiveStep]
  );
  const isProtectedWorkingStep = matchedOption?.status === "success";
  const isProtectedFailedStep = matchedOption?.status === "failed";

  useEffect(() => {
    if (typeof chatEndRef.current?.scrollIntoView === "function") {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, sending]);

  const handleSend = async (customText?: string) => {
    const text = (customText ?? draft).trim();
    if (!text || !selectedCustomerId || sending) return;

    setSending(true);
    setError(null);
    setOutcomeBanner(null);
    if (!customText) setDraft("");

    try {
      const resp = await api.sendSupportMessage({
        customer_id: selectedCustomerId,
        conversation_id: activeConvId,
        message: text,
        channel: "Web Chat",
      });
      setLastResult(resp);
      const [updatedConvs, updatedBrief, updatedResolutions] = await Promise.all([
        api.listConversations(selectedCustomerId),
        api.getCustomerBrief(selectedCustomerId),
        api.listResolutions(selectedCustomerId),
      ]);
      setConversations(updatedConvs);
      setBrief(updatedBrief);
      setResolutions(updatedResolutions);
      setActiveConvId(resp.conversation_id);
      if (resp.analysis.unverified_suggested_steps?.[0]) {
        setSelectedStep(resp.analysis.unverified_suggested_steps[0]);
      } else if (resp.analysis.candidate_successful_solutions[0]) {
        setSelectedStep(resp.analysis.candidate_successful_solutions[0]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const handleRecordOutcome = async (outcome: "success" | "failed", stepOverride?: string) => {
    if (!selectedCustomer || recordingOutcome) return;
    const stepToRecord = (stepOverride ?? effectiveStep).trim();
    if (!stepToRecord) {
      setError("Please select or enter a specific troubleshooting step before recording an outcome.");
      customStepInputRef.current?.focus();
      return;
    }

    const existingOpt = stepOptions.find(
      (o) => o.step.toLowerCase() === stepToRecord.toLowerCase()
    );
    if (outcome === "failed" && existingOpt?.status === "success") {
      setError(
        `Protected: '${stepToRecord}' is already a verified working resolution and cannot be marked failed accidentally.`
      );
      return;
    }
    if (outcome === "success" && existingOpt?.status === "failed") {
      setError(
        `Protected: '${stepToRecord}' was recorded as failed and cannot be reported as a verified fix. Enter a new custom step if another action worked.`
      );
      return;
    }

    setRecordingOutcome(true);
    setError(null);
    setOutcomeBanner(null);
    try {
      const notes =
        outcome === "success"
          ? "Confirmed resolved by agent in AI Support Workspace"
          : "Marked as failed by agent in AI Support Workspace";
      const recordedAttempt = existingOpt?.attemptId
        ? await api.updateResolution(existingOpt.attemptId, { outcome, notes })
        : await api.recordResolution({
            customer_id: selectedCustomer.id,
            ticket_id: activeConversation?.ticket_id || undefined,
            issue_category:
              existingOpt?.issueCategory ||
              lastResult?.analysis.issue_category ||
              "Technical Troubleshooting",
            problem_summary: activeConversation?.title || "Active support conversation",
            solution_step: stepToRecord,
            outcome,
            notes,
          });
      const [updatedBrief, updatedResolutions] = await Promise.all([
        api.getCustomerBrief(selectedCustomer.id),
        api.listResolutions(selectedCustomer.id),
      ]);
      setBrief(updatedBrief);
      setResolutions(updatedResolutions);
      if (selectedStep === CUSTOM_STEP_VALUE) {
        setCustomStep("");
        setSelectedStep(stepToRecord);
      }
      setOutcomeBanner(
        outcome === "success"
          ? `Recorded '${stepToRecord}' as CONFIRMED WORKED in SQLite${
              recordedAttempt.retained_in_hindsight
                ? " and retained in Hindsight."
                : "; Hindsight is unavailable, but this fix is saved locally and will be used in future conversations."
            }`
          : `Recorded '${stepToRecord}' as FAILED so RecallDesk will avoid repeating it.`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to record outcome");
    } finally {
      setRecordingOutcome(false);
    }
  };

  const handleEscalateToTier2 = async () => {
    if (!selectedCustomer || escalating) return;
    setEscalating(true);
    setError(null);
    setOutcomeBanner(null);
    try {
      const latestCustomerMsg = [...messages].reverse().find((m) => m.sender === "customer");
      const reason =
        latestCustomerMsg?.content ||
        activeConversation?.title ||
        `Recurring ${selectedCustomer.product} issue escalated from AI Support Workspace`;
      const res = await api.escalateToBand({
        customer_id: selectedCustomer.id,
        ticket_id: activeConversation?.ticket_id || undefined,
        conversation_id: activeConversation?.id || undefined,
        reason,
        create_ticket_if_missing: true,
      });
      const [updatedConvs, updatedBrief] = await Promise.all([
        api.listConversations(selectedCustomer.id),
        api.getCustomerBrief(selectedCustomer.id),
      ]);
      setConversations(updatedConvs);
      setBrief(updatedBrief);
      setOutcomeBanner(
        res.band_sent
          ? `Escalated${res.ticket_id ? ` ticket ${res.ticket_id}` : ""} to Band AI room ${res.band_chat_id}.`
          : `Escalated${res.ticket_id ? ` ticket ${res.ticket_id}` : ""} locally in RecallDesk (${res.detail})`
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to escalate to Tier-2");
    } finally {
      setEscalating(false);
    }
  };

  const handleSuggestedAction = async (action: string) => {
    setError(null);
    if (action.startsWith("Verify candidate fix:")) {
      const step = action.replace("Verify candidate fix:", "").trim();
      if (step) {
        setSelectedStep(step);
        setOutcomeBanner(
          `Selected candidate fix '${step}'. Confirm with the customer and click Mark Worked if it resolves the issue.`
        );
      }
      return;
    }
    if (action === "Mark solution as Worked") {
      if (isProtectedFailedStep) {
        setError(
          `Protected: '${effectiveStep}' was recorded as failed and cannot be reported as a verified fix. Select an unverified or custom step.`
        );
        return;
      }
      await handleRecordOutcome("success");
      return;
    }
    if (action === "Mark solution as Failed") {
      if (isProtectedWorkingStep) {
        setError(
          `Protected: '${effectiveStep}' is a verified working solution. Select an unverified or custom step to mark a failure.`
        );
        return;
      }
      if (!effectiveStep) {
        setSelectedStep(CUSTOM_STEP_VALUE);
        setError("Select or enter the specific step that failed before marking it failed.");
        customStepInputRef.current?.focus();
        return;
      }
      await handleRecordOutcome("failed");
      return;
    }
    if (action === "Escalate to Tier-2 Engineering") {
      await handleEscalateToTier2();
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      {/* Left: Customer Directory & Conversation List */}
      <div className="space-y-4 xl:col-span-3">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Select Customer
            </h2>
            <span className="text-[11px] text-slate-500">{customers.length} total</span>
          </div>
          <div className="relative mb-3">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" />
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Search customer or product..."
              className="w-full rounded-lg border border-slate-700/80 bg-slate-900/90 py-1.5 pl-8 pr-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
            {loadingCustomers ? (
              <div className="flex items-center justify-center py-6 text-xs text-slate-400">
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin text-indigo-400" />
                Loading customers...
              </div>
            ) : filteredCustomers.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No customers match &ldquo;{customerSearch}&rdquo;.
              </p>
            ) : (
              filteredCustomers.map((c) => {
                const active = c.id === selectedCustomerId;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCustomerId(c.id)}
                    className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                      active
                        ? "border-indigo-500/50 bg-indigo-600/15"
                        : "border-slate-800/80 bg-slate-900/50 hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold text-slate-100">{c.name}</span>
                      <Badge variant={sentimentVariant(c.sentiment_label)}>{c.sentiment_label}</Badge>
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">{c.product}</span>
                      {c.recurring_issue_count > 0 && (
                        <span className="text-amber-400">{c.recurring_issue_count}x recurring</span>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Conversation Threads */}
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-3.5">
          <div className="mb-2.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Conversations
            </h2>
            <button
              type="button"
              onClick={() => {
                setActiveConvId(null);
                setLastResult(null);
              }}
              className="inline-flex items-center gap-1 rounded-md bg-indigo-600/20 px-2 py-1 text-[11px] font-medium text-indigo-300 hover:bg-indigo-600/30"
            >
              <Plus className="h-3 w-3" />
              New Chat
            </button>
          </div>
          <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
            {conversations.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                No conversations yet. Start a new chat!
              </p>
            ) : (
              conversations.map((conv) => (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => setActiveConvId(conv.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                    conv.id === activeConvId
                      ? "border-violet-500/50 bg-violet-600/15"
                      : "border-slate-800/80 bg-slate-900/40 hover:border-slate-700"
                  }`}
                >
                  <div className="truncate text-xs font-medium text-slate-200">{conv.title}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{conv.messages.length} msgs</span>
                    <Badge variant={statusVariant(conv.status)}>{conv.status}</Badge>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Center: Conversational Support Thread */}
      <div className="flex h-[740px] flex-col rounded-xl border border-slate-800/80 bg-[#0e1525] xl:col-span-5">
        <div className="flex items-center justify-between border-b border-slate-800/80 px-4 py-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-semibold text-slate-100">
                {selectedCustomer ? selectedCustomer.name : "Select a customer"}
              </h1>
              {selectedCustomer && (
                <Badge variant="violet">{selectedCustomer.product}</Badge>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {selectedCustomer
                ? `Bank: ${selectedCustomer.hindsight_bank_id} · ${
                    activeConversation ? activeConversation.title : "New memory-powered session"
                  }`
                : "Choose a customer to load memory context"}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {selectedCustomer && (
              <button
                type="button"
                onClick={() => void handleEscalateToTier2()}
                disabled={escalating}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] font-medium text-amber-200 hover:bg-amber-500/20 disabled:opacity-50"
              >
                {escalating ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <ShieldAlert className="h-3 w-3" />
                )}
                Escalate Tier-2
              </button>
            )}
            {lastResult && (
              <Badge variant={lastResult.hindsight_status === "connected" ? "success" : "warning"}>
                {lastResult.hindsight_status === "connected"
                  ? `Hindsight Live (${lastResult.latency_ms}ms)`
                  : "Degraded Mode"}
              </Badge>
            )}
          </div>
        </div>

        {error && (
          <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
            <span>{error}</span>
          </div>
        )}

        {outcomeBanner && (
          <div className="mx-4 mt-3 flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            <span>{outcomeBanner}</span>
          </div>
        )}

        {lastResult?.hindsight_status === "degraded" && (
          <div className="mx-4 mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-200">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
            <span>
              <strong>Hindsight Degraded:</strong> {lastResult.degraded_reason}
            </span>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loadingContext ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-indigo-400" />
              Loading customer conversations & Hindsight briefing...
            </div>
          ) : messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <Brain className="h-10 w-10 text-indigo-400/70" />
              <h3 className="mt-3 text-sm font-semibold text-slate-200">
                Ready for a memory-aware support turn
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-400">
                Send a customer message below. RecallDesk will recall relevant Hindsight memories,
                avoid failed steps, and adapt to {selectedCustomer?.name || "the customer"}&apos;s preferences.
              </p>
              {selectedCustomer?.id === "CUST-1001" && (
                <button
                  type="button"
                  onClick={() => void handleSend("My files stopped syncing again. What should I do?")}
                  className="mt-4 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-2 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  Try Sarah&apos;s prompt: &ldquo;My files stopped syncing again. What should I do?&rdquo;
                </button>
              )}
            </div>
          ) : (
            messages.map((m) => {
              const isCustomer = m.sender === "customer";
              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isCustomer ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${
                      isCustomer
                        ? "bg-indigo-600 text-white"
                        : "border border-slate-700/80 bg-slate-900/90 text-slate-200"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-3 text-[10px] opacity-75">
                      <span className="flex items-center gap-1 font-semibold uppercase tracking-wide">
                        {isCustomer ? <User className="h-3 w-3" /> : <Bot className="h-3 w-3 text-indigo-400" />}
                        {isCustomer ? selectedCustomer?.name || "Customer" : "RecallDesk AI"}
                      </span>
                      <span>{formatShortDate(m.created_at)}</span>
                    </div>
                    <div className="whitespace-pre-wrap">{m.content}</div>

                    {!isCustomer && m.recalled_memories.length > 0 && (
                      <div className="mt-2.5 rounded-lg border border-indigo-500/30 bg-indigo-950/40 p-2 text-[11px] text-indigo-200">
                        <div className="mb-1 flex items-center gap-1 font-semibold text-indigo-300">
                          <Database className="h-3 w-3" />
                          Memory used ({m.recalled_memories.length})
                        </div>
                        <ul className="space-y-1 text-indigo-200/90">
                          {m.recalled_memories.slice(0, 3).map((mem, idx) => (
                            <li key={idx} className="line-clamp-2">
                              • [{mem.source === "hindsight" ? "Hindsight" : "SQLite troubleshooting log"} ? {mem.memory_type}] {mem.text}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {!isCustomer && m.suggested_actions && m.suggested_actions.length > 0 && (
                      <div className="mt-2.5 border-t border-slate-800/80 pt-2">
                        <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                          <Wrench className="h-3 w-3 text-indigo-400" />
                          Suggested Actions
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {m.suggested_actions.map((action) => (
                            <button
                              key={action}
                              type="button"
                              onClick={() => void handleSuggestedAction(action)}
                              disabled={recordingOutcome}
                              className="rounded-md border border-indigo-500/35 bg-indigo-500/10 px-2 py-1 text-[11px] font-medium text-indigo-200 transition-colors hover:bg-indigo-500/20 disabled:opacity-50"
                            >
                              {action}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {!isCustomer && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        {m.hindsight_retained && (
                          <Badge variant="success">Retained in Hindsight</Badge>
                        )}
                        {m.hindsight_degraded && (
                          <Badge variant="warning">Hindsight Degraded</Badge>
                        )}
                        {m.issue_category && <Badge variant="neutral">{m.issue_category}</Badge>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
          {sending && (
            <div className="flex items-center gap-2 text-xs text-indigo-300">
              <Loader2 className="h-4 w-4 animate-spin" />
              Recalling Hindsight memories, analyzing recurrence, and generating response...
            </div>
          )}
          <div ref={chatEndRef} />
        </div>

        {/* Specific Step Resolution Outcome Tracking + Input */}
        <div className="border-t border-slate-800/80 p-3 space-y-2.5">
          {selectedCustomer && (
            <div className="rounded-lg border border-slate-800 bg-slate-900/60 p-2.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-300">
                  Track Troubleshooting Step Outcome
                </span>
                {matchedOption && (
                  <Badge
                    variant={
                      matchedOption.status === "success"
                        ? "success"
                        : matchedOption.status === "failed"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {matchedOption.status === "success"
                      ? "Verified Working"
                      : matchedOption.status === "failed"
                      ? "Previously Failed"
                      : "Unverified Recommendation"}
                  </Badge>
                )}
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <select
                  aria-label="Select troubleshooting step"
                  value={selectedStep}
                  onChange={(e) => {
                    setSelectedStep(e.target.value);
                    setError(null);
                  }}
                  className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  {stepOptions.map((opt) => (
                    <option key={opt.step} value={opt.step}>
                      {opt.status === "success"
                        ? `[Verified Worked] ${opt.step}`
                        : opt.status === "failed"
                        ? `[Failed — Avoid] ${opt.step}`
                        : `[Unverified] ${opt.step}`}
                    </option>
                  ))}
                  <option value={CUSTOM_STEP_VALUE}>+ Custom troubleshooting step...</option>
                </select>

                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    disabled={recordingOutcome || !effectiveStep || isProtectedFailedStep}
                    title={
                      isProtectedFailedStep
                        ? "Previously failed steps cannot be reported as verified working fixes."
                        : "Record this troubleshooting step as worked"
                    }
                    onClick={() => void handleRecordOutcome("success")}
                    className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {recordingOutcome ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <CheckCircle2 className="h-3 w-3" />
                    )}
                    Mark Worked
                  </button>
                  <button
                    type="button"
                    disabled={recordingOutcome || !effectiveStep || isProtectedWorkingStep}
                    title={
                      isProtectedWorkingStep
                        ? "Verified working solutions are protected from accidental failure marking."
                        : "Record this troubleshooting step as failed"
                    }
                    onClick={() => void handleRecordOutcome("failed")}
                    className="inline-flex items-center gap-1 rounded-md border border-rose-500/35 bg-rose-500/15 px-2.5 py-1.5 text-[11px] font-medium text-rose-200 hover:bg-rose-500/25 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <XCircle className="h-3 w-3" />
                    Mark Failed
                  </button>
                </div>
              </div>

              {selectedStep === CUSTOM_STEP_VALUE && (
                <input
                  ref={customStepInputRef}
                  aria-label="Custom troubleshooting step"
                  type="text"
                  value={customStep}
                  onChange={(e) => setCustomStep(e.target.value)}
                  placeholder="Enter exact troubleshooting step tested (e.g., Rebuilt local index)..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              )}

              {isProtectedWorkingStep && (
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-300/90">
                  <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>
                    Verified working solution is protected from accidental failure marking. Choose an unverified or custom step to log a failure.
                  </span>
                </div>
              )}

              {isProtectedFailedStep && (
                <div className="flex items-center gap-1.5 text-[11px] text-rose-300/90">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>
                    Failed troubleshooting step cannot be reported as a verified fix. Select an unverified recommendation or enter a custom step.
                  </span>
                </div>
              )}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder={
                selectedCustomer
                  ? `Message as ${selectedCustomer.name}...`
                  : "Select a customer first"
              }
              disabled={!selectedCustomer || sending}
              className="flex-1 rounded-lg border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={!selectedCustomer || !draft.trim() || sending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              Send
            </button>
          </form>
        </div>
      </div>

      {/* Right: Memory-Powered Customer Brief + Live Workflow Inspector */}
      <div className="space-y-4 xl:col-span-4">
        <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-100">
              <Sparkles className="h-4 w-4 text-violet-400" />
              Memory-Powered Customer Brief
            </h2>
            {brief && (
              <Badge variant={sentimentVariant(brief.sentiment_label)}>
                {brief.sentiment_label} ({brief.sentiment_score})
              </Badge>
            )}
          </div>

          {!brief ? (
            <p className="text-xs text-slate-500">Select a customer to view pre-interaction brief.</p>
          ) : (
            <div className="space-y-3 text-xs">
              {brief.recurring_warning && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-amber-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>{brief.recurring_warning}</span>
                </div>
              )}

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Latest Unresolved Complaint
                </div>
                <p className="mt-1 text-slate-200">
                  {brief.latest_unresolved_complaint || "No open unresolved complaints."}
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Failed Steps to AVOID Repeating
                  </div>
                  {brief.failed_solutions_to_avoid.length > 0 && (
                    <Badge variant="danger">Do Not Repeat</Badge>
                  )}
                </div>
                {brief.failed_solutions_to_avoid.length === 0 ? (
                  <p className="mt-1 text-slate-500">None recorded.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 p-2.5">
                    {brief.failed_solutions_to_avoid.map((step) => (
                      <li key={step} className="flex items-start gap-1.5 text-rose-200">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Verified Working Solutions
                  </div>
                  {brief.previous_successful_solutions.length > 0 && (
                    <Badge variant="success">Verified Worked</Badge>
                  )}
                </div>
                {brief.previous_successful_solutions.length === 0 ? (
                  <p className="mt-1 text-slate-500">No confirmed fixes yet.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5 rounded-lg border border-emerald-500/25 bg-emerald-500/10 p-2.5">
                    {brief.previous_successful_solutions.map((step) => (
                      <li key={step} className="flex items-start gap-1.5 text-emerald-200">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                    Unverified Recommendations
                  </div>
                  {unverifiedRecommendations.length > 0 && (
                    <Badge variant="warning">Unverified</Badge>
                  )}
                </div>
                {unverifiedRecommendations.length === 0 ? (
                  <p className="mt-1 text-slate-500">No pending unverified recommendations.</p>
                ) : (
                  <ul className="mt-1.5 space-y-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5">
                    {unverifiedRecommendations.map((step) => (
                      <li key={step} className="flex items-start gap-1.5 text-amber-200">
                        <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                  Communication & Preferences
                </div>
                <p className="mt-1 text-slate-300">{brief.communication_preference}</p>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {brief.known_preferences.map((p) => (
                    <Badge key={p} variant="info">
                      {p}
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 p-2.5">
                <div className="text-[11px] font-semibold text-indigo-300">
                  Recommended Next Action
                </div>
                <p className="mt-1 text-indigo-100">{brief.recommended_next_action}</p>
              </div>

              {brief.hindsight_reflection && (
                <div className="rounded-lg border border-violet-500/30 bg-violet-500/10 p-2.5">
                  <div className="text-[11px] font-semibold text-violet-300">
                    Hindsight Reflection Synthesis
                  </div>
                  <p className="mt-1 text-violet-100">{brief.hindsight_reflection}</p>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Live Turn Telemetry */}
        {lastResult && (
          <div className="rounded-xl border border-slate-800/80 bg-[#0e1525] p-4 space-y-2.5 text-xs">
            <h3 className="font-semibold text-slate-100">Latest Turn Pipeline Telemetry</h3>
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-slate-900/80 p-2">
                <div className="text-[10px] text-slate-500">Category</div>
                <div className="font-medium text-slate-200">{lastResult.analysis.issue_category}</div>
              </div>
              <div className="rounded-lg bg-slate-900/80 p-2">
                <div className="text-[10px] text-slate-500">Severity / LLM</div>
                <div className="font-medium text-slate-200">
                  {lastResult.analysis.severity} · {lastResult.llm_mode}
                </div>
              </div>
            </div>
            {lastResult.redacted_fields.length > 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-[11px] text-emerald-200">
                Privacy Guard redacted: {lastResult.redacted_fields.join(", ")} before Hindsight retention.
              </div>
            )}
            {lastResult.retained_facts.length > 0 && (
              <div className="rounded-lg bg-slate-900/80 p-2 text-[11px] text-slate-300">
                <span className="font-semibold text-emerald-400">Retained Fact:</span>{" "}
                {lastResult.retained_facts[0]}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
