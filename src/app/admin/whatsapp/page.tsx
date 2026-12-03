"use client";

import Link from "next/link";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import s from "./whatsapp.module.css";

type Msg = { from: "client" | "bot" | "agent"; text: string; time: string; meta?: string };
type Thread = { id: string; status: "bot" | "human" | "waiting" | "closed"; tags?: string[]; messages?: Msg[] };
type Status = {
  provider: "meta" | "twilio" | null;
  webhookUrl: string;
  checks: { claude: boolean; metaSecret: boolean; verifyToken: boolean; publicUrl: boolean; storage: boolean };
};
type LogItem = { time: string; text: string; action: string; escalated: boolean };

const CUSTOMERS = [
  { key: "new", label: "New UK customer", name: "Olivia Hughes", phone: "+44 7700 900417" },
  { key: "order", label: "Chloe (has an order)", name: "Chloe Bennett", phone: "+44 7700 900883" },
  { key: "intl", label: "Non-UK number", name: "Bilal Khan", phone: "+92 300 1234567" },
];

const CHIPS: { label: string; text?: string; kind?: string }[] = [
  { label: "Hi" },
  { label: "1" },
  { label: "2" },
  { label: "4" },
  { label: "5" },
  { label: "iPhone 17 deals?" },
  { label: "Where is my order?" },
  { label: "3UK-712853" },
  { label: "How do I keep my number?" },
  { label: "✉ Share email", text: "my email is customer@example.com" },
  { label: "I lost my job and can't afford my bill" },
  { label: "STOP" },
  { label: "START" },
  { label: "📷 Photo", text: "", kind: "image" },
  { label: "🎤 Voice note", text: "", kind: "audio" },
];

const ACTION_LABEL: Record<string, string> = {
  welcome: "Welcome, privacy notice and menu",
  menu: "Showed the menu",
  opt_out: "Opted out of marketing (STOP)",
  opt_in: "Opted back in (START)",
  queued_for_human: "Person has this chat: bot stayed quiet",
  media_not_supported: "Photo or voice note: asked for text",
  handoff: "Handed to an advisor",
  ask_order_number: "Asked for the order number",
  order_status: "Looked up the order (number checked)",
  vulnerable_handoff: "Possible vulnerable customer: priority handoff",
  bot_reply: "Answered from the catalogue / Claude",
  bot_escalated: "Escalation rule: handed to an advisor",
  chat_followup_email: "Emailed the chat summary and deals",
};

const last10 = (p: string) => p.replace(/[^0-9]/g, "").slice(-10);

/** WhatsApp markup: *bold*, _italic_, line breaks. */
function waText(text: string): ReactNode {
  const clean = text.replace(/\*\*/g, "*");
  return clean.split("\n").map((line, i) => (
    <Fragment key={i}>
      {i > 0 && <br />}
      {line.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, j) =>
        /^\*[^*]+\*$/.test(part) ? (
          <strong key={j}>{part.slice(1, -1)}</strong>
        ) : /^_[^_]+_$/.test(part) ? (
          <em key={j}>{part.slice(1, -1)}</em>
        ) : (
          part
        )
      )}
    </Fragment>
  ));
}

