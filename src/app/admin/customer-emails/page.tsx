"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { OutboxEmail } from "@/lib/store";
import s from "./emails.module.css";

const KIND_LABEL: Record<OutboxEmail["kind"], string> = {
  order_confirmation: "Order confirmed",
  order_dispatched: "Dispatched",
  order_delivered: "Delivered",
  chat_followup: "Chat follow-up",
  staff_alert: "Staff alert",
};

const STATUS_LABEL: Record<OutboxEmail["status"], string> = {
  sent: "Sent",
  demo: "Demo · not sent",
  failed: "Failed",
};

type Filter = "customer" | "staff" | "all";

function when(iso: string) {
  const d = new Date(iso);
  return d.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export default function CustomerEmailsPage() {
  const [emails, setEmails] = useState<OutboxEmail[]>([]);
  const [resend, setResend] = useState<boolean | null>(null);
  const [filter, setFilter] = useState<Filter>("customer");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/outbox", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setEmails(data.emails ?? []);
      setResend(!!data.resendConnected);
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const list = useMemo(
    () => emails.filter(e => filter === "all" || e.audience === filter),
    [emails, filter]
  );
  const selected = list.find(e => e.id === selectedId) ?? list[0] ?? null;

  const clear = async () => {
    if (!window.confirm("Clear the email log? This only removes the record here; it doesn't un-send anything.")) return;
    await fetch("/api/outbox", { method: "DELETE" });
    setEmails([]);
  };

  return (
    <>
      <div className="page-head">
        <h1>
          Customer emails<span>{emails.filter(e => e.audience === "customer").length} sent automatically</span>
        </h1>
        <div className="actions">
          <span className={`${s.pill} ${resend ? s.pillOk : s.pillWarn}`}>
            {resend === null ? "…" : resend ? "Delivering via Resend" : "Demo mode · Resend not connected"}
          </span>
          {emails.length > 0 && (
            <button className="btn ghost" onClick={clear}>
              Clear log
            </button>
          )}
        </div>
      </div>

      <div className="filters-bar">
        {(["customer", "staff", "all"] as Filter[]).map(f => (
          <button key={f} className={`btn sm ${filter === f ? "primary" : ""}`} onClick={() => setFilter(f)}>
            {f === "customer" ? "To customers" : f === "staff" ? "Staff alerts" : "All"}
          </button>
        ))}
      </div>

      <div className={s.wrap}>
        <aside className={s.list} aria-label="Emails">
          {list.length === 0 ? (
            <div className={s.empty}>
              {loaded ? (
                <>
                  <strong>No emails yet.</strong>
                  <p>
                    They appear here automatically when a customer places an order, an order is marked dispatched or
                    delivered, or a customer shares their email in WhatsApp or website chat.
                  </p>
                </>
              ) : (
                "Loading…"
              )}
            </div>
          ) : (
            list.map(e => (
              <button
                key={e.id}
                className={`${s.row} ${selected?.id === e.id ? s.active : ""}`}
                onClick={() => setSelectedId(e.id)}
              >
                <div className={s.rowTop}>
                  <span className={s.to}>{e.to}</span>
                  <span className={s.time}>{when(e.createdAt)}</span>
                </div>
                <div className={s.subject}>{e.subject}</div>
                <div className={s.badges}>
                  <span className={`${s.badge} ${s[e.kind] ?? ""}`}>{KIND_LABEL[e.kind]}</span>
                  <span className={`${s.badge} ${e.status === "failed" ? s.failed : e.status === "sent" ? s.sent : ""}`}>
                    {STATUS_LABEL[e.status]}
                  </span>
                </div>
              </button>
            ))
          )}
        </aside>

        <section className={s.preview} aria-label="Email preview">
          {selected ? (
            <>
              <div className={s.meta}>
                <div className={s.metaSubject}>{selected.subject}</div>
                <div className={s.metaLine}>
                  <span>To</span> {selected.to}
                </div>
                <div className={s.metaLine}>
                  <span>When</span> {when(selected.createdAt)}
                  {selected.ref && (
                    <>
                      {" · "}
                      <span>Ref</span> {selected.ref}
                    </>
                  )}
                </div>
                {selected.error && <p className="hint error">{selected.error}</p>}
              </div>
              <iframe
                key={selected.id}
                className={s.frame}
                title={`Email: ${selected.subject}`}
                srcDoc={selected.html}
                sandbox="allow-popups allow-popups-to-escape-sandbox"
              />
            </>
          ) : (
            <div className={s.empty}>Select an email to see it exactly as the customer does.</div>
          )}
        </section>
      </div>
    </>
  );
}
