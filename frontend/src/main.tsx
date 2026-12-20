import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";
type WS = { id: string; name: string };
type Ev = {
  text: string;
  filename?: string;
  source?: string;
  page?: number;
  row?: number;
  sheet?: string;
  relevance?: number;
};
const API = "http://localhost:8000";
function App() {
  const [spaces, S] = useState<WS[]>([]),
    [wid, W] = useState(""),
    [name, N] = useState("My research"),
    [q, Q] = useState(""),
    [claim, C] = useState(""),
    [answer, A] = useState<any>(),
    [check, V] = useState<any>(),
    [busy, B] = useState(false),
    [error, E] = useState(""),
    [doc, D] = useState<any>();
  async function refresh() {
    try {
      S(await (await fetch(API + "/api/workspaces")).json());
    } catch {
      E("Backend is not running at localhost:8000");
    }
  }
  useEffect(() => {
    refresh();
  }, []);
  async function create() {
    B(true);
    try {
      let r = await fetch(API + "/api/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      let x = await r.json();
      if (!r.ok) throw Error(x.detail);
      W(x.id);
      await refresh();
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function upload(f?: File) {
    if (!f || !wid) return;
    B(true);
    E("");
    try {
      let d = new FormData();
      d.append("file", f);
      let r = await fetch(`${API}/api/workspaces/${wid}/documents`, {
        method: "POST",
        body: d,
      });
      let x = await r.json();
      if (!r.ok) throw Error(x.detail);
      D(x);
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function ask() {
    B(true);
    try {
      let r = await fetch(`${API}/api/workspaces/${wid}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: q, semantic: false }),
      });
      let x = await r.json();
      if (!r.ok) throw Error(x.detail);
      A(x);
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function verify() {
    B(true);
    try {
      let r = await fetch(`${API}/api/workspaces/${wid}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ claim }),
      });
      let x = await r.json();
      if (!r.ok) throw Error(x.detail);
      V(x);
    } catch (e: any) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  return (
    <main>
      <aside>
        <h2>VeriMind</h2>
        <p>Evidence workspace</p>
        <nav>
          Workspaces
          <br />
          <br />
          Document intelligence
          <br />
          <br />
          Verification
          <br />
          <br />
          Analytics
        </nav>
      </aside>
      <section>
        <header>
          <small>SMIT FINAL YEAR PROJECT</small>
          <h1>Evidence before answers.</h1>
          <p>
            Upload source files, inspect extracted evidence, and compare claims
            across sources.
          </p>
        </header>
        <article>
          <h2>Workspaces</h2>
          <div className="row">
            <input
              value={name}
              onChange={(e) => N(e.target.value)}
              aria-label="Workspace name"
            />
            <button disabled={busy} onClick={create}>
              Create workspace
            </button>
            <select value={wid} onChange={(e) => W(e.target.value)}>
              <option value="">Select workspace</option>
              {spaces.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
        </article>
        <article>
          <h2>Upload evidence</h2>
          <p>PDF, TXT, CSV, XLSX, JPG, PNG · maximum 20 MB</p>
          <input
            disabled={!wid || busy}
            type="file"
            accept=".pdf,.txt,.csv,.xlsx,.png,.jpg,.jpeg"
            onChange={(e) => upload(e.target.files?.[0])}
          />
          {doc && (
            <p>
              Processed {doc.filename}: {doc.evidence_count} evidence records
            </p>
          )}
        </article>
        <article>
          <h2>Ask across workspace</h2>
          <div className="row">
            <input
              value={q}
              onChange={(e) => Q(e.target.value)}
              placeholder="Ask a question"
            />
            <button disabled={!wid || busy || !q} onClick={ask}>
              Search evidence
            </button>
          </div>
          {answer && (
            <>
              <p>
                {answer.answer} · {answer.method}
              </p>
              {answer.evidence.map((x: Ev, i: number) => (
                <blockquote key={i}>
                  {x.text}
                  <small>
                    {x.filename || x.source}
                    {x.page ? ` · page ${x.page}` : ""}
                    {x.sheet ? ` · ${x.sheet}` : ""}
                    {x.row ? ` · row ${x.row}` : ""}
                  </small>
                </blockquote>
              ))}
            </>
          )}
        </article>
        <article>
          <h2>Verify a claim</h2>
          <div className="row">
            <input
              value={claim}
              onChange={(e) => C(e.target.value)}
              placeholder="Claim to check"
            />
            <button disabled={!wid || busy || !claim} onClick={verify}>
              Verify
            </button>
          </div>
          {check && (
            <>
              <p className="status">{check.status}</p>
              {check.evidence?.map((x: Ev, i: number) => (
                <blockquote key={i}>
                  {x.text}
                  <small>
                    {x.filename || x.source}
                    {x.page ? ` · page ${x.page}` : ""}
                    {x.row ? ` · row ${x.row}` : ""}
                  </small>
                </blockquote>
              ))}
            </>
          )}
        </article>
        {busy && <p>Processing…</p>}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
