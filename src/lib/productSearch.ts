import type { PhoneDeal } from "./plans";
import { DEVICE_CATALOGUE, type DeviceDetail } from "./deviceDetails";

/**
 * Finds the phone a shopper means from loose wording ("18 pro max", "s26", "iphone 17e")
 * across both catalogues: the shop's own product pages (deviceDetails) and the network deals (plans).
 * When the exact model isn't sold, it says so and returns the closest models instead of guessing.
 */

type Product = {
  name: string; // display name, e.g. "iPhone 18 Pro"
  family: string; // "iphone", "galaxy s", "pixel", "magic v", "razr"
  number: number;
  variants: string[]; // sorted, e.g. ["max", "pro"]
  fromMonthly: number;
  upfront: number;
  months: number;
  data: string;
  network: string;
  storage: string;
  link?: string; // shop product page
  storages?: string[];
  colours?: string[];
  simPlans?: { data: string; monthly: number }[];
  otherDeals: PhoneDeal[];
};

const BRANDS = /\b(apple|samsung|google|honor|motorola|moto)\b/g;
const VARIANT_WORDS = new Set(["pro", "max", "ultra", "plus", "mini", "fe", "e", "a", "edge", "lite", "4g", "air", "fold", "flip"]);
// "fold"/"flip" name the family for Samsung (Z Fold7, Z Flip6). The iPhone Fold is searched as "iPhone 18 Fold".
const FAMILY_WORDS = /\b(iphone|galaxy|pixel|magic|razr|doro|leva|fold|flip)\b/;

function tidy(text: string): string {
  return ` ${text.toLowerCase()} `
    .replace(/\+/g, " plus ")
    .replace(/\bpro ?max\b|\bpo ?max\b/g, "pro max") // "promax", "pomax"
    .replace(/\bi[ -]?phone?\b/g, "iphone") // "i phone", "iphon"
    .replace(/(iphone|pixel|razr|fold|flip)(\d)/g, "$1 $2")
    // Names without a number: "iPhone Air" is the 17 series, "iPhone Fold" the 18 series.
    .replace(/(\d+ )?\bair\b/g, (m, num) => (num ? m : "17 air"))
    .replace(/\biphone fold\b/g, "iphone 18 fold")
    .replace(/[^a-z0-9£ ]/g, " ")
    .replace(BRANDS, " ")
    .replace(/\s+/g, " ")
    .trim();
}

type Parsed = { family: string; number: number; variants: string[] };

/** "galaxy s26 ultra" → { family: "galaxy s", number: 26, variants: ["ultra"] } */
function parse(text: string, forQuery = false): Parsed | null {
  const words = tidy(text).split(" ");
  for (let i = 0; i < words.length; i++) {
    const m = words[i].match(/^([a-z]?)(\d{1,3})([a-z]{0,2})$/);
    if (!m) continue;
    const next = words[i + 1] ?? "";
    const prev = words[i - 1] ?? "";
    // Skip prices, data, contract lengths: "£30", "100gb", "24 months", "5g".
    if (prev.startsWith("£") || /^(gb|tb|g|m|mo|month|months|day|days|year|years|mins|min)$/.test(next) || m[3] === "g" || m[3] === "gb") {
      continue;
    }
    const before = words.slice(Math.max(0, i - 2), i).filter(w => FAMILY_WORDS.test(w));
    const family = [...before, m[1]].filter(Boolean).join(" ").trim();
    const after = words.slice(i + 1, i + 4).filter(w => VARIANT_WORDS.has(w));
    const variants = [...new Set([...(m[3] ? [m[3]] : []), ...after])].sort();
    if (forQuery && !family && variants.length === 0) continue;
    return { family, number: Number(m[2]), variants };
  }
  return null;
}

const fmt = (n: number) => `£${n.toFixed(2)}`;
const dataLabel = (d: PhoneDeal["dataGb"]) => (d === "unlimited" ? "Unlimited 5G" : `${d}GB 5G`);
const clean = (model: string) => model.replace(/^(Samsung|Google)\s+/i, "");
const pageUrl = (slug: string) =>
  `${(process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "")}/devices/${slug}`;

