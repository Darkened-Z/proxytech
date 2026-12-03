import { readDb } from "@/lib/store";

export const runtime = "nodejs";

/** The shop's public WhatsApp Business number, for the "Chat on WhatsApp" buttons. Public on purpose. */
export async function GET() {
  const db = await readDb({ lists: [] });
  const number = db.settings.whatsapp?.displayNumber?.trim() || process.env.NEXT_PUBLIC_WHATSAPP_NUMBER?.trim() || null;
  return Response.json(
    { number, businessName: db.settings.general.businessName },
    // No caching: a number saved in Settings should show on the shop straight away.
    { headers: { "cache-control": "no-store" } }
  );
}
