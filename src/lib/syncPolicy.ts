// Auto-publish rules for scheduled Fonehouse syncs. Pure (type-only imports) so tests run it in Node.

import type { Catalogue, CatalogueDiff } from "./catalogue";
import type { FetchReport } from "./fonehouse";

/** Auto-publish limits for cron runs. Anything bigger waits for a person. */
export const AUTO_PUBLISH = {
  maxRemovedShare: 0.1,
  maxRemovedFloor: 3,
  maxAddedShare: 0.25,
  maxAddedFloor: 5,
  maxPriceMove: 0.15,
};

/** Pure: why a draft shouldn't auto-publish (empty = fine). Exported for tests. */
export function autoPublishBlockers(
  live: { source: string; data: Catalogue },
  diff: CatalogueDiff,
  draft: Catalogue,
  report: Pick<FetchReport, "failed">
): string[] {
  const reasons: string[] = [];
  if (live.source === "seed") reasons.push("First Fonehouse sync: the live catalogue is still the built-in snapshot, so review it once.");
  if (report.failed.length) reasons.push(`${report.failed.length} model page(s) couldn't be read.`);

  const liveDeals = live.data.phoneDeals.length;
  const removed = diff.phoneDeals.removed.length;
  const added = diff.phoneDeals.added.length;
  const maxRemoved = Math.max(AUTO_PUBLISH.maxRemovedFloor, Math.floor(liveDeals * AUTO_PUBLISH.maxRemovedShare));
  const maxAdded = Math.max(AUTO_PUBLISH.maxAddedFloor, Math.floor(liveDeals * AUTO_PUBLISH.maxAddedShare));
  if (removed > maxRemoved) reasons.push(`${removed} deals removed (auto-publish allows ${maxRemoved}).`);
  if (added > maxAdded) reasons.push(`${added} deals added (auto-publish allows ${maxAdded}).`);

  const before = new Map(live.data.phoneDeals.map(d => [d.id, d]));
  const after = new Map(draft.phoneDeals.map(d => [d.id, d]));
  const bigMoves: string[] = [];
  for (const c of diff.phoneDeals.changed) {
    const a = before.get(c.key);
    const b = after.get(c.key);
    if (!a || !b) continue;
    for (const field of ["monthly", "upfront"] as const) {
      const from = a[field];
      const to = b[field];
      const move = from === 0 ? (to === 0 ? 0 : Infinity) : Math.abs(to - from) / from;
      // Small upfront changes (e.g. £0 → £9) aren't worth a review; only judge upfront moves over £20.
      if (move > AUTO_PUBLISH.maxPriceMove && (field === "monthly" || Math.abs(to - from) > 20)) {
        bigMoves.push(`${c.label}: ${field} £${from} → £${to}`);
      }
    }
  }
  if (bigMoves.length) {
    reasons.push(
      `${bigMoves.length} price move(s) over ${AUTO_PUBLISH.maxPriceMove * 100}%: ${bigMoves.slice(0, 3).join("; ")}${bigMoves.length > 3 ? "…" : ""}`
    );
  }
  return reasons;
}