export default function WhatsAppAgentPage() {
  const [customer, setCustomer] = useState(CUSTOMERS[0]);
  const [thread, setThread] = useState<Thread | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [log, setLog] = useState<LogItem[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const sessionId = `wa-${last10(customer.phone)}`;

  const loadThread = useCallback(async () => {
    try {
      const res = await fetch("/api/conversations", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      setThread((data.conversations as Thread[]).find(c => c.id === sessionId) ?? null);
    } catch {
      // keep what we have
    }
  }, [sessionId]);

  useEffect(() => {
    const first = setTimeout(loadThread, 0);
    const t = setInterval(loadThread, 3000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [loadThread]);

  useEffect(() => {
    fetch("/api/whatsapp/status", { cache: "no-store" })
      .then(r => (r.ok ? r.json() : null))
      .then(setStatus)
      .catch(() => {});
  }, []);

  const messages = useMemo(() => thread?.messages ?? [], [thread]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [messages.length, pending]);

  const send = async (text: string, kind = "text") => {
    if (pending !== null) return;
    if (kind === "text" && !text.trim()) return;
    setError("");
    setInput("");
    setPending(kind === "text" ? text : kind === "image" ? "📷 Photo" : "🎤 Voice note");
    try {
      const res = await fetch("/api/whatsapp/webhook", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ phone: customer.phone, name: customer.name, text, kind, test: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
      setLog(l => [
        { time: new Date().toTimeString().slice(0, 5), text: text || kind, action: data.action, escalated: data.escalated },
        ...l,
      ]);
      await loadThread();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setPending(null);
    }
  };

  const reset = async () => {
    await fetch(`/api/conversations?id=${encodeURIComponent(sessionId)}`, { method: "DELETE" });
    setThread(null);
    setLog([]);
  };

  const statusLabel =
    thread?.status === "human"
      ? "Advisor is replying"
      : thread?.status === "waiting"
      ? "Waiting for an advisor"
      : thread?.status === "closed"
      ? "Closed"
      : "AI assistant";

  return (
    <>
      <div className="page-head">
        <h1>
          WhatsApp agent<span>UK customers · test it like a real phone</span>
        </h1>
        <div className="actions">
          <span className={`${s.pill} ${status?.provider ? s.pillOk : s.pillWarn}`}>
            {status?.provider === "meta"
              ? "Connected · Meta Cloud API"
              : status?.provider === "twilio"
              ? "Connected · Twilio"
              : "Not connected · test phone only"}
          </span>
          <Link className="btn" href="/admin">
            Open inbox
          </Link>
        </div>
      </div>

      <div className="page-body">
        <div className={s.grid}>
          <section className={s.phoneCol}>
            <div className={s.customerBar}>
              {CUSTOMERS.map(c => (
                <button
                  key={c.key}
                  className={`btn sm ${c.key === customer.key ? "primary" : ""}`}
                  onClick={() => {
                    setCustomer(c);
                    setLog([]);
                  }}
                >
                  {c.label}
                </button>
              ))}
              <button className="btn sm ghost" onClick={reset} title="Delete this test chat and start again">
                Reset chat
              </button>
            </div>

            <div className={s.phone}>
              <div className={s.waHead}>
                <div className={s.avatar}>PT</div>
                <div className={s.headText}>
                  <div className={s.headName}>
                    ProxyTech <span className={s.verified} aria-label="Business account">✓</span>
                  </div>
                  <div className={s.headSub}>{statusLabel}</div>
                </div>
              </div>

              <div className={s.chat} ref={scroller}>
                <div className={s.dayChip}>Today</div>
                <div className={s.e2e}>
                  Messages to this business are handled by an AI assistant and ProxyTech advisors. Tap to learn more.
                </div>
                {messages.length === 0 && pending === null && (
                  <div className={s.empty}>
                    Chatting as <strong>{customer.name}</strong> ({customer.phone}). Say <em>Hi</em> or tap a chip below.
                  </div>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={`${s.bubble} ${m.from === "client" ? s.out : s.in}`}>
                    {m.from === "agent" && <div className={s.agentName}>{m.meta?.replace("AGENT · ", "") || "Advisor"}</div>}
                    <div>{waText(m.text)}</div>
                    <div className={s.time}>
                      {m.time}
                      {m.from === "client" && <span className={s.ticks}>✓✓</span>}
                    </div>
                  </div>
                ))}
                {pending !== null && (
                  <>
                    <div className={`${s.bubble} ${s.out}`}>
                      <div>{pending}</div>
                      <div className={s.time}>
                        <span className={s.ticks}>✓</span>
                      </div>
                    </div>
                    <div className={`${s.bubble} ${s.in} ${s.typing}`}>typing…</div>
                  </>
                )}
              </div>

              <div className={s.chips}>
                {CHIPS.map(c => (
                  <button key={c.label} className={s.chip} onClick={() => send(c.text ?? c.label, c.kind)} disabled={pending !== null}>
                    {c.label}
                  </button>
                ))}
              </div>

              <form
                className={s.composer}
                onSubmit={e => {
                  e.preventDefault();
                  send(input);
                }}
              >
                <input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="Message"
                  aria-label="Type a WhatsApp message"
                />
                <button type="submit" className={s.sendBtn} disabled={pending !== null || !input.trim()} aria-label="Send">
                  ➤
                </button>
              </form>
            </div>
            {error && <p className="hint error">{error}</p>}
            <p className="hint">
              Messages go through the same webhook and agent as real WhatsApp. Reply from the <Link href="/admin">inbox</Link> and
              the advisor&apos;s message shows up on this phone.
            </p>
          </section>

          <section className={s.side}>
            <div className="panel">
              <div className="panel-title">What the agent did</div>
              {log.length === 0 ? (
                <p className="hint">Send a message and each decision shows up here.</p>
              ) : (
                <ul className={s.log}>
                  {log.map((l, i) => (
                    <li key={i}>
                      <span className={s.logTime}>{l.time}</span>
                      <span className={s.logText}>&ldquo;{l.text}&rdquo;</span>
                      <span className={`${s.logAction} ${l.escalated ? s.logEsc : ""}`}>
                        {ACTION_LABEL[l.action] ?? l.action}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {thread?.tags && thread.tags.length > 0 && (
                <div className={s.tags}>
                  {thread.tags.map(t => (
                    <span key={t} className={s.tag}>
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="panel">
              <div className="panel-title">Built for UK customers</div>
              <ul className={s.features}>
                <li><strong>STOP / START</strong> opt-out of marketing, honoured even mid-chat (PECR).</li>
                <li><strong>Welcome + privacy notice</strong> on first contact, with a 1–5 menu (UK GDPR).</li>
                <li><strong>Order tracking</strong> by number or &ldquo;where&apos;s my order&rdquo;, only for the mobile number on the order.</li>
                <li><strong>Vulnerable customers</strong> (debt, bereavement, disability…) go to a person with priority (Ofcom fair treatment).</li>
                <li><strong>UK numbers</strong> normalised (07… → +44); non-UK numbers tagged and told we deliver to the UK only.</li>
                <li><strong>UK business hours</strong> (Europe/London): out of hours, handoffs say when advisors are back.</li>
                <li><strong>Prices from the catalogue only</strong>, with Ofcom April price rises disclosed; never asks for card details.</li>
                <li><strong>Photos and voice notes</strong> get a polite &ldquo;please type&rdquo; instead of silence; duplicate webhooks ignored.</li>
              </ul>
            </div>

            <div className="panel">
              <div className="panel-title">To go live on a real UK WhatsApp number</div>
              <ul className={s.checklist}>
                <Check ok={!!status?.provider}>
                  WhatsApp Business number (UK +44) via Meta Cloud API or Twilio, with business verification
                </Check>
                <Check ok={!!status?.checks.verifyToken && !!status?.checks.metaSecret}>
                  Meta verify token + app secret set (<code>META_WA_VERIFY_TOKEN</code>, <code>META_APP_SECRET</code>)
                </Check>
                <Check ok={!!status?.checks.claude}>
                  <code>ANTHROPIC_API_KEY</code> for Claude replies (without it, catalogue replies are used)
                </Check>
                <Check ok={!!status?.checks.publicUrl}>
                  Public HTTPS URL in <code>NEXT_PUBLIC_APP_URL</code>; webhook:{" "}
                  <code className={s.url}>{status?.webhookUrl ?? "…/api/whatsapp/webhook"}</code>
                </Check>
                <Check ok={!!status?.checks.storage}>Supabase connected so chats and opt-outs are kept</Check>
                <Check ok={false}>Meta-approved message templates for messages sent after the 24-hour window</Check>
              </ul>
            </div>
          </section>
        </div>
      </div>
    </>
  );
}

function Check({ ok, children }: { ok: boolean; children: ReactNode }) {
  return (
    <li className={ok ? s.ok : s.todo}>
      <span className={s.mark}>{ok ? "✓" : "○"}</span>
      <span>{children}</span>
    </li>
  );
}
