"use client";

import { useRef, useState } from "react";
import type { CatalogueList, CatalogueState } from "@/lib/catalogue";

const LIST_LABELS: Record<CatalogueList, string> = {
  phoneDeals: "Contract deals",
  phoneModels: "Models",
  simOnlyPlans: "SIM only",
  simFreePhones: "SIM-free",
  refurbPhones: "Refurbished",
};

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
    : "—";

const MONEY_FIELDS = new Set(["monthly", "upfront", "fromMonthly", "price", "simFreePrice", "totalCost", "simFreeFrom", "cashback"]);

const show = (field: string, v: unknown) =>
  v === undefined
    ? "—"
    : typeof v === "number" && MONEY_FIELDS.has(field)
    ? `£${v % 1 ? v.toFixed(2) : v}`
    : typeof v === "string" || typeof v === "number"
    ? String(v)
    : JSON.stringify(v);

async function post(body: unknown) {
  const res = await fetch("/api/catalogue", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
}

/** Live version line + Sync / Import / Export / Rollback, and the draft review panel when a draft exists. */
export function CatalogueControls({ state, onChange }: { state: CatalogueState | null; onChange: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string; details?: string[] } | null>(null);
  const [open, setOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (label: string, body: unknown, success: (d: Record<string, unknown>) => string) => {
    setBusy(label);
    setMessage(null);
    try {
      const { ok, data } = await post(body);
      if (ok) {
        setMessage({ kind: "ok", text: success(data) });
        onChange();
      } else {
        setMessage({ kind: "err", text: data.error ?? "Request failed", details: data.errors });
      }
    } finally {
      setBusy(null);
    }
  };

  const onFile = async (file: File) => {
    let catalogue: unknown;
    try {
      catalogue = JSON.parse(await file.text());
    } catch {
      setMessage({ kind: "err", text: `${file.name} isn't valid JSON.` });
      return;
    }
    await run("import", { action: "import", catalogue, note: file.name }, d => {
      const t = d.totals as { added: number; removed: number; changed: number } | undefined;
      return `Draft created from ${file.name}${t ? `: ${t.added} added, ${t.removed} removed, ${t.changed} changed` : ""}. Review it below, then publish.`;
    });
    setOpen(true);
  };

  if (!state) return null;
  const { live, draft, previous } = state;

  return (
    <div style={{ borderBottom: "1px solid var(--line)", background: "var(--paper-2)" }}>
      <div style={{ padding: "10px 20px", display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", fontSize: 12 }}>
        <span className="mono" style={{ color: "var(--muted)" }}>
          LIVE v{live.version} · {live.source === "seed" ? "built-in snapshot" : live.source}
          {live.publishedAt ? ` · published ${when(live.publishedAt)}${live.publishedBy ? ` by ${live.publishedBy}` : ""}` : ""}
        </span>
        {draft && (
          <button className="chip on" onClick={() => setOpen(v => !v)}>
            Draft v{draft.version} waiting · {draft.diff.totals.added + draft.diff.totals.removed + draft.diff.totals.changed} changes
          </button>
        )}
        <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
          <button
            className="btn"
            disabled={!!busy}
            onClick={() => run("sync", { action: "sync" }, () => "Sync finished. Review the draft below.")}
          >
            {busy === "sync" ? "Syncing…" : "Sync from Fonehouse"}
          </button>
          <button className="btn" disabled={!!busy} onClick={() => fileRef.current?.click()}>
            {busy === "import" ? "Importing…" : "Import JSON"}
          </button>
          <a className="btn" href="/api/catalogue?format=json">
            Export JSON
          </a>
          {previous && (
            <button
              className="btn"
              disabled={!!busy}
              onClick={() => {
                if (confirm(`Roll the live catalogue back to v${previous.version}? The bot starts quoting it within a minute.`)) {
                  run("rollback", { action: "rollback" }, d => `Rolled back. Live is now v${d.version}.`);
                }
              }}
            >
              Roll back to v{previous.version}
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={e => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) onFile(f);
            }}
          />
        </span>
      </div>

      {message && (
        <div
          style={{
            padding: "8px 20px",
            fontSize: 12,
            color: message.kind === "ok" ? "var(--ok)" : "var(--signal)",
            borderTop: "1px solid var(--line)",
          }}
        >
          {message.text}
          {message.details?.length ? (
            <ul style={{ margin: "6px 0 0 16px" }}>
              {message.details.map(d => (
                <li key={d}>{d}</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}

      {draft && open && (
        <div style={{ padding: "12px 20px 16px", borderTop: "1px solid var(--line)", fontSize: 13 }}>
          <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 10 }}>
            <strong>
              Draft v{draft.version} from {draft.source}
              {draft.note ? ` (${draft.note})` : ""} · {when(draft.createdAt)}
            </strong>
            <span className="mono" style={{ color: "var(--muted)", fontSize: 11 }}>
              +{draft.diff.totals.added} −{draft.diff.totals.removed} ~{draft.diff.totals.changed} · prices ↑{draft.diff.totals.priceUp} ↓
              {draft.diff.totals.priceDown}
            </span>
            <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              <button
                className="btn"
                disabled={!!busy}
                onClick={() => run("discard", { action: "discard" }, () => "Draft discarded.")}
              >
                Discard
              </button>
              <button
                className="btn primary"
                disabled={!!busy}
                onClick={() => {
                  if (confirm("Publish this draft? The bot, storefront and admin switch to it within a minute.")) {
                    run("publish", { action: "publish" }, d => `Published. Live is now v${d.version}.`);
                  }
                }}
              >
                {busy === "publish" ? "Publishing…" : "Publish draft"}
              </button>
            </span>
          </div>

          {(Object.keys(LIST_LABELS) as CatalogueList[]).map(list => {
            const d = draft.diff[list];
            if (!d.added.length && !d.removed.length && !d.changed.length) return null;
            return (
              <details key={list} style={{ marginBottom: 8 }} open={d.changed.length + d.added.length + d.removed.length <= 15}>
                <summary style={{ cursor: "pointer" }}>
                  {LIST_LABELS[list]} · {live.counts[list]} → {draft.counts[list]} rows ·{" "}
                  <span className="mono">
                    +{d.added.length} −{d.removed.length} ~{d.changed.length}
                  </span>
                </summary>
                <ul style={{ margin: "6px 0 0 16px", lineHeight: 1.6 }}>
                  {d.changed.map(c => (
                    <li key={`c-${c.key}`}>
                      {c.label}:{" "}
                      {c.fields.map(f => (
                        <span key={f.field} className="mono" style={{ marginRight: 10 }}>
                          {f.field} {show(f.field, f.before)} → <strong>{show(f.field, f.after)}</strong>
                        </span>
                      ))}
                    </li>
                  ))}
                  {d.added.map(a => (
                    <li key={`a-${a.key}`} style={{ color: "var(--ok)" }}>
                      + {a.label}
                    </li>
                  ))}
                  {d.removed.map(r => (
                    <li key={`r-${r.key}`} style={{ color: "var(--signal)" }}>
                      − {r.label}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
}
