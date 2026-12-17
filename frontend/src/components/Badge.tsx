import React from "react";

type Variant =
  | "neutral"
  | "info"
  | "success"
  | "warning"
  | "danger"
  | "violet";

const VARIANT_CLASSES: Record<Variant, string> = {
  neutral: "bg-slate-800/80 text-slate-300 border-slate-700/80",
  info: "bg-blue-500/15 text-blue-300 border-blue-500/30",
  success: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30",
  warning: "bg-amber-500/15 text-amber-300 border-amber-500/30",
  danger: "bg-rose-500/15 text-rose-300 border-rose-500/30",
  violet: "bg-violet-500/15 text-violet-300 border-violet-500/30",
};

export function Badge({
  children,
  variant = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  variant?: Variant;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${VARIANT_CLASSES[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function sentimentVariant(label: string): Variant {
  switch (label.toLowerCase()) {
    case "positive":
      return "success";
    case "frustrated":
      return "warning";
    case "critical":
      return "danger";
    default:
      return "neutral";
  }
}

export function statusVariant(status: string): Variant {
  switch (status.toLowerCase()) {
    case "resolved":
    case "active":
    case "connected":
      return "success";
    case "in progress":
    case "vip":
    case "onboarding":
      return "info";
    case "escalated":
    case "critical":
    case "at risk":
    case "degraded":
    case "authentication_failure":
    case "connection_failure":
    case "service_error":
      return "danger";
    case "open":
    case "unconfigured":
      return "warning";
    default:
      return "neutral";
  }
}

export function priorityVariant(priority: string): Variant {
  switch (priority.toLowerCase()) {
    case "urgent":
    case "critical":
      return "danger";
    case "high":
      return "warning";
    case "medium":
      return "info";
    default:
      return "neutral";
  }
}

export function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return iso;
  }
}
