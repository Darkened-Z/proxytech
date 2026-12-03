"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ThreeLogo } from "@/components/ThreeLogo";
import { ChatWidget } from "@/components/ChatWidget";
import { WhatsAppFloat } from "@/components/WhatsAppButton";
import { PhoneArt } from "@/components/PhoneArt";
import { DEVICE_CATALOGUE, type DeviceDetail } from "@/lib/deviceDetails";
import { LINEUP, SERIES_ORDER, type Series } from "@/lib/lineup";
import { PHONE_SIM_PLANS } from "@/lib/simPlans";

type Filter = "all" | "apple" | "samsung" | Series;

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "All phones" },
  { id: "apple", label: "iPhone" },
  { id: "samsung", label: "Samsung" },
  ...SERIES_ORDER.map(s => ({ id: s as Filter, label: s })),
];

const PHONES: DeviceDetail[] = SERIES_ORDER.flatMap(series =>
  LINEUP.filter(r => r.series === series).map(r => DEVICE_CATALOGUE[r.slug]),
);

const fromPrice = (d: DeviceDetail) => Math.min(...d.airtimePlans.map(p => p.monthly));

function PhoneCard({ d }: { d: DeviceDetail }) {
  const [colour, setColour] = useState(d.colors[0]);
  const href = `/devices/${d.slug}?colour=${encodeURIComponent(colour.name)}`;
  return (
    <article className="phones-card">
      <span className="phones-badge">{d.badge}</span>
      <Link href={href} className="phones-art" aria-label={`${d.model} in ${colour.name}`}>
        {d.art && <PhoneArt kind={d.art} hex={colour.hex} height={d.art === "galaxy-flip" ? 150 : 210} title={`${d.model} in ${colour.name}`} />}
      </Link>
      <h3>
        <Link href={href}>{d.model}</Link>
      </h3>
      <div className="phones-colour-name">{colour.name}</div>
      <div className="phones-swatches" role="radiogroup" aria-label={`${d.model} colours`}>
        {d.colors.map(c => (
          <button
            key={c.name}
            type="button"
            role="radio"
            aria-checked={c.name === colour.name}
            aria-label={c.name}
            title={c.name}
            onClick={() => setColour(c)}
            className={c.name === colour.name ? "on" : ""}
            style={{ background: c.hex }}
          />
        ))}
      </div>
      <div className="phones-price">
        from <b>£{fromPrice(d).toFixed(2)}</b>/mo
        <small>£{d.defaultUpfront} upfront · {d.storages.map(s => s.size).join(" / ")}</small>
      </div>
      <Link href={href} className="phones-cta">
        Choose colour, storage &amp; SIM plan →
      </Link>
    </article>
  );
}

/** Links like /phones?series=fold or /phones?brand=samsung open on that filter. */
function filterFromLink(series?: string, brand?: string): Filter {
  if (series === "fold" || series === "flip") return "Galaxy Z Fold & Flip";
  if (series) return SERIES_ORDER.find(x => x.toLowerCase().replace(/\s+/g, "-") === series || x.toLowerCase() === series) ?? "all";
  if (brand === "apple" || brand === "iphone") return "apple";
  if (brand === "samsung") return "samsung";
  return "all";
}

export default function PhonesPage() {
  return (
    <Suspense>
      <PhonesList />
    </Suspense>
  );
}

function PhonesList() {
  const sp = useSearchParams();
  const [filter, setFilter] = useState<Filter>(() =>
    filterFromLink(sp.get("series")?.toLowerCase(), sp.get("brand")?.toLowerCase()),
  );

  const shown = useMemo(
    () =>
      PHONES.filter(d =>
        filter === "all" ? true : filter === "apple" ? d.brand === "Apple" : filter === "samsung" ? d.brand === "Samsung" : d.series === filter,
      ),
    [filter],
  );

  const groups = SERIES_ORDER.map(s => ({ series: s, phones: shown.filter(d => d.series === s) })).filter(g => g.phones.length);

  const askAi = (prompt: string) => window.dispatchEvent(new CustomEvent("ali-open-chat", { detail: { prompt } }));

  return (
    <div className="three-page">
      <div className="three-top-utility">
        <div className="three-container three-top-utility__inner">
          <div className="three-top-utility__left">
            <Link href="/" className="three-logo-link" aria-label="Three home">
              <ThreeLogo size={40} fill="#000" />
            </Link>
            <div className="three-division-tabs">
              <Link href="/" className="active">Personal</Link>
              <Link href="/form">Business</Link>
            </div>
          </div>
          <div className="three-top-utility__right">
            <span className="three-phone-order">
              <b>Order by phone: 0800 033 8006</b>
            </span>
            <ul className="three-utility-links">
              <li>
                <button type="button" onClick={() => askAi("Help me choose a phone")}>Ask Advisor</button>
              </li>
              <li>
                <Link href="/checkout">Basket</Link>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <header className="three-primary-header">
        <div className="three-container three-primary-header__inner">
          <nav className="three-main-nav">
            <Link href="/" className="three-nav-btn" style={{ textDecoration: "none" }}>← Storefront</Link>
            <Link href="/phones" className="three-nav-btn" style={{ textDecoration: "none" }}>Phones</Link>
            <Link href="/sim-only" className="three-nav-btn" style={{ textDecoration: "none" }}>SIM Only Deals</Link>
            <Link href="/broadband" className="three-nav-btn" style={{ textDecoration: "none" }}>5G Home Broadband</Link>
            <Link href="/checkout" className="three-nav-btn" style={{ textDecoration: "none" }}>Basket &amp; Checkout</Link>
          </nav>
          <div className="three-header-search">
            <button
              type="button"
              className="three-cta-pill three-cta-pill--coral"
              style={{ padding: "8px 18px", fontSize: 13 }}
              onClick={() => askAi("Which phone is best for me? I want a good camera and battery.")}
            >
              Ask AI which phone →
            </button>
          </div>
        </div>
      </header>

      <section className="phones-hero">
        <div className="three-container">
          <h1>Pay monthly phones</h1>
          <p>
            The latest iPhone and Samsung Galaxy phones in all their colours. Every phone comes with a SIM plan with{" "}
            <b>unlimited UK calls &amp; texts</b>: choose{" "}
            {PHONE_SIM_PLANS.map((p, i) => (
              <span key={p.id}>
                {i ? (i === PHONE_SIM_PLANS.length - 1 ? " or " : ", ") : ""}
                <b>{p.data.replace(" 5G Data", "")}</b>
              </span>
            ))}{" "}
            data.
          </p>
          <div className="phones-filters" role="tablist" aria-label="Filter phones">
            {FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                className={filter === f.id ? "on" : ""}
                onClick={() => setFilter(f.id)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="three-container" style={{ padding: "28px 16px 120px" }}>
        {groups.map(g => (
          <section key={g.series} className="phones-group">
            <h2>
              {g.series} <span>{g.phones.length} phones</span>
            </h2>
            <div className="phones-grid">
              {g.phones.map(d => (
                <PhoneCard key={d.slug} d={d} />
              ))}
            </div>
          </section>
        ))}
        <p className="phones-note">
          Prices are for 36 months with the 50GB SIM plan and the smallest storage. Monthly prices may rise each April (shown at checkout).
          Looking for SIM only? <Link href="/sim-only">See SIM only plans from £10</Link>.
        </p>
      </main>

      <ChatWidget />
      <WhatsAppFloat />
    </div>
  );
}
