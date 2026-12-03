import fs from "fs";
import path from "path";
import { z } from "zod";
import { getSupabaseAdmin } from "./supabase";
import {
  phoneDeals,
  phoneModels,
  simOnlyPlans,
  simFreePhones,
  refurbPhones,
  type PhoneDeal,
  type PhoneModel,
  type SimOnlyPlan,
  type SimFreePhone,
  type RefurbPhone,
} from "./plans";

/**
 * The network-deal catalogue (Fonehouse tariffs) the bot quotes and the admin manages.
 *
 * Three slots, stored in Supabase `app_state` (or `.data/catalogue.json` without Supabase):
 *   live      what the bot, storefront and admin show
 *   draft     a sync or import waiting for review; never shown to customers
 *   previous  the live catalogue before the last publish, for one-step rollback
 *
 * Until something is published, live is the snapshot in ./plans.ts.
 */

export type Catalogue = {
  phoneDeals: PhoneDeal[];
  phoneModels: PhoneModel[];
  simOnlyPlans: SimOnlyPlan[];
  simFreePhones: SimFreePhone[];
  refurbPhones: RefurbPhone[];
};

export type CatalogueList = keyof Catalogue;
export const CATALOGUE_LISTS: CatalogueList[] = ["phoneDeals", "phoneModels", "simOnlyPlans", "simFreePhones", "refurbPhones"];

export type CatalogueSnapshot = {
  version: number;
  source: string; // "seed", "import", "fonehouse", …
  createdAt: string; // ISO
  publishedAt?: string;
  publishedBy?: string;
  note?: string;
  data: Catalogue;
};

type Slot = "live" | "draft" | "previous";
const SLOT_KEYS: Record<Slot, string> = {
  live: "catalogueLive",
  draft: "catalogueDraft",
  previous: "cataloguePrevious",
};
export const CATALOGUE_STATE_KEYS = Object.values(SLOT_KEYS);

export const SEED_SNAPSHOT: CatalogueSnapshot = {
  version: 0,
  source: "seed",
  createdAt: "2026-08-24T14:00:00.000Z",
  note: "Built-in snapshot from src/lib/plans.ts",
  data: { phoneDeals, phoneModels, simOnlyPlans, simFreePhones, refurbPhones },
};

// ---------- validation ----------

const money = z.number().finite().min(0).max(5000);
const allowance = z.union([z.number().finite().min(0), z.literal("unlimited")]);
const network = z.enum(["EE", "O2", "Vodafone", "Three", "Talkmobile", "iD Mobile", "Sky Mobile", "Lebara", "SMARTY", "SIM Free", "Unknown"]);
const brand = z.enum(["Apple", "Samsung", "Google", "Honor", "Doro", "Other"]);
const rises = z.array(z.object({ from: z.string(), monthly: money })).optional();

const catalogueSchema = z.object({
  phoneDeals: z.array(
    z.object({
      id: z.string().min(1),
      brand,
      model: z.string().min(1),
      storageGb: z.number().finite().min(0),
      colour: z.string(),
      network,
      monthly: money.max(500),
      upfront: money,
      contractMonths: z.number().int().min(1).max(48),
      dataGb: allowance,
      fiveG: z.boolean(),
      minutes: allowance,
      texts: allowance,
      totalCost: money.max(20000).optional(),
      priceRises: rises,
      url: z.string(),
      tags: z.array(z.enum(["featured", "back-to-school", "free-gift", "upgrade", "fonehouse-recommends", "out-of-stock"])).optional(),
    })
  ),
  phoneModels: z.array(
    z.object({
      brand,
      model: z.string().min(1),
      fromMonthly: money.max(500),
      simFreeFrom: money.optional(),
      storages: z.array(z.number().finite().min(0)),
      colours: z.array(z.string()),
      url: z.string(),
    })
  ),
  simOnlyPlans: z.array(
    z.object({
      id: z.string().min(1),
      network,
      monthly: money.max(500),
      contractMonths: z.number().int().min(1).max(48),
      dataGb: allowance,
      fiveG: z.boolean(),
      minutes: allowance,
      texts: allowance,
      upfront: money,
      cashback: money.optional(),
      priceRises: rises,
    })
  ),
  simFreePhones: z.array(
    z.object({
      id: z.string().min(1),
      brand,
      model: z.string().min(1),
      storageGb: z.number().finite().min(0).optional(),
      colours: z.array(z.string()),
      price: money,
      url: z.string(),
    })
  ),
  refurbPhones: z.array(
    z.object({
      id: z.string().min(1),
      brand,
      model: z.string().min(1),
      storageGb: z.number().finite().min(0),
      colour: z.string(),
      grade: z.enum(["Excellent", "Good", "Fair"]),
      simFreePrice: money,
      url: z.string(),
    })
  ),
});

