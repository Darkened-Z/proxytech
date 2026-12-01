import crypto from "crypto";
import { requireAdmin } from "@/lib/auth";
import { sendWhatsApp } from "@/lib/whatsapp";
import { handleWhatsAppInbound, type InboundKind } from "@/lib/whatsappAgent";

export const runtime = "nodejs";

/** Meta Cloud API webhook verification handshake. */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("hub.mode");
  const token = searchParams.get("hub.verify_token");
  const challenge = searchParams.get("hub.challenge");
  const expected = process.env.META_WA_VERIFY_TOKEN?.trim();

  if (expected && mode === "subscribe" && token === expected && challenge) {
    return new Response(challenge, { status: 200, headers: { "content-type": "text/plain" } });
  }
  return Response.json({ error: "Verification failed" }, { status: 403 });
}

/**
 * Inbound messages from Meta Cloud API (signed with X-Hub-Signature-256), Twilio
 * (signed with X-Twilio-Signature), or the admin test phone / Settings simulator (requires a session).
 * All of them go through the UK WhatsApp agent in lib/whatsappAgent.ts.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const contentType = req.headers.get("content-type") || "";

  if (contentType.includes("application/x-www-form-urlencoded")) {
    const params = new URLSearchParams(raw);
    if (!verifyTwilio(req, params)) {
      return Response.json({ error: "Invalid signature" }, { status: 403 });
    }
    const phone = (params.get("From") || "").replace(/^whatsapp:/i, "");
    const text = params.get("ButtonText") || params.get("Body") || "";
    const media = params.get("MediaContentType0") || "";
    const kind: InboundKind = media
      ? mediaKind(media.split("/")[0])
      : params.get("Latitude")
      ? "location"
      : "text";
    if (!phone || (kind === "text" && !text.trim())) return twiml();
    if (seenBefore(params.get("MessageSid"))) return twiml();

    const { reply } = await handleWhatsAppInbound({
      phone,
      name: params.get("ProfileName") || phone,
      text,
      kind,
      channelLabel: "TWILIO",
    });
    return twiml(reply ?? undefined);
  }

  const metaSignature = req.headers.get("x-hub-signature-256");
  if (metaSignature) {
    if (!verifyMeta(raw, metaSignature)) {
      return Response.json({ error: "Invalid signature" }, { status: 403 });
    }
    const value = JSON.parse(raw)?.entry?.[0]?.changes?.[0]?.value;
    const msg = value?.messages?.[0];
    // Delivery/read status callbacks carry no message; acknowledge so Meta doesn't retry.
    if (!msg) return Response.json({ status: "ignored" });
    // Meta retries a webhook it thinks failed; don't answer the same message twice.
    if (seenBefore(msg.id)) return Response.json({ status: "duplicate" });

    const text: string =
      msg.text?.body ??
      msg.button?.text ??
      msg.interactive?.button_reply?.title ??
      msg.interactive?.list_reply?.title ??
      msg.image?.caption ??
      "";
    const kind: InboundKind =
      msg.type === "text" || msg.type === "button" || msg.type === "interactive" ? "text" : mediaKind(msg.type);

    const phone = `+${String(msg.from).replace(/^\+/, "")}`;
    const result = await handleWhatsAppInbound({
      phone,
      name: value.contacts?.[0]?.profile?.name || phone,
      text: kind === "image" ? "" : text,
      kind,
      channelLabel: "WA CLOUD",
    });
    const sent = result.reply ? (await sendWhatsApp(phone, result.reply)).ok : false;
    return Response.json({ status: "processed", conversationId: result.conversationId, sent });
  }

  const denied = await requireAdmin();
  if (denied) return denied;

  let body: Partial<{ phone: string; name: string; text: string; kind: InboundKind; test: boolean }>;
  try {
    body = JSON.parse(raw);
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const kind = body.kind ?? "text";
  if (kind === "text" && !body.text?.trim()) {
    return Response.json({ status: "ignored", reason: "Empty message text" });
  }
  const result = await handleWhatsAppInbound({
    phone: body.phone || "+44 7700 900412",
    name: body.name || "WhatsApp Customer",
    text: body.text || "",
    kind,
    channelLabel: body.test ? "TEST PHONE" : "SIMULATOR",
    test: body.test,
  });
  return Response.json({ status: "processed", ...result });
}

function mediaKind(type: string): InboundKind {
  return (["image", "audio", "video", "document", "sticker", "location"] as const).find(k => k === type) ?? "other";
}

// Per-instance memory is enough to swallow Meta/Twilio's quick retries.
const recentIds: string[] = [];
function seenBefore(id: string | null | undefined): boolean {
  if (!id) return false;
  if (recentIds.includes(id)) return true;
  recentIds.push(id);
  if (recentIds.length > 500) recentIds.shift();
  return false;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function verifyMeta(raw: string, header: string): boolean {
  const secret = process.env.META_APP_SECRET?.trim();
  if (!secret) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(raw).digest("hex");
  return safeEqual(expected, header);
}

// https://www.twilio.com/docs/usage/webhooks/webhooks-security
function verifyTwilio(req: Request, params: URLSearchParams): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN?.trim();
  const header = req.headers.get("x-twilio-signature");
  if (!token || !header) return false;

  // Behind Vercel's proxy req.url can differ from the URL Twilio signed, so prefer the configured public origin.
  const reqUrl = new URL(req.url);
  const appUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const url = appUrl ? new URL(reqUrl.pathname + reqUrl.search, appUrl).toString() : req.url;

  const payload = [...params.keys()]
    .filter((k, i, all) => all.indexOf(k) === i)
    .sort()
    .reduce((acc, key) => acc + params.getAll(key).map(v => key + v).join(""), url);
  const expected = crypto.createHmac("sha1", token).update(payload).digest("base64");
  return safeEqual(expected, header);
}

function twiml(reply?: string) {
  const escaped = reply
    ?.replace(/\*\*/g, "*")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  const body = escaped ? `<Message>${escaped}</Message>` : "";
  return new Response(`<?xml version="1.0" encoding="UTF-8"?><Response>${body}</Response>`, {
    headers: { "content-type": "text/xml" },
  });
}
