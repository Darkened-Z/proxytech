// Reads phone deals from fonehouse.co.uk's public model pages.
//
// What a model page gives us (server-rendered, no JS needed):
//   - the featured deal per network tab (Three / Vodafone / Talkmobile / …): upfront, monthly,
//     data, minutes, texts, term, April price rises and total cost
//   - the product name ("iPhone 17 Pro 256GB Cosmic Orange"), brand, SIM-free price
//   - the variant list (?product-variant=iphone-17-pro-256gb-silver …) → storages and colours
//
// Storage-variant URLs don't server-render deals, so this is one featured deal per network per
// model, the same coverage as the hand-made snapshot in plans.ts.
//
// Keep this file free of runtime imports (types only): the parser tests run it directly in Node.

import type { Brand, Network, PhoneDeal, PhoneModel } from "./plans";

export const FONEHOUSE_HOST = "https://www.fonehouse.co.uk";
const USER_AGENT = "ProxyTechCatalogueSync/1.0 (daily price check; respects robots.txt)";

const BRAND_PAGES = [
  "/brand/apple-mobile-phone-deals",
  "/brand/samsung-mobile-phone-deals",
  "/brand/google-mobile-phone-deals",
  "/brand/honor-mobile-phone-deals",
];

const NETWORK_BY_PANE: Record<string, Network> = {
  three: "Three",
  vodafone: "Vodafone",
  talkmobile: "Talkmobile",
  ee: "EE",
  o2: "O2",
  "id-mobile": "iD Mobile",
  idmobile: "iD Mobile",
  id: "iD Mobile",
  sky: "Sky Mobile",
  "sky-mobile": "Sky Mobile",
  lebara: "Lebara",
  smarty: "SMARTY",
};

const BRANDS: Brand[] = ["Apple", "Samsung", "Google", "Honor", "Doro"];

// ---------- text helpers ----------

function decodeEntities(s: string): string {
  return s
    .replace(/&pound;/g, "£")
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&[a-z]+;/g, " ");
}

/** Visible text of an HTML fragment. Fonehouse mixes encodings, so a broken "£" becomes "£" too. */
export function htmlText(html: string): string {
  return decodeEntities(
    html
      .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<!--[\s\S]*?-->/g, " ")
      .replace(/<[^>]+>/g, " ")
  )
    .replace(/�|Â£/g, "£")
    .replace(/\s+/g, " ")
    .trim();
}

const num = (s: string) => Number(s.replace(/,/g, ""));
const MONEY = "£\\s?([\\d,]+(?:\\.\\d{1,2})?)";

const titleCase = (slug: string) =>
  slug
    .split("-")
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

/** "256GB" → 256, "1TB" → 1024, "2 TB" → 2048. */
function storageGb(token: string): number | null {
  const m = token.match(/(\d+(?:\.\d+)?)\s*(GB|TB)/i);
  if (!m) return null;
  return Math.round(Number(m[1]) * (m[2].toUpperCase() === "TB" ? 1024 : 1));
}

// ---------- deal box ----------

export type ParsedDeal = Omit<PhoneDeal, "id" | "brand" | "model" | "storageGb" | "colour" | "url">;

/** Parses the visible text of one `.deal-box`. Returns null when the box isn't a contract deal. */
export function parseDealText(text: string, network: Network): ParsedDeal | null {
  const upfront = text.match(new RegExp(`${MONEY}\\s*Upfront cost`, "i"));
  const monthly = text.match(new RegExp(`Upfront cost\\s*${MONEY}\\s*p\\/?m`, "i"));
  const term = text.match(/(\d{1,2})\s*Month Contract/i);
  if (!upfront || !monthly || !term) return null;

  const data = text.match(/(Unlimited|\d+(?:\.\d+)?\s*(?:GB|TB|MB))\s*Data\s*\((5G|4G)\)/i);
  const mins = text.match(/(Unlimited|[\d,]+)\s*Minutes/i);
  const texts = text.match(/(Unlimited|[\d,]+)\s*Texts/i);
  const rise = text.match(new RegExp(`increase to ${MONEY}[^£]*?Apr-?(\\d{2})\\s*&\\s*${MONEY}[^£]*?Apr-?(\\d{2})`, "i"));
  const total = text.match(new RegExp(`Total cost is ${MONEY}`, "i"));

  let dataGb: PhoneDeal["dataGb"] = 0;
  if (data) {
    if (/unlimited/i.test(data[1])) dataGb = "unlimited";
    else if (/MB/i.test(data[1])) dataGb = Math.round((Number(data[1].replace(/[^\d.]/g, "")) / 1024) * 100) / 100;
    else dataGb = storageGb(data[1]) ?? 0;
  }
  const allowance = (m: RegExpMatchArray | null): "unlimited" | number =>
    !m || /unlimited/i.test(m[1]) ? "unlimited" : num(m[1]);

  return {
    network,
    monthly: num(monthly[1]),
    upfront: num(upfront[1]),
    contractMonths: Number(term[1]),
    dataGb,
    fiveG: data ? data[2].toUpperCase() === "5G" : true,
    minutes: allowance(mins),
    texts: allowance(texts),
    ...(total ? { totalCost: num(total[1]) } : {}),
    ...(rise
      ? {
          priceRises: [
            { from: `20${rise[2]}-04-01`, monthly: num(rise[1]) },
            { from: `20${rise[4]}-04-01`, monthly: num(rise[3]) },
          ],
        }
      : {}),
  };
}