/** Stable key for a row: its id, or brand + model for the model range (which has no id). */
export function rowKey(list: CatalogueList, row: unknown): string {
  if (list === "phoneModels") {
    const m = row as PhoneModel;
    return `${m.brand}|${m.model}`;
  }
  return (row as { id: string }).id;
}

/** A list that shrinks by more than this share in one sync is treated as a broken scrape. */
const MAX_SHRINK = 0.5;
/** Lists smaller than this aren't shrink-checked (too few rows to judge). */
const SHRINK_MIN_ROWS = 10;

export type ValidationResult = { ok: true; data: Catalogue; warnings: string[] } | { ok: false; errors: string[] };

export function validateCatalogue(input: unknown, against?: Catalogue): ValidationResult {
  const parsed = catalogueSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      errors: parsed.error.issues.slice(0, 20).map(i => `${i.path.join(".") || "catalogue"}: ${i.message}`),
    };
  }
  const data = parsed.data as Catalogue;
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const list of CATALOGUE_LISTS) {
    const keys = new Set<string>();
    for (const row of data[list]) {
      const key = rowKey(list, row);
      if (keys.has(key)) errors.push(`${list}: duplicate row "${key}"`);
      keys.add(key);
    }
    if (against) {
      const before = against[list].length;
      const after = data[list].length;
      if (before >= SHRINK_MIN_ROWS && after < before * (1 - MAX_SHRINK)) {
        errors.push(`${list}: ${after} rows vs ${before} live. That drop looks like a broken sync, so it was refused.`);
      } else if (before > 0 && after === 0) {
        warnings.push(`${list}: empty (was ${before})`);
      }
    }
  }
  if (CATALOGUE_LISTS.every(l => data[l].length === 0)) errors.push("Catalogue is empty.");
  return errors.length ? { ok: false, errors } : { ok: true, data, warnings };
}

// ---------- diff ----------

export type RowChange = { key: string; label: string; fields: { field: string; before: unknown; after: unknown }[] };
export type ListDiff = { added: { key: string; label: string }[]; removed: { key: string; label: string }[]; changed: RowChange[] };
export type CatalogueDiff = Record<CatalogueList, ListDiff> & {
  totals: { added: number; removed: number; changed: number; priceUp: number; priceDown: number };
};

const PRICE_FIELDS = ["monthly", "upfront", "fromMonthly", "price", "simFreePrice", "totalCost", "simFreeFrom"];

export function rowLabel(list: CatalogueList, row: unknown): string {
  switch (list) {
    case "phoneDeals": {
      const d = row as PhoneDeal;
      return `${d.model} ${d.storageGb}GB ${d.colour} · ${d.network} · ${d.contractMonths}m ${d.dataGb === "unlimited" ? "Unlimited" : d.dataGb + "GB"}`;
    }
    case "phoneModels":
      return `${(row as PhoneModel).brand} ${(row as PhoneModel).model}`;
    case "simOnlyPlans": {
      const p = row as SimOnlyPlan;
      return `${p.network} SIM · ${p.contractMonths}m ${p.dataGb === "unlimited" ? "Unlimited" : p.dataGb + "GB"}`;
    }
    case "simFreePhones":
      return `${(row as SimFreePhone).brand} ${(row as SimFreePhone).model} SIM-free`;
    case "refurbPhones": {
      const r = row as RefurbPhone;
      return `${r.model} ${r.storageGb}GB ${r.grade} refurb`;
    }
  }
}

