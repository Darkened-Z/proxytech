import {
  diffCatalogues,
  discardDraft,
  getCatalogueState,
  publishDraft,
  readCatalogueValue,
  saveDraft,
  writeCatalogueValue,
  type Catalogue,
  type CatalogueDiff,
} from "./catalogue";
import { fetchFonehouseDeals } from "./fonehouse";
import { autoPublishBlockers } from "./syncPolicy";
import { readDb } from "./store";
import { alertCatalogueSync } from "./notify";
import type { PhoneDeal, PhoneModel } from "./plans";

/**
 * One Fonehouse sync: fetch → draft → (cron only) auto-publish when the change is small,
 * otherwise hold the draft for review and email the contact address. Every run is logged.
 *
 * The sync only owns contract deals and the model range. SIM-only, SIM-free and refurbished
 * lists are carried over from the live catalogue unchanged.
 */

export type SyncTrigger = "cron" | "manual";
export type SyncStatus = "published" | "review" | "no-change" | "failed" | "skipped";

export type SyncRun = {
  id: string;
  at: string; // ISO start time
  ms: number;
  trigger: SyncTrigger;
  by?: string;
  status: SyncStatus;
  /** Why it was held, failed or skipped. */
  reasons: string[];
  totals?: CatalogueDiff["totals"];
  version?: number;
  pages?: number;
  parsed?: number;
  failedPages?: { path: string; error: string }[];
  delisted?: { path: string; reason: string }[];
  newModels?: string[];
  warnings?: string[];
};

const LOG_KEY = "catalogueSyncLog";
const LOG_LIMIT = 30;

/** A sync that reads under this share of the known model pages is treated as a failure. */
const MIN_PARSED_SHARE = 0.5;
/** No successful sync for this long marks the catalogue as stale in admin. */
export const STALE_AFTER_MS = 48 * 60 * 60 * 1000;

export async function getSyncLog(): Promise<SyncRun[]> {
  return (await readCatalogueValue<SyncRun[]>(LOG_KEY)) ?? [];
}

async function logRun(run: SyncRun) {
  const log = await getSyncLog();
  await writeCatalogueValue(LOG_KEY, [run, ...log].slice(0, LOG_LIMIT));
}

export function syncHealth(log: SyncRun[], now = Date.now()) {
  const lastOk = log.find(r => r.status === "published" || r.status === "no-change" || r.status === "review");
  const last = log[0] ?? null;
  return {
    last,
    lastSuccessAt: lastOk?.at ?? null,
    stale: !lastOk || now - Date.parse(lastOk.at) > STALE_AFTER_MS,
    failingStreak: log.findIndex(r => r.status !== "failed") === -1 ? log.length : log.findIndex(r => r.status !== "failed"),
  };
}

/** Fetched models keep any colours/storages the page didn't list but the live model had. */
function mergeModels(fetched: PhoneModel[], live: PhoneModel[]): PhoneModel[] {
  const byKey = new Map(live.map(m => [`${m.brand}|${m.model}`, m]));
  return fetched.map(m => {
    const old = byKey.get(`${m.brand}|${m.model}`);
    if (!old) return m;
    return {
      ...m,
      colours: m.colours.length > 1 ? m.colours : [...new Set([...m.colours, ...old.colours])].sort(),
      storages: [...new Set([...m.storages, ...old.storages])].sort((a, b) => a - b),
    };
  });
}