// One index per catalogue: a newly published catalogue gets a fresh one.
const indexes = new WeakMap<PhoneDeal[], Product[]>();

function buildIndex(phoneDeals: PhoneDeal[]): Product[] {
  const byModel = new Map<string, PhoneDeal[]>();
  for (const d of phoneDeals) byModel.set(d.model, [...(byModel.get(d.model) ?? []), d]);

  const products: Product[] = [];
  const seen = new Set<string>();

  // The shop's own product pages come first: that's what the customer is looking at.
  for (const dev of Object.values(DEVICE_CATALOGUE) as DeviceDetail[]) {
    const p = parse(dev.searchAs ?? dev.model);
    if (!p) continue;
    const plan = [...dev.airtimePlans].sort((a, b) => a.monthly - b.monthly)[0];
    const base = dev.storages[0];
    const name = clean(dev.model);
    const deals = [...byModel.entries()].find(([m]) => clean(m).toLowerCase() === name.toLowerCase())?.[1] ?? [];
    seen.add(name.toLowerCase());
    products.push({
      name,
      ...p,
      fromMonthly: plan.monthly + base.monthlyDiff,
      upfront: plan.upfront + base.upfrontDiff,
      months: dev.contractOptions[0] ?? 36,
      data: plan.data,
      network: "Three",
      storage: base.size,
      link: pageUrl(dev.slug),
      storages: dev.storages.map(s => s.size),
      colours: dev.colors.map(c => c.name),
      simPlans: [...dev.airtimePlans]
        .sort((a, b) => a.monthly - b.monthly)
        .map(x => ({ data: x.data.replace(/ 5G Data$/, ""), monthly: x.monthly + base.monthlyDiff })),
      otherDeals: deals,
    });
  }

  for (const [model, deals] of byModel) {
    const name = clean(model);
    if (seen.has(name.toLowerCase())) continue;
    const p = parse(model);
    if (!p) continue;
    const best = [...deals].sort((a, b) => a.monthly - b.monthly)[0];
    products.push({
      name,
      ...p,
      fromMonthly: best.monthly,
      upfront: best.upfront,
      months: best.contractMonths,
      data: dataLabel(best.dataGb),
      network: best.network,
      storage: `${best.storageGb}GB`,
      otherDeals: deals.filter(d => d !== best),
    });
  }
  return products;
}

const familyMatches = (q: string, f: string) => !q || f === q || f.endsWith(` ${q}`) || f.startsWith(`${q} `) || q.endsWith(f);
const sameVariants = (a: string[], b: string[]) => a.join(",") === b.join(",");

export type ProductAnswer = {
  reply: string;
  priceCard?: { label: string; price: string; info: string; cta: string };
};

function quote(p: Product): ProductAnswer {
  // Cheapest deal per network, skipping the one already quoted.
  const others = [...p.otherDeals]
    .sort((a, b) => a.monthly - b.monthly)
    .filter((d, i, all) => all.findIndex(x => x.network === d.network) === i)
    .filter(d => !(d.network === p.network && d.monthly === p.fromMonthly))
    .slice(0, 2)
    .map(d => `${d.network} from **${fmt(d.monthly)}/mo** (${fmt(d.upfront).replace(".00", "")} upfront, ${d.contractMonths}m, ${dataLabel(d.dataGb)})`);
  const rise = p.otherDeals.find(d => d.priceRises?.length);
  const lines = [
    `**${p.name}** starts at **${fmt(p.fromMonthly)}/month** on ${p.network} with ${p.data}, ${fmt(p.upfront).replace(".00", "")} upfront, ${p.months}-month contract (${p.storage}).`,
    p.storages && p.storages.length > 1 ? `Storage: ${p.storages.join(", ")}.` : "",
    p.colours?.length ? `Colours: ${p.colours.join(", ")}.` : "",
    p.simPlans && p.simPlans.length > 1
      ? `SIM plan with the phone (all with unlimited UK calls & texts): ${p.simPlans.map(x => `${x.data} ${fmt(x.monthly)}/mo`).join(", ")}.`
      : "",
    others.length ? `Other deals: ${others.join(", or ")}.` : "",
    rise ? "Monthly prices rise each April by a set amount (shown at checkout)." : "Monthly prices may rise each April (shown at checkout).",
    p.link ? `See all options: ${p.link}` : "",
  ].filter(Boolean);
  return {
    reply: lines.join("\n"),
    priceCard: {
      label: `${p.name} · ${p.storage} · ${p.network}`,
      price: `${fmt(p.fromMonthly)} / mo`,
      info: `${fmt(p.upfront).replace(".00", "")} upfront · ${p.months}m\n${p.data}`,
      cta: "Reserve",
    },
  };
}

