export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatNumber(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat().format(n);
}

export function statusTone(status: string): "ok" | "warn" | "danger" | "neutral" {
  const s = (status || "").toUpperCase();
  if (s.includes("CONFLICT") || s.includes("ERROR") || s.includes("NOT FOUND") || s.includes("OFFLINE")) {
    return "danger";
  }
  if (s.includes("CORROBORATED") || s === "OK" || s === "READY" || s === "FOUND" || s === "EXECUTED_BASELINE") {
    return "ok";
  }
  if (s.includes("REVIEW") || s.includes("PARTIAL") || s.includes("WARN") || s.includes("HIGH") || s.includes("MEDIUM")) {
    return "warn";
  }
  return "neutral";
}
