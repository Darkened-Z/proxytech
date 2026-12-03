// Compact string catalogue of every deal in the live catalogue, formatted for the model.
// Built once per catalogue object, so the system prompt stays byte-identical (and prompt-cached)
// until a new catalogue is published.

import type { Catalogue } from "./catalogue";
import { storefrontCatalogue } from "./productSearch";

function money(n: number): string {
  return `£${n.toFixed(2).replace(/\.00$/, "")}`;
}

function data(d: number | "unlimited"): string {
  return d === "unlimited" ? "Unlimited" : `${d}GB`;
}

function build(cat: Catalogue): string {
  const dealsLines = cat.phoneDeals.map(d => {
    const rise = d.priceRises?.length
      ? ` (→${money(d.priceRises[0].monthly)} Apr'27, →${money(d.priceRises[1]?.monthly ?? d.priceRises[0].monthly)} Apr'28)`
      : "";
    const total = d.totalCost ? `, total ${money(d.totalCost)}` : "";
    const tags = d.tags?.length ? ` [${d.tags.join(",")}]` : "";
    return `- ${d.model} ${d.storageGb}GB ${d.colour} · ${d.network} · ${money(d.monthly)}/mo${rise}, ${money(d.upfront)} upfront, ${d.contractMonths}m, ${data(d.dataGb)}${d.fiveG ? " 5G" : ""}, unlimited mins & texts${total}${tags}`;
  });

  const modelLines = cat.phoneModels.map(m => {
    const sf = m.simFreeFrom ? `, SIM-free from ${money(m.simFreeFrom)}` : "";
    const cols = m.colours.length ? ` · ${m.colours.join("/")}` : "";
    const storages = m.storages.length ? ` · ${m.storages.map(s => s + "GB").join("/")}` : "";
    return `- ${m.brand} ${m.model}${storages}${cols} · from ${money(m.fromMonthly)}/mo${sf}`;
  });

  const simLines = cat.simOnlyPlans.map(p => {
    const rise = p.priceRises?.length
      ? ` (→${money(p.priceRises[0].monthly)} Apr'27, →${money(p.priceRises[1]?.monthly ?? p.priceRises[0].monthly)} Apr'28)`
      : "";
    const term = p.contractMonths === 1 ? "rolling 30-day" : `${p.contractMonths}-month`;
    const cb = p.cashback ? `, £${p.cashback} cashback` : "";
    return `- ${p.network} ${term} · ${money(p.monthly)}/mo${rise} · ${data(p.dataGb)}${p.fiveG ? " 5G" : ""}, unlimited mins & texts, ${money(p.upfront)} upfront${cb}`;
  });

  const simFreeLines = cat.simFreePhones.map(p => {
    const sto = p.storageGb ? ` ${p.storageGb}GB` : "";
    return `- ${p.brand} ${p.model}${sto} · ${p.colours.join("/") || "—"} · ${money(p.price)} SIM-free`;
  });

  const refurbLines = cat.refurbPhones.map(
    p => `- ${p.brand} ${p.model} ${p.storageGb}GB ${p.colour} · ${p.grade} · ${money(p.simFreePrice)} SIM-free`
  );

  const section = (title: string, lines: string[]) => `${title}\n${lines.length ? lines.join("\n") : "- (none in stock right now)"}`;

  return [
    `SHOP PRODUCT PAGES (what customers see on this website; quote these first and link the page):\n${storefrontCatalogue()}`,
    section("CONTRACT DEALS (source: fonehouse.co.uk, GBP):", dealsLines),
    section("MODEL RANGE (starting prices; drill in for full variants):", modelLines),
    section("SIM-ONLY PLANS:", simLines),
    section("SIM-FREE (outright):", simFreeLines),
    section("REFURBISHED (SIM-free):", refurbLines),
  ].join("\n\n");
}

const built = new WeakMap<Catalogue, string>();

export function planCatalogueText(cat: Catalogue): string {
  let text = built.get(cat);
  if (!text) {
    text = build(cat);
    built.set(cat, text);
  }
  return text;
}
