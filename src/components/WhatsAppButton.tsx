"use client";

import { useEffect, useState } from "react";
import { waLink } from "@/lib/waLink";

let cached: Promise<string | null> | null = null;
function loadNumber(): Promise<string | null> {
  cached ??= fetch("/api/whatsapp/public")
    .then(r => (r.ok ? r.json() : { number: null }))
    .then(d => (d.number as string | null) ?? null)
    .catch(() => null);
  return cached;
}

function useWhatsAppNumber() {
  const [number, setNumber] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    loadNumber().then(n => live && setNumber(n));
    return () => {
      live = false;
    };
  }, []);
  return number;
}

function WaIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path
        fill="currentColor"
        d="M16 3C9 3 3.3 8.6 3.3 15.6c0 2.4.7 4.7 1.9 6.7L3 29l6.9-2.1c1.9 1 4 1.6 6.1 1.6 7 0 12.7-5.7 12.7-12.7S23 3 16 3zm0 23.2c-1.9 0-3.8-.5-5.4-1.5l-.4-.2-4.1 1.2 1.3-4-.3-.4c-1.1-1.7-1.7-3.6-1.7-5.6C5.4 9.8 10.2 5.1 16 5.1s10.6 4.7 10.6 10.5S21.8 26.2 16 26.2zm5.8-7.9c-.3-.2-1.9-.9-2.2-1-.3-.1-.5-.2-.7.2-.2.3-.8 1-1 1.2-.2.2-.4.2-.7.1-.3-.2-1.3-.5-2.5-1.6-.9-.8-1.6-1.8-1.7-2.1-.2-.3 0-.5.1-.6l.5-.6c.2-.2.2-.3.3-.5.1-.2 0-.4 0-.6l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4-.3.3-1.2 1.1-1.2 2.8s1.2 3.2 1.4 3.5c.2.2 2.4 3.6 5.7 5 .8.3 1.4.5 1.9.7.8.3 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5.3-.7.3-1.4.2-1.5-.1-.2-.3-.3-.6-.4z"
      />
    </svg>
  );
}

function pageMessage(): string {
  if (typeof document === "undefined") return "Hi, I have a question";
  const title = document.title.split("|")[0].trim();
  return `Hi, I have a question about: ${title} (${window.location.href})`;
}

/** Floating "Chat on WhatsApp" button for the shop. Opens the real WhatsApp app with a pre-filled message. */
export function WhatsAppFloat() {
  const number = useWhatsAppNumber();
  const [showFallback, setShowFallback] = useState(false);

  if (number === undefined) return null;

  const open = () => {
    const link = waLink(number, pageMessage());
    if (link) window.open(link, "_blank", "noopener,noreferrer");
    else setShowFallback(v => !v);
  };

  return (
    <div className="wa-float">
      {showFallback && (
        <div className="wa-float-card" role="dialog" aria-label="WhatsApp">
          <strong>WhatsApp is coming soon</strong>
          <p>Our WhatsApp line isn&apos;t live yet. Our AI assistant can help you right here instead.</p>
          <button
            type="button"
            onClick={() => {
              setShowFallback(false);
              window.dispatchEvent(new CustomEvent("ali-open-chat", { detail: {} }));
            }}
          >
            Chat on the website
          </button>
        </div>
      )}
      <button type="button" className="wa-float-btn" onClick={open} aria-label="Chat with us on WhatsApp">
        <WaIcon />
        <span className="wa-float-label">WhatsApp us</span>
      </button>
    </div>
  );
}

/** Inline "Ask about this on WhatsApp" link for product and checkout pages. */
export function WhatsAppInline({ message, label = "Ask about this deal on WhatsApp" }: { message: string; label?: string }) {
  const number = useWhatsAppNumber();
  const link = waLink(number, message);
  if (!link) return null;
  return (
    <a className="wa-inline" href={link} target="_blank" rel="noopener noreferrer">
      <WaIcon size={18} />
      {label}
    </a>
  );
}

/** Small WhatsApp icon for the AI chat header: "continue this chat on WhatsApp". Hidden until a number is set. */
export function WhatsAppChatLink() {
  const number = useWhatsAppNumber();
  const link = waLink(number, "Hi, I was chatting with your AI assistant on the website and would like to continue on WhatsApp.");
  if (!link) return null;
  return (
    <a
      className="wa-chat-link"
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      title="Continue on WhatsApp"
      aria-label="Continue this chat on WhatsApp"
    >
      <WaIcon size={16} />
    </a>
  );
}
