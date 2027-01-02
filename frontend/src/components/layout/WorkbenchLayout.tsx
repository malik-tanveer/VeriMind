import React, { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Compass,
  FileSearch,
  FileSpreadsheet,
  HelpCircle,
  Info,
  Library,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Scale,
  Sparkles,
  Sun,
  TableProperties,
  X,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { useWorkspace } from "../../context/WorkspaceContext";
import { extractApiError } from "../../services/api";

const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: Compass, exact: true },
  { to: "/sources", label: "Sources", icon: Library },
  { to: "/documents", label: "Document Lab", icon: FileSearch },
  { to: "/data", label: "Data Lab", icon: TableProperties },
  { to: "/nlp", label: "NLP Lab", icon: Sparkles },
  { to: "/evidence", label: "Evidence Room", icon: Scale },
  { to: "/assistant", label: "Research Assistant", icon: BookOpen },
  { to: "/reports", label: "Reports", icon: FileSpreadsheet },
];

const UTILITY_LINKS = [
  { to: "/about", label: "About", icon: Info },
  { to: "/help", label: "Help", icon: HelpCircle },
];

export function WorkbenchLayout() {
  const { theme, toggleTheme } = useTheme();
  const {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspaceId,
    apiOnline,
    systemStatus,
    refreshAll,
    createWorkspace,
  } = useWorkspace();
  const { notify } = useToast();
  const location = useLocation();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [newWsOpen, setNewWsOpen] = useState(false);
  const [wsName, setWsName] = useState("");
  const [wsDesc, setWsDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const currentNav =
    [...NAV_ITEMS, ...UTILITY_LINKS].find((n) =>
      "exact" in n && n.exact
        ? location.pathname === n.to
        : location.pathname.startsWith(n.to) && n.to !== "/"
    ) || NAV_ITEMS[0];

  async function handleCreateWorkspace(e: React.FormEvent) {
    e.preventDefault();
    if (!wsName.trim()) return;
    setCreating(true);
    try {
      const ws = await createWorkspace(wsName.trim(), wsDesc.trim());
      notify(`Workspace "${ws.name}" created.`, "success");
      setWsName("");
      setWsDesc("");
      setNewWsOpen(false);
    } catch (err) {
      notify(extractApiError(err, "Failed to create workspace."), "error");
    } finally {
      setCreating(false);
    }
  }

  function renderNavList(onNavigate?: () => void, isCollapsed = false) {
    return (
      <nav className="flex flex-1 flex-col gap-1 px-2.5 py-4" aria-label="Workbench navigation">
        {!isCollapsed && (
          <p className="font-mono-tech mb-1.5 px-2.5 text-[10px] font-medium uppercase tracking-[0.14em] text-[var(--ink-muted)]">
            Workbench
          </p>
        )}
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.exact}
              onClick={onNavigate}
              title={isCollapsed ? item.label : undefined}
              className={({ isActive }) =>
                [
                  "group relative flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                  isActive
                    ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] shadow-[0_1px_2px_rgba(27,28,30,0.06)] ring-1 ring-[var(--border-hairline)]"
                    : "text-[var(--ink-secondary)] hover:bg-[var(--bg-surface)]/60 hover:text-[var(--ink-primary)]",
                  isCollapsed ? "justify-center px-0" : "",
                ].join(" ")
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-[var(--accent)]"
                      aria-hidden
                    />
                  )}
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[var(--accent)]" : "text-[var(--ink-muted)] group-hover:text-[var(--ink-primary)]"
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </>
              )}
            </NavLink>
          );
        })}

        <div className="mt-auto border-t border-[var(--border-hairline)] pt-3">
          {UTILITY_LINKS.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={onNavigate}
                title={isCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  [
                    "flex items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                    isActive
                      ? "bg-[var(--bg-surface)] text-[var(--accent)]"
                      : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)]",
                    isCollapsed ? "justify-center px-0" : "",
                  ].join(" ")
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isCollapsed && <span>{item.label}</span>}
              </NavLink>
            );
          })}
        </div>
      </nav>
    );
  }

  return (
    <div className="flex min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop sidebar rail */}
      <aside
        className={`no-print wb-rail sticky top-0 hidden h-screen shrink-0 flex-col border-r transition-[width] duration-200 lg:flex ${
          collapsed ? "w-[68px]" : "w-[244px]"
        }`}
      >
        <div
          className={`flex h-[60px] items-center border-b border-[var(--border-hairline)] px-4 ${
            collapsed ? "justify-center px-2" : "justify-between"
          }`}
        >
          {!collapsed && (
            <NavLink to="/" className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] font-editorial text-base font-semibold text-[#fffdfa]">
                V
              </span>
              <div className="leading-none">
                <div className="font-editorial text-lg font-semibold tracking-[-0.02em] text-[var(--ink-primary)]">
                  VeriMind
                </div>
                <div className="font-mono-tech mt-0.5 text-[9.5px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  Workbench
                </div>
              </div>
            </NavLink>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="rounded-md p-1.5 text-[var(--ink-muted)] transition-colors hover:bg-[var(--bg-surface)] hover:text-[var(--ink-primary)]"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>
        {renderNavList(undefined, collapsed)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/40 lg:hidden"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -260 }}
              animate={{ x: 0 }}
              exit={{ x: -260 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="wb-rail fixed inset-y-0 left-0 z-50 flex w-[256px] flex-col border-r shadow-xl lg:hidden"
            >
              <div className="flex h-[60px] items-center justify-between border-b border-[var(--border-hairline)] px-4">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[var(--accent)] font-editorial text-base font-semibold text-[#fffdfa]">
                    V
                  </span>
                  <span className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
                    VeriMind
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileOpen(false)}
                  aria-label="Close navigation menu"
                  className="rounded-md p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              {renderNavList(() => setMobileOpen(false))}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Main workspace column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top utility bar */}
        <header className="no-print sticky top-0 z-30 flex h-[60px] items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--bg-canvas)]/92 px-4 backdrop-blur sm:px-6 md:px-10">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-md p-1.5 text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="hidden items-center gap-2 text-xs text-[var(--ink-muted)] sm:flex">
              <span className="font-mono-tech uppercase tracking-[0.1em]">VeriMind</span>
              <span>/</span>
              <span className="font-medium text-[var(--ink-primary)]">{currentNav.label}</span>
            </div>
            <span className="font-editorial text-lg font-medium text-[var(--ink-primary)] sm:hidden">
              {currentNav.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5">
            {/* Active Workspace selector */}
            <div className="flex items-center gap-1.5">
              <select
                value={activeWorkspaceId}
                onChange={(e) => setActiveWorkspaceId(e.target.value)}
                aria-label="Active workspace"
                className="wb-input h-8 max-w-[140px] px-2.5 text-xs font-medium sm:max-w-[200px]"
              >
                <option value="">No workspace</option>
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} ({w.document_count})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setNewWsOpen(true)}
                aria-label="Create new workspace"
                title="Create new workspace"
                className="wb-btn-secondary inline-flex h-8 items-center gap-1 rounded-md px-2.5 text-xs font-medium"
              >
                <Plus className="h-3.5 w-3.5" />
                <span className="hidden md:inline">New</span>
              </button>
            </div>

            {/* Live API status */}
            <button
              type="button"
              onClick={() => refreshAll()}
              title={
                apiOnline
                  ? `API v${systemStatus?.api.version || "?"} online — click to refresh`
                  : "API offline — click to retry"
              }
              className="hidden h-8 items-center gap-1.5 rounded-full border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-2.5 text-[11px] font-medium text-[var(--ink-secondary)] transition-colors hover:border-[var(--border-strong)] sm:inline-flex"
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOnline ? "bg-[var(--ok-text)]" : "bg-[var(--danger-text)]"
                }`}
              />
              <span className="font-mono-tech">{apiOnline ? "API live" : "Offline"}</span>
              <RefreshCw className="h-3 w-3 opacity-60" />
            </button>

            {/* Theme toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
              className="wb-btn-secondary inline-flex h-8 w-8 items-center justify-center rounded-md"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
      </div>

      {/* Create Workspace Modal */}
      <AnimatePresence>
        {newWsOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-black/40 backdrop-blur-[1px]"
              onClick={() => setNewWsOpen(false)}
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              className="wb-surface relative w-full max-w-md rounded-xl p-6"
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-ws-title"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div>
                  <h2 id="create-ws-title" className="font-editorial text-2xl font-medium">
                    New workspace
                  </h2>
                  <p className="mt-1 text-xs text-[var(--ink-secondary)]">
                    Isolates uploaded sources, chunks, cleaning history, and ML runs in SQLite.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setNewWsOpen(false)}
                  aria-label="Close modal"
                  className="rounded p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <form onSubmit={handleCreateWorkspace} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Workspace name
                  </label>
                  <input
                    required
                    maxLength={120}
                    value={wsName}
                    onChange={(e) => setWsName(e.target.value)}
                    placeholder="e.g. FYP Literature & Financials"
                    className="wb-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--ink-secondary)]">
                    Description (optional)
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={wsDesc}
                    onChange={(e) => setWsDesc(e.target.value)}
                    placeholder="Scope of documents and verification goals"
                    className="wb-input w-full px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setNewWsOpen(false)}
                    className="wb-btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating || !wsName.trim()}
                    className="wb-btn-primary rounded-lg px-4 py-2 text-sm font-medium"
                  >
                    {creating ? "Creating…" : "Create workspace"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