export function diffCatalogues(before: Catalogue, after: Catalogue): CatalogueDiff {
  const totals = { added: 0, removed: 0, changed: 0, priceUp: 0, priceDown: 0 };
  const out = { totals } as CatalogueDiff;

  for (const list of CATALOGUE_LISTS) {
    const a = new Map(before[list].map(r => [rowKey(list, r), r as unknown as Record<string, unknown>]));
    const b = new Map(after[list].map(r => [rowKey(list, r), r as unknown as Record<string, unknown>]));
    const diff: ListDiff = { added: [], removed: [], changed: [] };

    for (const [key, row] of b) {
      const old = a.get(key);
      if (!old) {
        diff.added.push({ key, label: rowLabel(list, row) });
        continue;
      }
      const fields = [...new Set([...Object.keys(old), ...Object.keys(row)])]
        .filter(f => JSON.stringify(old[f]) !== JSON.stringify(row[f]))
        .map(field => ({ field, before: old[field], after: row[field] }));
      if (fields.length) {
        diff.changed.push({ key, label: rowLabel(list, row), fields });
        for (const f of fields) {
          if (PRICE_FIELDS.includes(f.field) && typeof f.before === "number" && typeof f.after === "number") {
            if (f.after > f.before) totals.priceUp++;
            else totals.priceDown++;
          }
        }
      }
    }
    for (const [key, row] of a) if (!b.has(key)) diff.removed.push({ key, label: rowLabel(list, row) });

    totals.added += diff.added.length;
    totals.removed += diff.removed.length;
    totals.changed += diff.changed.length;
    out[list] = diff;
  }
  return out;
}

export function catalogueCounts(c: Catalogue): Record<CatalogueList, number> {
  return Object.fromEntries(CATALOGUE_LISTS.map(l => [l, c[l].length])) as Record<CatalogueList, number>;
}

// ---------- storage ----------

// Same rule as store.ts: without Supabase, Vercel only allows writes under /tmp.
const DATA_DIR = process.env.VERCEL ? path.join("/tmp", ".data") : path.join(process.cwd(), ".data");
const FILE = path.join(DATA_DIR, "catalogue.json");

type FileShape = Partial<Record<Slot, CatalogueSnapshot | null>> & { extra?: Record<string, unknown> };

function readFile(): FileShape {
  try {
    return JSON.parse(fs.readFileSync(FILE, "utf8")) as FileShape;
  } catch {
    return {};
  }
}

async function readSlots(slots: Slot[]): Promise<Partial<Record<Slot, CatalogueSnapshot | null>>> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const file = readFile();
    return Object.fromEntries(slots.map(s => [s, file[s] ?? null]));
  }
  const { data, error } = await sb
    .from("app_state")
    .select("key,data")
    .in("key", slots.map(s => SLOT_KEYS[s]));
  if (error) throw error;
  const byKey = new Map((data as { key: string; data: CatalogueSnapshot | null }[]).map(r => [r.key, r.data]));
  return Object.fromEntries(slots.map(s => [s, byKey.get(SLOT_KEYS[s]) ?? null]));
}

async function writeSlots(values: Partial<Record<Slot, CatalogueSnapshot | null>>) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ ...readFile(), ...values }), "utf8");
    return;
  }
  const entries = Object.entries(values) as [Slot, CatalogueSnapshot | null][];
  const clear = entries.filter(([, v]) => !v).map(([s]) => SLOT_KEYS[s]);
  const upserts = entries
    .filter(([, v]) => v)
    .map(([s, v]) => ({ key: SLOT_KEYS[s], data: v, updated_at: new Date().toISOString() }));
  if (upserts.length) {
    const { error } = await sb.from("app_state").upsert(upserts, { onConflict: "key" });
    if (error) throw error;
  }
  if (clear.length) {
    const { error } = await sb.from("app_state").delete().in("key", clear);
    if (error) throw error;
  }
}

/** Small catalogue-side state (e.g. the sync log), in app_state or the local catalogue file. */
export async function readCatalogueValue<T>(key: string): Promise<T | null> {
  const sb = getSupabaseAdmin();
  if (!sb) return (readFile().extra?.[key] as T | undefined) ?? null;
  const { data, error } = await sb.from("app_state").select("data").eq("key", key).maybeSingle();
  if (error) throw error;
  return (data?.data as T | undefined) ?? null;
}

