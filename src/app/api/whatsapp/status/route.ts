import { requireAdmin } from "@/lib/auth";
import { whatsappProvider } from "@/lib/whatsapp";

export const runtime = "nodejs";

/** What the WhatsApp agent page needs to show the go-live checklist. Never returns secret values. */
export async function GET(req: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const origin = (process.env.NEXT_PUBLIC_APP_URL?.trim() || new URL(req.url).origin).replace(/\/$/, "");
  return Response.json({
    provider: whatsappProvider(),
    webhookUrl: `${origin}/api/whatsapp/webhook`,
    checks: {
      claude: !!process.env.ANTHROPIC_API_KEY?.trim(),
      metaSecret: !!process.env.META_APP_SECRET?.trim(),
      verifyToken: !!process.env.META_WA_VERIFY_TOKEN?.trim(),
      publicUrl: !!process.env.NEXT_PUBLIC_APP_URL?.trim() && !/localhost/.test(process.env.NEXT_PUBLIC_APP_URL),
      storage: !!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
    },
  });
}
