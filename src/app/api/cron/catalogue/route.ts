import crypto from "crypto";
import { runCatalogueSync } from "@/lib/catalogueSync";

export const runtime = "nodejs";
// ~40 Fonehouse pages, three at a time; the sync itself stops fetching at 230s.
export const maxDuration = 300;

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const given = req.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  return (
    !!secret &&
    given.length === expected.length &&
    crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected))
  );
}

/** Vercel Cron calls this daily (vercel.json): sync Fonehouse prices, auto-publish small changes. */
export async function GET(req: Request) {
  if (!authorized(req)) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const run = await runCatalogueSync("cron");
  return Response.json(run, { status: run.status === "failed" ? 500 : 200 });
}