export async function writeCatalogueValue(key: string, value: unknown) {
  const sb = getSupabaseAdmin();
  if (!sb) {
    const file = readFile();
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify({ ...file, extra: { ...file.extra, [key]: value } }), "utf8");
    return;
  }
  const { error } = await sb
    .from("app_state")
    .upsert({ key, data: value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw error;
}

// ---------- live catalogue (cached) ----------

// Each server instance re-reads at most once a minute, so a publish reaches every instance within 60s.
// The same object is returned between refreshes, which keeps the bot's system prompt byte-identical
// (and prompt-cached) until the catalogue actually changes.
const TTL_MS = 60_000;
let cached: { snap: CatalogueSnapshot; at: number } | null = null;

export async function getLiveSnapshot(): Promise<CatalogueSnapshot> {
  if (cached && Date.now() - cached.at < TTL_MS) return cached.snap;
  let snap = SEED_SNAPSHOT;
  try {
    const { live } = await readSlots(["live"]);
    if (live) snap = cached?.snap.version === live.version && cached.snap.publishedAt === live.publishedAt ? cached.snap : live;
  } catch (err) {
    // Storage hiccup: keep serving what we had rather than failing the chat.
    console.error("[catalogue] read failed, serving cached/seed catalogue", err);
    if (cached) snap = cached.snap;
  }
  cached = { snap, at: Date.now() };
  return snap;
}

export async function getCatalogue(): Promise<Catalogue> {
  return (await getLiveSnapshot()).data;
}

// ---------- admin operations ----------

export type CatalogueState = {
  live: Omit<CatalogueSnapshot, "data"> & { counts: Record<CatalogueList, number> };
  draft: (Omit<CatalogueSnapshot, "data"> & { counts: Record<CatalogueList, number>; diff: CatalogueDiff }) | null;
  previous: (Omit<CatalogueSnapshot, "data"> & { counts: Record<CatalogueList, number> }) | null;
};

const meta = ({ data, ...rest }: CatalogueSnapshot) => ({ ...rest, counts: catalogueCounts(data) });

export async function getCatalogueState(): Promise<{ state: CatalogueState; live: Catalogue; draft: Catalogue | null }> {
  const slots = await readSlots(["live", "draft", "previous"]);
  const live = slots.live ?? SEED_SNAPSHOT;
  const draft = slots.draft ?? null;
  return {
    state: {
      live: meta(live),
      draft: draft ? { ...meta(draft), diff: diffCatalogues(live.data, draft.data) } : null,
      previous: slots.previous ? meta(slots.previous) : null,
    },
    live: live.data,
    draft: draft?.data ?? null,
  };
}

/** Validates `input` against the live catalogue and stores it as the draft. Never touches live. */
export async function saveDraft(
  input: unknown,
  source: string,
  note?: string
): Promise<{ ok: true; warnings: string[]; diff: CatalogueDiff } | { ok: false; errors: string[] }> {
  const { live } = await readSlots(["live"]);
  const base = live ?? SEED_SNAPSHOT;
  const result = validateCatalogue(input, base.data);
  if (!result.ok) return result;
  const draft: CatalogueSnapshot = {
    version: base.version + 1,
    source,
    createdAt: new Date().toISOString(),
    note,
    data: result.data,
  };
  await writeSlots({ draft });
  return { ok: true, warnings: result.warnings, diff: diffCatalogues(base.data, result.data) };
}

export async function discardDraft() {
  await writeSlots({ draft: null });
}

/** Draft → live, live → previous. */
export async function publishDraft(by: string): Promise<CatalogueSnapshot> {
  const { live, draft } = await readSlots(["live", "draft"]);
  if (!draft) throw new Error("There is no draft to publish.");
  const base = live ?? SEED_SNAPSHOT;
  const next: CatalogueSnapshot = {
    ...draft,
    version: Math.max(draft.version, base.version + 1),
    publishedAt: new Date().toISOString(),
    publishedBy: by,
  };
  await writeSlots({ live: next, previous: base, draft: null });
  cached = null;
  return next;
}

/** Swaps live and previous. Publishing again after a rollback is a normal publish. */
export async function rollback(by: string): Promise<CatalogueSnapshot> {
  const { live, previous } = await readSlots(["live", "previous"]);
  if (!previous) throw new Error("There is no previous catalogue to roll back to.");
  const base = live ?? SEED_SNAPSHOT;
  const restored: CatalogueSnapshot = {
    ...previous,
    version: base.version + 1,
    publishedAt: new Date().toISOString(),
    publishedBy: by,
    note: `Rollback to v${previous.version}${previous.note ? ` (${previous.note})` : ""}`,
  };
  await writeSlots({ live: restored, previous: base });
  cached = null;
  return restored;
}
