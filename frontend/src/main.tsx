import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

type Workspace = { id: string; name: string };
type Evidence = {
  text: string;
  filename?: string;
  source?: string;
  page?: number;
  row?: number;
  sheet?: string;
  relevance?: number;
};

const API = "http://localhost:8000";

function cite(e: Evidence) {
  const parts = [
    e.filename || e.source,
    e.page != null ? `page ${e.page}` : null,
    e.sheet ? e.sheet : null,
    e.row != null ? `row ${e.row}` : null,
    e.relevance != null ? `${(e.relevance * 100).toFixed(0)}% match` : null,
  ].filter(Boolean);
  return parts.join(" · ");
}

function statusClass(status: string) {
  const s = status.toUpperCase();
  if (s.includes("CONFLICT") || s.includes("NOT FOUND")) return "danger";
  if (s.includes("PARTIALLY") || s.includes("VERIFIED")) return "ok";
  if (s.includes("REVIEW") || s.includes("WARN")) return "warn";
  return "muted";
}

function EvidenceList({ items }: { items: Evidence[] }) {
  if (!items?.length) return null;
  return (
    <>
      {items.map((e, i) => (
        <blockquote className="evidence" key={`${e.text.slice(0, 24)}-${i}`}>
          <p>{e.text}</p>
          <div className="cite">{cite(e)}</div>
        </blockquote>
      ))}
    </>
  );
}

function App() {
  const [spaces, setSpaces] = useState<Workspace[]>([]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [name, setName] = useState("My research");
  const [question, setQuestion] = useState("");
  const [claim, setClaim] = useState("");
  const [answer, setAnswer] = useState<{
    answer: string;
    method: string;
    evidence: Evidence[];
  } | null>(null);
  const [check, setCheck] = useState<{
    status: string;
    evidence?: Evidence[];
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [doc, setDoc] = useState<{
    filename: string;
    evidence_count: number;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [online, setOnline] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  async function refresh() {
    try {
      const res = await fetch(`${API}/api/workspaces`);
      setSpaces(await res.json());
      setOnline(true);
      setError("");
    } catch {
      setOnline(false);
      setError("Backend is not running at localhost:8000");
    }
  }

  useEffect(() => {
    refresh();
  }, []);

  async function create() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/workspaces`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.detail || "Could not create workspace");
      setWorkspaceId(data.id);
      await refresh();
    } catch (e: any) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function upload(file?: File | null) {
    if (!file || !workspaceId) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch(
        `${API}/api/workspaces/${workspaceId}/documents`,
        { method: "POST", body: form }
      );
      const data = await res.json();
      if (!res.ok) throw Error(data.detail || "Upload failed");
      setDoc(data);
    } catch (e: any) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
      setDragging(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function ask() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/workspaces/${workspaceId}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question, semantic: false }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.detail || "Search failed");
      setAnswer(data);
    } catch (e: any) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  async function verify() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${API}/api/workspaces/${workspaceId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claim }),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.detail || "Verify failed");
      setCheck(data);
    } catch (e: any) {
      setError(String(e.message || e));
    } finally {
      setBusy(false);
    }
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault();
    if (!workspaceId || busy) return;
    setDragging(false);
    upload(e.dataTransfer.files?.[0]);
  }

  return (
    <div className="app">
      <header className="brand rise">
        <div className="brand-mark">
          <span className="brand-orb" aria-hidden />
          <div className="meta">
            <span>SMIT Final Year Project</span>
            <span className={online ? "live" : undefined}>
              {online ? "Local API ready" : "API offline"}
            </span>
          </div>
        </div>
        <h1>VeriMind</h1>
        <p className="tagline">
          Evidence before answers — upload sources, inspect citations, and
          check claims against what you actually filed.
        </p>
      </header>

      <div className="workspace-bar rise rise-d1">
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          aria-label="Workspace name"
          placeholder="Workspace name"
        />
        <button type="button" disabled={busy || !name.trim()} onClick={create}>
          Create workspace
        </button>
        <select
          value={workspaceId}
          onChange={(e) => setWorkspaceId(e.target.value)}
          aria-label="Select workspace"
        >
          <option value="">Select workspace</option>
          {spaces.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>

      <section className={`panel rise rise-d2 ${busy ? "is-busy" : ""}`}>
        <div className="busy-bar" aria-hidden />
        <h2>Upload evidence</h2>
        <p className="hint">PDF, TXT, CSV, XLSX, JPG, PNG · max 20 MB</p>
        <div
          className={`file-zone ${dragging ? "is-drag" : ""} ${
            !workspaceId || busy ? "is-disabled" : ""
          }`}
          onDragOver={(e) => {
            e.preventDefault();
            if (workspaceId && !busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
        >
          <input
            ref={fileRef}
            disabled={!workspaceId || busy}
            type="file"
            accept=".pdf,.txt,.csv,.xlsx,.png,.jpg,.jpeg"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          <strong>
            {workspaceId
              ? "Drop a file here or click to browse"
              : "Create or select a workspace first"}
          </strong>
          <span>Extracted text keeps page, row, and sheet references</span>
        </div>
        {doc && (
          <div className="doc-toast">
            Processed <strong>{doc.filename}</strong> — {doc.evidence_count}{" "}
            evidence records ready
          </div>
        )}
      </section>

      <section className="panel rise rise-d3">
        <h2>Ask across workspace</h2>
        <p className="hint">Retrieve cited passages — not generated answers.</p>
        <div className="row">
          <input
            style={{ flex: "1 1 280px" }}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question about your sources"
            onKeyDown={(e) => {
              if (e.key === "Enter" && workspaceId && question && !busy) ask();
            }}
          />
          <button
            type="button"
            disabled={!workspaceId || busy || !question.trim()}
            onClick={ask}
          >
            Search evidence
          </button>
        </div>
        {answer && (
          <>
            <p className="method-line">
              {answer.answer} · {answer.method}
            </p>
            <EvidenceList items={answer.evidence || []} />
          </>
        )}
      </section>

      <section className="panel rise rise-d4">
        <h2>Verify a claim</h2>
        <p className="hint">
          Lexical overlap + numeric token check against uploaded evidence.
        </p>
        <div className="row">
          <input
            style={{ flex: "1 1 280px" }}
            value={claim}
            onChange={(e) => setClaim(e.target.value)}
            placeholder="Claim to check"
            onKeyDown={(e) => {
              if (e.key === "Enter" && workspaceId && claim && !busy) verify();
            }}
          />
          <button
            type="button"
            disabled={!workspaceId || busy || !claim.trim()}
            onClick={verify}
          >
            Verify
          </button>
        </div>
        {check && (
          <>
            <span className={`status ${statusClass(check.status)}`}>
              {check.status}
            </span>
            <EvidenceList items={check.evidence || []} />
          </>
        )}
      </section>

      <div className="toast-stack" aria-live="polite">
        {busy && (
          <div className="toast busy">
            <span className="spinner" />
            Processing…
          </div>
        )}
        {error && (
          <div className="toast error" role="alert">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(<App />);
