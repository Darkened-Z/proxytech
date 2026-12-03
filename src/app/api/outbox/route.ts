import { requireAdmin } from "@/lib/auth";
import { isEmailConfigured } from "@/lib/email";
import { readDb, writeDb } from "@/lib/store";

export const runtime = "nodejs";

/** Every automatic email (order confirmation, dispatch, delivered, chat follow-up, staff alerts). */
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const db = await readDb({ lists: ["outbox"] });
  return Response.json({ emails: db.outbox, resendConnected: isEmailConfigured() });
}

/** Clears the log only; it never un-sends anything. */
export async function DELETE() {
  const denied = await requireAdmin();
  if (denied) return denied;
  const db = await readDb({ lists: ["outbox"] });
  db.outbox = [];
  await writeDb(db);
  return Response.json({ ok: true });
}