/** Returns an answer when the text names a phone model; null when it doesn't look like a model question. */
export function findPhone(text: string, phoneDeals: PhoneDeal[]): ProductAnswer | null {
  const q = parse(text, true);
  if (!q) return null;
  let index = indexes.get(phoneDeals);
  if (!index) {
    index = buildIndex(phoneDeals);
    indexes.set(phoneDeals, index);
  }

  const sameNumber = index.filter(p => p.number === q.number && familyMatches(q.family, p.family));
  const exact = sameNumber.filter(p => sameVariants(p.variants, q.variants));
  if (exact.length === 1) return quote(exact[0]);
  if (exact.length > 1) {
    return {
      reply: `Which one do you mean?\n${exact.map(p => `• **${p.name}** from ${fmt(p.fromMonthly)}/mo`).join("\n")}`,
    };
  }

  // Not sold: closest same-series model, then the same variant from a nearby generation.
  const asked = `${q.family ? q.family.replace(/\b\w/g, c => c.toUpperCase()).replace("Iphone", "iPhone") + " " : ""}${q.number}${
    q.variants.length ? " " + q.variants.map(v => v.charAt(0).toUpperCase() + v.slice(1)).join(" ") : ""
  }`.replace(/Max Pro/, "Pro Max");
  const family = q.family || sameNumber[0]?.family || index.find(p => sameVariants(p.variants, q.variants))?.family || "";
  const pool = index.filter(p => familyMatches(family, p.family));
  if (pool.length === 0) return null;

  const score = (p: Product) =>
    Math.abs(p.number - q.number) * 10 +
    q.variants.filter(v => !p.variants.includes(v)).length * 4 +
    p.variants.filter(v => !q.variants.includes(v)).length * 3;
  const closest = [...pool].sort((a, b) => score(a) - score(b)).slice(0, 3);

  const name = /iphone/i.test(family) && !/iphone/i.test(asked) ? `iPhone ${asked}` : asked;
  return {
    reply: `We don't sell the **${name}** at the moment, so I can't quote a price for it. The closest phones we do have:\n${closest
      .map(p => `• **${p.name}** from **${fmt(p.fromMonthly)}/mo** on ${p.network}, ${fmt(p.upfront).replace(".00", "")} upfront${p.link ? ` (${p.link})` : ""}`)
      .join("\n")}\nWant details on one of these, or shall I ask an advisor to let you know when the ${name} arrives?`,
  };
}

/** Product-page phones for Claude's catalogue context, so it can quote what the shop actually shows. */
export function storefrontCatalogue(): string {
  return (Object.values(DEVICE_CATALOGUE) as DeviceDetail[])
    .map(dev => {
      const plans = dev.airtimePlans.map(p => `${p.name} ${p.data} £${p.monthly.toFixed(2)}/mo + £${p.upfront} upfront`).join("; ");
      const storages = dev.storages
        .map(s => `${s.size}${s.monthlyDiff ? ` +£${s.monthlyDiff}/mo` : ""}${s.upfrontDiff ? ` +£${s.upfrontDiff} upfront` : ""}`)
        .join(", ");
      return `- ${dev.model} (shop page /devices/${dev.slug}) · ${dev.contractOptions.join("/")}-month (24m is ×1.22 monthly) · storage: ${storages} · colours: ${dev.colors
        .map(c => c.name)
        .join("/")} · plans: ${plans}`;
    })
    .join("\n");
}