/** Pages that failed to load keep their live deals and model, so a timeout isn't read as "delisted". */
function carryOverFailed(
  live: Catalogue,
  failed: { path: string }[],
  deals: PhoneDeal[],
  models: PhoneModel[]
): { deals: PhoneDeal[]; models: PhoneModel[] } {
  const failedPaths = new Set(failed.map(f => f.path));
  const samePage = (url: string) => failedPaths.has(url.replace(/[?#].*$/, ""));
  const haveDeal = new Set(deals.map(d => d.id));
  const haveModel = new Set(models.map(m => `${m.brand}|${m.model}`));
  return {
    deals: [...deals, ...live.phoneDeals.filter(d => samePage(d.url) && !haveDeal.has(d.id))],
    models: [...models, ...live.phoneModels.filter(m => samePage(m.url) && !haveModel.has(`${m.brand}|${m.model}`))],
  };
}

let running: Promise<SyncRun> | null = null;

/** Runs a sync; concurrent calls on the same instance share one run. */
export function runCatalogueSync(trigger: SyncTrigger, by?: string): Promise<SyncRun> {
  running ??= doSync(trigger, by).finally(() => {
    running = null;
  });
  return running;
}

async function doSync(trigger: SyncTrigger, by?: string): Promise<SyncRun> {
  const started = Date.now();
  const run: SyncRun = {
    id: `SYNC-${started.toString(36).toUpperCase()}`,
    at: new Date(started).toISOString(),
    ms: 0,
    trigger,
    by,
    status: "failed",
    reasons: [],
  };

  try {
    const { state, live, draft: existingDraft } = await getCatalogueState();

    // A cron run never overwrites a draft someone imported by hand and hasn't reviewed yet.
    if (trigger === "cron" && existingDraft && state.draft && state.draft.source !== "fonehouse") {
      run.status = "skipped";
      run.reasons.push(`A ${state.draft.source} draft (v${state.draft.version}) is waiting for review, so the sync didn't replace it.`);
      return await finish(run, started);
    }

    const knownPaths = live.phoneModels.map(m => m.url);
    const fetched = await fetchFonehouseDeals(knownPaths, { deadlineMs: 230_000 });
    const { report } = fetched;
    Object.assign(run, {
      pages: report.pages,
      parsed: report.parsed,
      failedPages: report.failed.slice(0, 20),
      delisted: report.delisted.slice(0, 20),
      newModels: report.newModels,
      warnings: report.warnings.slice(0, 20),
    });

    const knownCount = new Set(knownPaths.filter(p => p.startsWith("/"))).size;
    // Delisted pages loaded fine; a collapse in pages with deals is handled by the shrink guard in saveDraft.
    const loaded = knownCount - report.failed.filter(f => knownPaths.includes(f.path)).length;
    if (loaded < Math.ceil(knownCount * MIN_PARSED_SHARE)) {
      run.reasons.push(
        `Only ${loaded} of ${knownCount} known model pages could be loaded. Fonehouse may be down or blocking the sync.`
      );
      return await finish(run, started, true);
    }

    const { deals, models } = carryOverFailed(live, report.failed, fetched.deals, mergeModels(fetched.models, live.phoneModels));
    const candidate: Catalogue = { ...live, phoneDeals: deals, phoneModels: models };

    const diff = diffCatalogues(live, candidate);
    run.totals = diff.totals;
    if (diff.totals.added + diff.totals.removed + diff.totals.changed === 0) {
      run.status = "no-change";
      if (state.draft?.source === "fonehouse") await discardDraft();
      return await finish(run, started);
    }

    const saved = await saveDraft(candidate, "fonehouse", `${trigger} sync · ${report.parsed}/${report.pages} pages`);
    if (!saved.ok) {
      run.reasons.push(...saved.errors);
      return await finish(run, started, true);
    }
    run.version = state.live.version + 1;

    const blockers =
      trigger === "cron"
        ? autoPublishBlockers({ source: state.live.source, data: live }, diff, candidate, report)
        : ["Manual sync: review and publish it yourself."];

    if (blockers.length) {
      run.status = "review";
      run.reasons.push(...blockers);
      return await finish(run, started, trigger === "cron");
    }

    const snap = await publishDraft("auto-sync");
    run.status = "published";
    run.version = snap.version;
    return await finish(run, started);
  } catch (e) {
    run.status = "failed";
    run.reasons.push(e instanceof Error ? e.message : String(e));
    return await finish(run, started, true);
  }
}

async function finish(run: SyncRun, started: number, alert = false): Promise<SyncRun> {
  run.ms = Date.now() - started;
  try {
    await logRun(run);
  } catch (e) {
    console.error("[catalogue-sync] couldn't write the sync log", e);
  }
  if (alert) {
    try {
      const { settings } = await readDb({ lists: [] });
      const t = run.totals;
      await alertCatalogueSync(
        settings,
        run.status === "failed" ? "Fonehouse price sync failed" : "Fonehouse price changes need your review",
        run.status === "failed"
          ? ["The bot keeps quoting the current live prices until a sync succeeds.", ...run.reasons]
          : ["A new draft catalogue is waiting. Nothing changes for customers until someone publishes it.", ...run.reasons],
        [
          ["Run", `${run.id} (${run.trigger})`],
          ["Pages read", run.pages !== undefined ? `${run.parsed}/${run.pages}` : "—"],
          ["Changes", t ? `+${t.added} −${t.removed} ~${t.changed} (prices ↑${t.priceUp} ↓${t.priceDown})` : "—"],
          ...(run.newModels?.length ? ([["New models", run.newModels.join(", ")]] as [string, string][]) : []),
        ]
      );
    } catch (e) {
      console.error("[catalogue-sync] alert failed", e);
    }
  }
  return run;
}
