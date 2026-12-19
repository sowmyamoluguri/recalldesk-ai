import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { Sidebar } from "../components/Sidebar";
import { DemoCenterPage } from "../pages/DemoCenterPage";
import { MemoryExplorerPage } from "../pages/MemoryExplorerPage";
import { SupportWorkspacePage } from "../pages/SupportWorkspacePage";
import type {
  Conversation,
  Customer,
  CustomerBrief,
  TroubleshootingAttempt,
} from "../types/api";

const MOCK_CUSTOMERS: Customer[] = [
  {
    id: "CUST-1001",
    name: "Sarah Mitchell",
    email: "sarah@example.com",
    product: "CloudSync Pro",
    plan_tier: "Enterprise",
    status: "At Risk",
    tech_environment: { os: "macOS 15.2" },
    communication_preference: "Short, direct technical steps",
    known_preferences: ["Concise direct explanations"],
    hindsight_bank_id: "recalldesk_cust_CUST-1001",
    sentiment_score: -0.45,
    sentiment_label: "Frustrated",
    recurring_issue_count: 3,
    is_demo: true,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-10T10:00:00Z",
  },
  {
    id: "CUST-1002",
    name: "Marcus Vance",
    email: "marcus@example.com",
    product: "VaultPay Billing",
    plan_tier: "Enterprise",
    status: "VIP",
    tech_environment: { erp: "NetSuite" },
    communication_preference: "Executive summary first",
    known_preferences: ["Needs invoice PDF links"],
    hindsight_bank_id: "recalldesk_cust_CUST-1002",
    sentiment_score: -0.55,
    sentiment_label: "Frustrated",
    recurring_issue_count: 2,
    is_demo: true,
    created_at: "2026-12-01T10:00:00Z",
    updated_at: "2026-12-10T10:00:00Z",
  },
];

const MOCK_BRIEF: CustomerBrief = {
  customer_id: "CUST-1001",
  customer_name: "Sarah Mitchell",
  product: "CloudSync Pro",
  previous_issues: ["[Open] Recurring sync stall (Sync & Storage)"],
  latest_unresolved_complaint: "TKT-2003: Recurring sync stall",
  known_preferences: ["Concise direct explanations"],
  communication_preference: "Short, direct technical steps",
  previous_successful_solutions: ["Reset account synchronization token"],
  failed_solutions_to_avoid: ["Restarted CloudSync application"],
  sentiment_label: "Frustrated",
  sentiment_score: -0.45,
  recurring_warning: "Recurring issue pattern detected (3 recurring incidents).",
  recommended_next_action: "Verify candidate fix: Reset account synchronization token",
  hindsight_reflection: "Avoid restarts; try sync token reset.",
  hindsight_degraded: false,
  generated_at: "2026-12-17T10:00:00Z",
};

const MOCK_CONVERSATIONS: Conversation[] = [
  {
    id: "CONV-3001",
    customer_id: "CUST-1001",
    ticket_id: "TKT-2003",
    title: "Recurring sync stall",
    channel: "Web Chat",
    status: "Active",
    created_at: "2026-12-17T09:00:00Z",
    updated_at: "2026-12-17T09:05:00Z",
    messages: [
      {
        id: "MSG-1",
        conversation_id: "CONV-3001",
        customer_id: "CUST-1001",
        sender: "customer",
        content: "My files stopped syncing again.",
        recalled_memories: [],
        hindsight_retained: false,
        hindsight_degraded: false,
        suggested_actions: [],
        created_at: "2026-12-17T09:00:00Z",
      },
      {
        id: "MSG-2",
        conversation_id: "CONV-3001",
        customer_id: "CUST-1001",
        sender: "ai",
        content: "Let's skip restarting and try resetting your account synchronization token.",
        recalled_memories: [],
        hindsight_retained: true,
        hindsight_degraded: false,
        suggested_actions: [
          "Verify candidate fix: Reset account synchronization token",
          "Escalate to Tier-2 Engineering",
          "Mark solution as Worked",
          "Mark solution as Failed",
        ],
        created_at: "2026-12-17T09:01:00Z",
      },
    ],
  },
];

