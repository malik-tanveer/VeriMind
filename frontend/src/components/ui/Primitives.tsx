import React from "react";
import { motion } from "framer-motion";
import { AlertCircle, ArrowUpRight, Loader2 } from "lucide-react";

export function PageShell({
  eyebrow,
  title,
  description,
  actions,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
      className="mx-auto w-full max-w-[1440px] px-4 py-6 sm:px-6 md:px-10 md:py-8"
    >
      <header className="mb-7 flex flex-col gap-4 border-b border-[var(--border-hairline)] pb-6 md:flex-row md:items-end md:justify-between">
        <div className="max-w-3xl">
          {eyebrow && (
            <p className="font-mono-tech mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--accent)]">
              {eyebrow}
            </p>
          )}
          <h1 className="font-editorial text-3xl font-medium tracking-[-0.02em] text-[var(--ink-primary)] sm:text-4xl">
            {title}
          </h1>
          {description && (
            <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)] sm:text-[15px]">
              {description}
            </p>
          )}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
      </header>
      {children}
    </motion.div>
  );
}

export function StatusBadge({
  label,
  tone = "neutral",
  dot = false,
}: {
  label: string;
  tone?: "ok" | "warn" | "danger" | "neutral";
  dot?: boolean;
  key?: React.Key;
}) {
  const styles =
    tone === "ok"
      ? { color: "var(--ok-text)", backgroundColor: "var(--ok-bg)", borderColor: "var(--ok-border)" }
      : tone === "warn"
      ? { color: "var(--warn-text)", backgroundColor: "var(--warn-bg)", borderColor: "var(--warn-border)" }
      : tone === "danger"
      ? { color: "var(--danger-text)", backgroundColor: "var(--danger-bg)", borderColor: "var(--danger-border)" }
      : { color: "var(--neutral-text)", backgroundColor: "var(--neutral-bg)", borderColor: "var(--neutral-border)" };

  return (
    <span
      style={styles}
      className="font-mono-tech inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-wide"
    >
      {dot && (
        <span
          className="h-1.5 w-1.5 rounded-full"
          style={{ backgroundColor: styles.color }}
          aria-hidden
        />
      )}
      {label}
    </span>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="wb-subtle flex flex-col items-center justify-center rounded-xl px-6 py-12 text-center">
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--accent)]">
        <Icon className="h-5 w-5" />
      </div>
      <h3 className="font-editorial text-xl font-medium text-[var(--ink-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-sm leading-relaxed text-[var(--ink-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function LoadingState({ label = "Loading from API…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-12 text-sm text-[var(--ink-secondary)]">
      <Loader2 className="h-4 w-4 animate-spin text-[var(--accent)]" />
      <span>{label}</span>
    </div>
  );
}

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      style={{
        backgroundColor: "var(--danger-bg)",
        color: "var(--danger-text)",
        borderColor: "var(--danger-border)",
      }}
      className="flex flex-col gap-3 rounded-xl border px-4 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span className="leading-snug">{message}</span>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="wb-btn-secondary inline-flex shrink-0 items-center gap-1 rounded-md px-3 py-1.5 text-xs font-medium"
        >
          Retry
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
}

export function UnavailableNotice({
  title,
  reason,
}: {
  title: string;
  reason: string;
}) {
  return (
    <div className="wb-subtle rounded-lg border-dashed px-4 py-3 text-xs leading-relaxed text-[var(--ink-secondary)]">
      <span className="font-mono-tech mr-2 font-semibold uppercase tracking-wider text-[var(--warn-text)]">
        Unavailable
      </span>
      <strong className="font-medium text-[var(--ink-primary)]">{title}:</strong> {reason}
    </div>
  );
}
