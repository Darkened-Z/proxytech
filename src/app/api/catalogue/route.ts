import { readDb, writeDb } from "@/lib/store";
import { getAdmin, requireAdmin } from "@/lib/auth";
import { discardDraft, getCatalogueState, publishDraft, rollback, saveDraft } from "@/lib/catalogue";
import { getSyncLog, runCatalogueSync, syncHealth } from "@/lib/catalogueSync";

export const runtime = "nodejs";
// A manual "Sync from Fonehouse" fetches ~40 pages.
export const maxDuration = 300;

/**
 * GET                  live catalogue + draft/previous metadata (with diff) + custom admin rows
 * GET ?format=json     the live catalogue as a downloadable JSON file (edit and re-import it)
 * POST { action }      "sync" | "import" | "publish" | "discard" | "rollback"
 * POST { type }        "plan" | "device": the admin's hand-added cards (unchanged)
 */
export async function GET(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { state, live } = await getCatalogueState();

  if (new URL(req.url).searchParams.get("format") === "json") {
    return new Response(JSON.stringify(live, null, 2), {
      headers: {
        "content-type": "application/json",
        "content-disposition": `attachment; filename="catalogue-v${state.live.version}.json"`,
      },
    });
  }

  const [db, log] = await Promise.all([readDb({ lists: ["customPlans", "customDevices"] }), getSyncLog()]);
  return Response.json({
    catalogue: live,
    state,
    sync: { log: log.slice(0, 10), health: syncHealth(log) },
    customPlans: db.customPlans,
    customDevices: db.customDevices,
  });
}

export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return Response.json({ error: "Unauthorized" }, { status: 401 });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  try {
    switch (body.action) {
      case "sync": {
        // Manual syncs always stop at a draft for review.
        const run = await runCatalogueSync("manual", admin.email);
        return Response.json({ run }, { status: run.status === "failed" ? 502 : 200 });
      }

      case "import": {
        const result = await saveDraft(body.catalogue, "import", typeof body.note === "string" ? body.note : undefined);
        if (!result.ok) return Response.json({ error: "Catalogue rejected", errors: result.errors }, { status: 422 });
        return Response.json({ ok: true, warnings: result.warnings, totals: result.diff.totals });
      }

      case "publish": {
        const snap = await publishDraft(admin.email);
        return Response.json({ ok: true, version: snap.version });
      }

      case "discard":
        await discardDraft();
        return Response.json({ ok: true });

      case "rollback": {
        const snap = await rollback(admin.email);
        return Response.json({ ok: true, version: snap.version });
      }
    }
  } catch (e) {
    return Response.json({ error: e instanceof Error ? e.message : String(e) }, { status: 409 });
  }

  try {
    const db = await readDb({ lists: ["customPlans", "customDevices"] });

    if (body.type === "plan") {
      const monthly = Number(body.monthly) || 25;
      const upfront = Number(body.upfront) || 0;
      const months = Number(body.contractMonths) || 24;
      const kind = body.kind === "SIM only" ? "SIM only" : "Contract";
      const plan = {
        id: `custom-plan-${Date.now()}`,
        network: (body.network as typeof db.customPlans[number]["network"]) || "Three",
        title: (body.title as string) || "Custom Tariff",
        sub: (body.sub as string) || "100GB 5G · Unlimited mins & texts",
        monthly,
        monthlyLabel: `£${monthly.toFixed(monthly % 1 ? 2 : 0)} / mo`,
        contractLabel:
          kind === "SIM only" && months === 1
            ? `Rolling · £${upfront} upfront`
            : `${months}m · £${upfront} upfront`,
        extraRight:
          kind === "Contract"
            ? `Total £${(monthly * months + upfront).toLocaleString()}`
            : body.cashback
            ? `£${body.cashback} cashback`
            : "",
        kind: kind as "Contract" | "SIM only",
        tag: "featured",
      };
      db.customPlans.unshift(plan);
      await writeDb(db);
      return Response.json({ plan, customPlans: db.customPlans }, { status: 201 });
    }

    if (body.type === "device") {
      const device = {
        id: `DEV-${Math.floor(1200 + Math.random() * 8000)}`,
        brand: (body.brand as typeof db.customDevices[number]["brand"]) || "Apple",
        name: (body.name as string) || "Custom Handset",
        variant: (body.variant as string) || "256 GB · Black",
        price: (body.price as string) || "£799",
        meta: (body.meta as string) || "In stock · Next-day",
        kind: ((body.kind as string) || "New") as "New" | "SIM-free" | "Refurbished",
      };
      db.customDevices.unshift(device);
      await writeDb(db);
      return Response.json({ device, customDevices: db.customDevices }, { status: 201 });
    }

    return Response.json({ error: "Unknown catalogue action" }, { status: 400 });
  } catch (e) {
    return Response.json({ error: "Invalid catalogue request", detail: String(e) }, { status: 400 });
  }
}