const MOCK_ATTEMPTS: TroubleshootingAttempt[] = [
  {
    id: "ATT-5001",
    customer_id: "CUST-1001",
    ticket_id: "TKT-2001",
    issue_category: "Sync & Storage",
    problem_summary: "Files failing to sync",
    solution_step: "Restarted CloudSync application",
    outcome: "failed",
    notes: "Stuck at 0%",
    retained_in_hindsight: true,
    created_at: "2026-12-10T10:00:00Z",
    verified_at: "2026-12-10T10:00:00Z",
  },
  {
    id: "ATT-5004",
    customer_id: "CUST-1001",
    ticket_id: "TKT-2001",
    issue_category: "Sync & Storage",
    problem_summary: "Files failing to sync",
    solution_step: "Reset account synchronization token",
    outcome: "success",
    notes: "Restored sync",
    retained_in_hindsight: true,
    created_at: "2026-12-11T10:00:00Z",
    verified_at: "2026-12-11T10:00:00Z",
  },
  {
    id: "ATT-5099",
    customer_id: "CUST-1001",
    ticket_id: "TKT-2003",
    issue_category: "Sync & Storage",
    problem_summary: "VPN reconnect stall",
    solution_step: "Enable Zscaler split-tunnel bypass",
    outcome: "suggested",
    notes: "Awaiting confirmation",
    retained_in_hindsight: true,
    created_at: "2026-12-16T10:00:00Z",
    verified_at: null,
  },
];

beforeEach(() => {
  vi.restoreAllMocks();
});

describe("RecallDesk Sidebar Navigation", () => {
  it("renders all required hackathon pages and live status indicators", () => {
    const onNavigate = vi.fn();
    render(
      <Sidebar
        activePage="dashboard"
        onNavigate={onNavigate}
        health={{
          status: "healthy",
          database: "connected",
          hindsight_status: "connected",
          hindsight_url: "https://api.hindsight.ai",
          hindsight_mode: "cloud",
          hindsight_detail: "Hindsight reachable",
          groq_status: "connected",
          groq_model: "openai/gpt-oss-120b",
          app_env: "development",
        }}
        mobileOpen={false}
        onCloseMobile={vi.fn()}
      />
    );

    expect(screen.getByText("RecallDesk AI")).toBeInTheDocument();
    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.getByText("AI Support")).toBeInTheDocument();
    expect(screen.getByText("Customers")).toBeInTheDocument();
    expect(screen.getByText("Tickets")).toBeInTheDocument();
    expect(screen.getByText("Memory Explorer")).toBeInTheDocument();
    expect(screen.getByText("AI Insights")).toBeInTheDocument();
    expect(screen.getByText("Demo Center")).toBeInTheDocument();
    expect(screen.getByText("Settings")).toBeInTheDocument();
  });
});

