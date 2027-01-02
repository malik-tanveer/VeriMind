import React from "react";
import { FileText, Hash, Table2 } from "lucide-react";
import type { EvidenceChunk } from "../../types";

export function formatCitation(e: EvidenceChunk): string {
  if (e.source_label) return e.source_label;
  const parts = [
    e.filename || e.source || "Source",
    e.page != null ? `p.${e.page}` : null,
    e.sheet ? `${e.sheet}` : null,
    e.row != null ? `row ${e.row}` : e.row_start != null ? `row ${e.row_start}` : null,
    e.section ? e.section : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

export function EvidenceCard({
  item,
  index,
}: {
  item: EvidenceChunk;
  index?: number;
  key?: React.Key;
}) {
  const isTable = item.content_type === "table";
  const matchPct =
    item.relevance != null
      ? Math.round(item.relevance * 100)
      : item.lexical_overlap != null
      ? Math.round(item.lexical_overlap * 100)
      : null;

  return (
    <article className="wb-surface rounded-xl p-4 transition-colors hover:border-[var(--border-strong)]">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-[var(--ink-secondary)]">
          {index != null && (
            <span className="font-mono-tech inline-flex h-5 min-w-5 items-center justify-center rounded bg-[var(--accent-soft)] px-1.5 text-[10px] font-semibold text-[var(--accent)]">
              {index}
            </span>
          )}
          {isTable ? (
            <Table2 className="h-3.5 w-3.5 text-[var(--accent)]" />
          ) : (
            <FileText className="h-3.5 w-3.5 text-[var(--accent)]" />
          )}
          <span className="font-mono-tech font-medium text-[var(--ink-primary)]">
            {formatCitation(item)}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {item.content_type && (
            <span className="font-mono-tech rounded border border-[var(--border-hairline)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] uppercase tracking-wider text-[var(--ink-muted)]">
              {item.content_type}
            </span>
          )}
          {matchPct != null && (
            <span className="font-mono-tech inline-flex items-center gap-0.5 text-[11px] font-medium text-[var(--accent)]">
              <Hash className="h-3 w-3" />
              {matchPct}% overlap
            </span>
          )}
        </div>
      </div>
      <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--ink-primary)]">
        {item.text}
      </p>
    </article>
  );
}