// ---------- model page ----------

/** `model` is null when the page has a product but no readable deals. */
export type ModelPage = { model: PhoneModel | null; deals: PhoneDeal[]; warnings: string[] };

/**
 * Stable across syncs: the same model, storage, network, term and data allowance always gets the
 * same id, even when Fonehouse rotates the featured colour. That keeps the draft diff meaningful.
 */
export function dealId(modelSlug: string, storage: number, network: Network, months: number, data: PhoneDeal["dataGb"]): string {
  const net = network.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  return `fh-${modelSlug}-${storage}gb-${net}-${months}m-${data === "unlimited" ? "unl" : `${data}gb`}`;
}

/** `path` is the page path, e.g. "/mobile-phone-deals/iphone-17". */
export function parseModelPage(html: string, path: string): ModelPage | null {
  const warnings: string[] = [];
  const slug = path.replace(/[?#].*$/, "").split("/").filter(Boolean).pop() ?? "";

  const product = html.match(/"@type"\s*:\s*"Product"[\s\S]*?"name"\s*:\s*"([^"]+)"[\s\S]*?"brand"[\s\S]*?"name"\s*:\s*"([^"]+)"/);
  if (!product) return null;
  const fullName = decodeEntities(product[1]).trim();
  const brandName = product[2].trim();
  const brand: Brand = BRANDS.find(b => b.toLowerCase() === brandName.toLowerCase()) ?? "Other";

  // "iPhone 17 Pro 256GB Cosmic Orange" → model "iPhone 17 Pro", 256, "Cosmic Orange"
  const sto = fullName.match(/\s(\d+(?:\.\d+)?\s*(?:GB|TB))\b\s*(.*)$/i);
  const model = (sto ? fullName.slice(0, sto.index) : fullName).replace(/^Samsung\s+/i, "").trim();
  const featuredStorage = (sto && storageGb(sto[1])) || 0;
  const featuredColour = sto?.[2]?.trim() || "—";
  if (!sto) warnings.push(`${path}: no storage in product name "${fullName}"`);

  // Variants: ?product-variant=<slug>-256gb-cosmic-orange
  const storages = new Set<number>();
  const colours = new Set<string>();
  for (const m of html.matchAll(new RegExp(`product-variant=${slug}-(\\d+(?:gb|tb))-([a-z0-9-]+)`, "gi"))) {
    const gb = storageGb(m[1]);
    if (gb) storages.add(gb);
    colours.add(titleCase(m[2]));
  }
  if (featuredStorage) storages.add(featuredStorage);
  if (featuredColour !== "—") colours.add(featuredColour);

  const deals: PhoneDeal[] = [];
  const seen = new Set<string>();
  const boxes = [...html.matchAll(/class="deal-box"/g)].map(m => m.index ?? 0);
  boxes.forEach((start, i) => {
    const end = boxes[i + 1] ?? start + 6000;
    const pane = [...html.slice(0, start).matchAll(/class="tab-pane[^"]*"\s+id="([^"]+)"/g)].pop()?.[1]?.toLowerCase();
    const network = (pane && NETWORK_BY_PANE[pane]) || "Unknown";
    if (network === "Unknown") warnings.push(`${path}: unknown network tab "${pane ?? "none"}"`);
    const parsed = parseDealText(htmlText(html.slice(start, Math.min(end, start + 6000))), network);
    if (!parsed) {
      warnings.push(`${path}: couldn't read the ${network} deal box`);
      return;
    }
    const id = dealId(slug, featuredStorage, network, parsed.contractMonths, parsed.dataGb);
    if (seen.has(id)) return;
    seen.add(id);
    deals.push({
      id,
      brand,
      model,
      storageGb: featuredStorage,
      colour: featuredColour,
      url: path,
      ...parsed,
    });
  });

  const pageText = htmlText(html);
  const simFree = pageText.match(new RegExp(`SIM Free\\s*${MONEY}`, "i"));
  if (!deals.length) return { model: null, deals, warnings: [...warnings, `${path}: no deals on page`] };

  return {
    model: {
      brand,
      model,
      fromMonthly: Math.min(...deals.map(d => d.monthly)),
      ...(simFree ? { simFreeFrom: num(simFree[1]) } : {}),
      storages: [...storages].sort((a, b) => a - b),
      colours: [...colours].sort(),
      url: path,
    },
    deals,
    warnings,
  };
}

/** Model page paths linked from a brand page. */
export function parseBrandPage(html: string): string[] {
  const out = new Set<string>();
  for (const m of html.matchAll(/href="(?:https:\/\/www\.fonehouse\.co\.uk)?(\/mobile-phone-deals\/[a-z0-9-]+)"/g)) out.add(m[1]);
  return [...out];
}

// ---------- fetching ----------

/** Returns the HTML and the path it ended up on (Fonehouse redirects retired models to the brand page). */
async function fetchPage(path: string, timeoutMs = 25_000): Promise<{ html: string; finalPath: string }> {
  const res = await fetch(`${FONEHOUSE_HOST}${path}`, {
    headers: { "user-agent": USER_AGENT, accept: "text/html" },
    signal: AbortSignal.timeout(timeoutMs),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return { html: await res.text(), finalPath: new URL(res.url).pathname.replace(/\/$/, "") };
}

async function pool<T, R>(items: T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    })
  );
  return out;
}

export type FetchReport = {
  pages: number;
  parsed: number;
  /** Couldn't be loaded (HTTP error, timeout): their live deals are kept and auto-publish is held. */
  failed: { path: string; error: string }[];
  /** Loaded fine but no longer sell contracts (redirected away, no product, no deals): their deals drop. */
  delisted: { path: string; reason: string }[];
  warnings: string[];
  newModels: string[];
  ms: number;
};

/**
 * Fetches every known model page (from the live catalogue) plus any new ones linked from the
 * brand pages, three at a time. Returns the deals and models found, and a report.
 */
export async function fetchFonehouseDeals(
  knownModelPaths: string[],
  opts: { concurrency?: number; deadlineMs?: number } = {}
): Promise<{ deals: PhoneDeal[]; models: PhoneModel[]; report: FetchReport }> {
  const started = Date.now();
  const deadline = started + (opts.deadlineMs ?? 240_000);
  const failed: FetchReport["failed"] = [];
  const delisted: FetchReport["delisted"] = [];
  const warnings: string[] = [];

  // Any site path: a few models live under network-specific sections (e.g. /talkmobile-mobile-phone-deals/…).
  const known = new Set(knownModelPaths.filter(p => p.startsWith("/")).map(p => p.replace(/[?#].*$/, "")));
  const discovered = new Set<string>();
  await pool(BRAND_PAGES, 2, async path => {
    try {
      for (const p of parseBrandPage((await fetchPage(path)).html)) if (!known.has(p)) discovered.add(p);
    } catch (e) {
      warnings.push(`${path}: brand page failed (${e instanceof Error ? e.message : e})`);
    }
  });

  const paths = [...known, ...discovered];
  const deals: PhoneDeal[] = [];
  const models: PhoneModel[] = [];
  const newModels: string[] = [];
  let parsed = 0;

  await pool(paths, opts.concurrency ?? 3, async path => {
    if (Date.now() > deadline) {
      failed.push({ path, error: "skipped: out of time" });
      return;
    }
    try {
      const { html, finalPath } = await fetchPage(path);
      // Discovered links include accessories and old handsets; only known models count as delisted.
      const gone = (reason: string) => {
        if (known.has(path)) delisted.push({ path, reason });
      };
      if (finalPath !== path) return gone(`redirects to ${finalPath}`);
      const page = parseModelPage(html, path);
      if (!page) return gone("no product on page");
      if (known.has(path)) warnings.push(...page.warnings.filter(w => !w.endsWith("no deals on page")));
      if (!page.model || !page.deals.length) return gone("no contract deals on page");
      parsed++;
      deals.push(...page.deals);
      models.push(page.model);
      if (!known.has(path)) newModels.push(`${page.model.brand} ${page.model.model}`);
    } catch (e) {
      failed.push({ path, error: e instanceof Error ? e.message : String(e) });
    }
  });

  // Deterministic order so drafts diff cleanly: by brand, model, network, price.
  deals.sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model) || a.network.localeCompare(b.network) || a.monthly - b.monthly);
  models.sort((a, b) => a.brand.localeCompare(b.brand) || a.model.localeCompare(b.model));

  return {
    deals,
    models,
    report: { pages: paths.length, parsed, failed, delisted, warnings, newModels, ms: Date.now() - started },
  };
}