describe("SupportWorkspacePage", () => {
  it("renders suggested actions, protects verified working fixes from accidental failure marking, and records specific step outcomes", async () => {
    vi.spyOn(api, "listCustomers").mockResolvedValue(MOCK_CUSTOMERS);
    vi.spyOn(api, "listConversations").mockResolvedValue(MOCK_CONVERSATIONS);
    vi.spyOn(api, "getCustomerBrief").mockResolvedValue(MOCK_BRIEF);
    vi.spyOn(api, "listResolutions").mockResolvedValue(MOCK_ATTEMPTS);
    const updateResSpy = vi.spyOn(api, "updateResolution").mockResolvedValue({
      ...MOCK_ATTEMPTS[2],
      outcome: "failed",
    });
    const recordResSpy = vi.spyOn(api, "recordResolution").mockResolvedValue({
      id: "ATT-NEW",
      customer_id: "CUST-1001",
      issue_category: "Sync & Storage",
      problem_summary: "Recurring sync stall",
      solution_step: "Rebuilt local sync index",
      outcome: "success",
      retained_in_hindsight: true,
      created_at: "2026-12-17T10:00:00Z",
    });
    const escalateSpy = vi.spyOn(api, "escalateToBand").mockResolvedValue({
      customer_id: "CUST-1001",
      ticket_id: "TKT-2003",
      escalated_locally: true,
      band_sent: false,
      band_status: "unconfigured",
      detail: "BAND_API_KEY is not configured.",
      sanitized_summary: "Tier-2 Escalation",
      redacted_fields: [],
    });

    render(<SupportWorkspacePage initialCustomerId="CUST-1001" />);

    // Suggested actions from AI message render in chat
    expect(await screen.findByText("Suggested Actions")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Verify candidate fix: Reset account synchronization token" })
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Escalate to Tier-2 Engineering" })).toBeInTheDocument();

    // Verified, failed, and unverified badges render in Customer Brief
    expect(screen.getByText("Verified Worked")).toBeInTheDocument();
    expect(screen.getByText("Do Not Repeat")).toBeInTheDocument();
    expect(screen.getByText("Unverified")).toBeInTheDocument();

    const stepSelect = screen.getByLabelText("Select troubleshooting step");

    // Select verified working resolution -> Mark Failed must be disabled & clicking suggested action must block
    fireEvent.change(stepSelect, { target: { value: "Reset account synchronization token" } });
    const markFailedBtn = screen.getByRole("button", { name: "Mark Failed" });
    expect(markFailedBtn).toBeDisabled();
    expect(
      screen.getByText(/Verified working solution is protected from accidental failure marking/i)
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Mark solution as Failed" }));
    expect(
      await screen.findByText(/Protected: 'Reset account synchronization token' is a verified working solution/i)
    ).toBeInTheDocument();
    expect(updateResSpy).not.toHaveBeenCalled();
    expect(recordResSpy).not.toHaveBeenCalled();

    // Select the failed step -> Mark Worked must be disabled so failed steps cannot be reported as verified fixes
    fireEvent.change(stepSelect, { target: { value: "Restarted CloudSync application" } });
    const markWorkedBtn = screen.getByRole("button", { name: "Mark Worked" });
    expect(markWorkedBtn).toBeDisabled();
    expect(
      screen.getByText(/Failed troubleshooting step cannot be reported as a verified fix/i)
    ).toBeInTheDocument();

    // Select the unverified recommendation -> Mark Failed is enabled and updates that exact attempt
    fireEvent.change(stepSelect, { target: { value: "Enable Zscaler split-tunnel bypass" } });
    expect(markFailedBtn).not.toBeDisabled();
    fireEvent.click(markFailedBtn);

    await waitFor(() => {
      expect(updateResSpy).toHaveBeenCalledWith("ATT-5099", {
        outcome: "failed",
        notes: "Marked as failed by agent in AI Support Workspace",
      });
    });

    // Enter a custom step and mark worked
    fireEvent.change(stepSelect, { target: { value: "__custom__" } });
    fireEvent.change(screen.getByLabelText("Custom troubleshooting step"), {
      target: { value: "Rebuilt local sync index" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Mark Worked" }));

    await waitFor(() => {
      expect(recordResSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_id: "CUST-1001",
          solution_step: "Rebuilt local sync index",
          outcome: "success",
        })
      );
    });

    // Tier-2 / Band AI escalation action
    fireEvent.click(screen.getByRole("button", { name: "Escalate Tier-2" }));
    await waitFor(() => {
      expect(escalateSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          customer_id: "CUST-1001",
          ticket_id: "TKT-2003",
        })
      );
    });
    expect(
      await screen.findByText(/Escalated ticket TKT-2003 locally in RecallDesk/i)
    ).toBeInTheDocument();
  });
});

describe("DemoCenterPage", () => {
  it("uses current customer and prompt without stale closure and handles errors", async () => {
    vi.spyOn(api, "listCustomers").mockResolvedValue(MOCK_CUSTOMERS);
    const compareSpy = vi.spyOn(api, "compareMemory").mockResolvedValue({
      customer_id: "CUST-1002",
      customer_name: "Marcus Vance",
      query: "Custom billing question",
      stateless_response: "Generic stateless reply",
      memory_enabled_response: "Memory-grounded reply",
      recalled_memories: [],
      hindsight_reflection: null,
      hindsight_degraded: false,
      degraded_reason: null,
      llm_mode: "groq",
      highlights: {
        remembered_context: ["Avoid portal retry"],
        avoided_repeated_troubleshooting: ["Automatic payment retry via self-serve portal"],
        personalized_recommendations: ["Executive summary first"],
        referenced_past_issues: ["TKT-2004"],
        hindsight_memories_used: 2,
      },
    });

    const selectCustomer = vi.fn();
    const navigate = vi.fn();
    render(<DemoCenterPage onSelectCustomer={selectCustomer} onNavigate={navigate} />);

    const customerSelect = await screen.findByLabelText("Comparison customer");
    await waitFor(() =>
      expect(within(customerSelect).getByRole("option", { name: /Marcus Vance/ })).toBeInTheDocument()
    );

    // Change customer & prompt, then click Compare Responses
    fireEvent.change(customerSelect, { target: { value: "CUST-1002" } });
    fireEvent.change(screen.getByLabelText("Comparison support prompt"), {
      target: { value: "Custom billing question" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Compare Responses" }));

    await waitFor(() => {
      expect(compareSpy).toHaveBeenCalledWith({
        customer_id: "CUST-1002",
        message: "Custom billing question",
      });
    });
    expect(await screen.findByText("Memory-grounded reply")).toBeInTheDocument();

    // The guided 60-second scenario walks the operator through real support/outcome actions.
    fireEvent.click(screen.getByRole("button", { name: /Open First Interaction/i }));
    expect(selectCustomer).toHaveBeenCalledWith("CUST-1006");
    expect(navigate).toHaveBeenCalledWith("support");
    expect(screen.getByText(/Record the Failed Step/i)).toBeInTheDocument();
    expect(screen.getByText(/Recall in a New Conversation/i)).toBeInTheDocument();
    expect(screen.getByText(/Verify the Recalled Fix/i)).toBeInTheDocument();

    // API failure handling
    compareSpy.mockRejectedValueOnce(new Error("Comparison service unavailable"));
    fireEvent.click(screen.getByRole("button", { name: "Compare Responses" }));
    expect(await screen.findByText("Comparison service unavailable")).toBeInTheDocument();
  });
});

describe("MemoryExplorerPage", () => {
  it("requires confirmation before Reset Bank, supports cancel, refreshes on delete, and handles API errors", async () => {
    vi.spyOn(api, "listCustomers").mockResolvedValue(MOCK_CUSTOMERS);
    const getBankSpy = vi.spyOn(api, "getBankMemories").mockResolvedValue({
      customer_id: "CUST-1001",
      bank_id: "recalldesk_cust_CUST-1001",
      degraded: false,
      degraded_reason: null,
      items: [],
    });
    vi.spyOn(api, "getCustomerTimeline").mockResolvedValue([]);
    vi.spyOn(api, "getMemoryLogs").mockResolvedValue([]);
    const deleteSpy = vi.spyOn(api, "deleteBankMemories");

    render(<MemoryExplorerPage initialCustomerId="CUST-1001" />);

    await waitFor(() => expect(getBankSpy).toHaveBeenCalledWith("CUST-1001", undefined));

    // Filter bank units passes search query to API
    fireEvent.change(screen.getByLabelText("Search bank units"), {
      target: { value: "sync" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    await waitFor(() => expect(getBankSpy).toHaveBeenCalledWith("CUST-1001", "sync"));

    // Click Reset Bank -> opens confirmation modal showing customer & bank ID
    fireEvent.click(screen.getByRole("button", { name: "Reset Bank" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText("Confirm Hindsight Bank Reset")).toBeInTheDocument();
    expect(within(dialog).getByText("recalldesk_cust_CUST-1001")).toBeInTheDocument();

    // Cancel -> does NOT delete
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(deleteSpy).not.toHaveBeenCalled();

    // Confirm -> calls deleteBankMemories, refreshes data, shows success
    deleteSpy.mockResolvedValueOnce({
      customer_id: "CUST-1001",
      bank_id: "recalldesk_cust_CUST-1001",
      deleted: true,
      detail: "Hindsight customer memory bank deleted.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Bank" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Reset Bank" }));

    await waitFor(() => expect(deleteSpy).toHaveBeenCalledWith("CUST-1001"));
    expect(
      await screen.findByText(/Successfully reset Hindsight bank recalldesk_cust_CUST-1001 for Sarah Mitchell/i)
    ).toBeInTheDocument();
    expect(getBankSpy).toHaveBeenCalledTimes(3);

    // API failure (deleted: false) -> displays error without claiming deletion succeeded
    deleteSpy.mockResolvedValueOnce({
      customer_id: "CUST-1001",
      bank_id: "recalldesk_cust_CUST-1001",
      deleted: false,
      detail: "Hindsight is not configured; cannot delete remote bank.",
    });
    fireEvent.click(screen.getByRole("button", { name: "Reset Bank" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Reset Bank" }));

    expect(
      await screen.findByText("Hindsight is not configured; cannot delete remote bank.")
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Successfully reset Hindsight bank/i)
    ).not.toBeInTheDocument();
  });
});
