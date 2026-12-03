import { after } from "next/server";
import {
  readDb,
  writeDb,
  recordChatExchange,
  recordCustomerMessage,
  type DatabaseSchema,
  type OrderRecord,
} from "./store";
import { generateBotReply, type ChatTurn } from "./bot";
import { hoursStatus } from "./hours";
import { alertHandoff, sendChatFollowUp } from "./notify";
import { DEVICE_CATALOGUE } from "./deviceDetails";

/**
 * The WhatsApp agent for UK customers. Every inbound WhatsApp message (Meta, Twilio or the
 * admin test phone) goes through here before the shared bot brain in ./bot.ts:
 *
 *   STOP / START opt-out (PECR)  →  human-owned thread stays quiet  →  photos/voice notes
 *   →  welcome + menu on first contact  →  menu numbers  →  order tracking
 *   →  vulnerable-customer check (Ofcom)  →  Claude / catalogue reply
 */

export type InboundKind = "text" | "image" | "audio" | "video" | "document" | "sticker" | "location" | "other";

export type WhatsAppInbound = {
  phone: string;
  name: string;
  text: string;
  kind?: InboundKind;
  channelLabel: string;
  /** Messages from the admin test phone: never pushed to the real WhatsApp API. */
  test?: boolean;
};

export type WhatsAppResult = {
  conversationId: string;
  reply: string | null;
  escalated: boolean;
  action: string;
};

export const TAG_OPTED_OUT = "Opted out";
export const TAG_TEST_PHONE = "Test phone";
export const TAG_NON_UK = "Non-UK number";
export const TAG_VULNERABLE = "Vulnerable · priority";

// ---------- UK phone numbers ----------

/** "07700 900412", "447700900412", "+44 (0)7700 900412" → "+44 7700 900412". Others keep a "+". */
export function normaliseUkPhone(raw: string): string {
  let d = raw.replace(/^whatsapp:/i, "").replace(/\(0\)/g, "").replace(/[^0-9]/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.startsWith("0") && d.length === 11) d = "44" + d.slice(1);
  if (d.startsWith("44") && d.length === 12) return `+44 ${d.slice(2, 6)} ${d.slice(6)}`;
  return `+${d}`;
}

export const isUkNumber = (phone: string) => phone.replace(/[^0-9]/g, "").startsWith("44");

const last10 = (phone: string) => phone.replace(/[^0-9]/g, "").slice(-10);

export const sessionIdFor = (phone: string) => `wa-${last10(phone)}`;

// ---------- keyword sets ----------

const OPT_OUT = /^\s*(stop|stop all|unsubscribe|opt out|opt-out|stop messages|remove me)\s*[.!]*\s*$/i;
const OPT_IN = /^\s*(start|unstop|subscribe|opt in|opt-in)\s*[.!]*\s*$/i;
const MENU = /^\s*(menu|help|options|0)\s*[.!?]*\s*$/i;
const GREETING = /^\s*(hi+|hello+|hey+|hiya|yo|good (morning|afternoon|evening)|morning|afternoon|evening|salam|assalam[a-z ]*)\s*[.!?]*\s*$/i;
const ORDER_ID = /\b3\s*UK[-\s]?([A-Z0-9]{6})\b/i;
const TRACK_INTENT = /\b(where('?s| is) my (order|phone|sim|parcel|delivery)|track(ing)? (my )?(order|parcel|delivery)|order status|has my order|my order)\b/i;
// Ofcom's fair-treatment guidance: spot customers who may be in vulnerable circumstances and put them with a person.
const VULNERABLE =
  /\b(bereave\w*|passed away|funeral|can'?t afford|cannot afford|struggling to pay|in debt|debt collector|lost my job|redundan\w*|disabilit\w*|disabled|carer|mental health|domestic abuse|suicid\w*|self[- ]harm|hospital)\b/i;

const EMAIL_IN = /[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}/i;
export const EMAIL_OFFER = "Want these deals by email? Just reply with your email address.";

const MEDIA_LABEL: Record<InboundKind, string> = {
  text: "",
  image: "[Photo]",
  audio: "[Voice note]",
  video: "[Video]",
  document: "[Document]",
  sticker: "[Sticker]",
  location: "[Location]",
  other: "[Unsupported message]",
};

// ---------- copy ----------

const appUrl = () => (process.env.NEXT_PUBLIC_APP_URL?.trim() || "http://localhost:3000").replace(/\/$/, "");

export const MENU_TEXT = `Reply with a number:
*1* Phones on contract
*2* SIM-only deals
*3* 5G home broadband
*4* Track my order
*5* Talk to an advisor

Reply *MENU* any time to see this again.`;

function welcomeText(name: string, uk: boolean): string {
  const first = name && !name.startsWith("+") ? ` ${name.split(" ")[0]}` : "";
  return `Hi${first}, thanks for reaching out to *ProxyTech customer support* 👋

We've got your message and we're here to help. I'm the AI assistant: I can quote phones and SIM plans, track an order, or put you through to one of our advisors.

${MENU_TEXT}

We use your messages to help with your enquiry (privacy: ${appUrl()}/#privacy). Reply *STOP* to opt out of marketing.${
    uk ? "" : "\n\nPlease note: we only sell and deliver to UK addresses."
  }`;
}

// Same figures as the /broadband page.
const BROADBAND_TEXT = () => `*Three 5G home broadband*, no landline or engineer needed:

• *5G Home Broadband (24m)*: £18.00/mo, £0 upfront, 5G Wi-Fi 6 hub included. Rises to £21.50 from Apr 2027 and £25.00 from Apr 2028.
• *5G Flexible Broadband (1-month rolling)*: £24.00/mo, £29 one-off hub fee.
• *5G Mobile MiFi (24m)*: £14.00/mo, £0 upfront.

Switching from BT, Sky or Virgin? Claim up to *£300* towards your old contract fees. Order at ${appUrl()}/broadband or reply *5* for an advisor.`;

/** Popular phone deals straight from the catalogue, for when Claude isn't available. */
function phonesText(): string {
  const picks = ["iphone-18-pro", "iphone-17", "iphone-16", "samsung-galaxy-s26-ultra", "samsung-galaxy-s25", "samsung-galaxy-z-flip7"]
    .map(slug => DEVICE_CATALOGUE[slug])
    .filter(Boolean);
  const lines = picks.map(d => {
    const cheapest = [...d.airtimePlans].sort((a, b) => a.monthly - b.monthly)[0];
    return `• *${d.model}* from £${cheapest.monthly.toFixed(2)}/mo, £${cheapest.upfront} upfront (${d.colors.length} colours)`;
  });
  return `Popular *pay-monthly phones* right now. Every phone comes with a SIM plan with *unlimited UK calls & texts*: 50GB, 100GB or unlimited data.

${lines.join("\n")}

We also have the iPhone 18 Pro Max, iPhone Fold, iPhone Air, the full iPhone 16 and 17 range, Galaxy S24, S25 and S26, and Galaxy Z Fold and Flip. Tell me a model, or see them all at ${appUrl()}/phones`;
}

/** Menu numbers become a plain question for the bot, so prices still come from the catalogue. */
const MENU_PROMPTS: Record<string, string> = {
  "1": "What are your most popular pay-monthly phone deals right now?",
  "2": "What SIM-only deals do you have?",
  "3": "What 5G home broadband plans do you offer?",
};

// ---------- order tracking ----------

const STATUS_COPY: Record<OrderRecord["status"], string> = {
  confirmed: "Confirmed: we're preparing it for dispatch",
  dispatching: "Out for dispatch: it's with the courier",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

function orderSummary(o: OrderRecord): string {
  const items = o.items.map(i => `• ${i.name} (${i.price})`).join("\n");
  const tracking = o.trackingNumber
    ? `\nTracking: *${o.trackingNumber}*${o.trackingNumber.startsWith("DPD") ? " (DPD, you'll get a 1-hour slot by SMS)" : ""}`
    : "\nTracking: you'll get a number by SMS and email once it ships.";
  return `Order *${o.id}*\nStatus: *${STATUS_COPY[o.status]}*\n${items}\nDelivering to ${o.postcode}${tracking}`;
}

function trackOrder(db: DatabaseSchema, phone: string, text: string): string | null {
  const idMatch = text.match(ORDER_ID);
  if (idMatch) {
    const id = `3UK-${idMatch[1].toUpperCase()}`;
    const order = db.orders.find(o => o.id.toUpperCase() === id);
    // Order details only go to the mobile number on the order (UK GDPR: don't disclose to whoever types an ID).
    if (!order || last10(order.phone) !== last10(phone)) {
      return `I can't find order *${id}* for this WhatsApp number. For security I can only share orders placed with this mobile number. Reply *5* and an advisor will check it for you.`;
    }
    return orderSummary(order);
  }
  if (!TRACK_INTENT.test(text) && text.trim() !== "4") return null;

  const mine = db.orders.filter(o => last10(o.phone) === last10(phone));
  if (mine.length === 0) {
    return "I can't see any orders for this WhatsApp number. If you ordered with a different mobile number, send the order number from your confirmation email (it starts with *3UK-*).";
  }
  const latest = mine.slice(0, 3).map(orderSummary).join("\n\n");
  return `${mine.length > 1 ? `I found ${mine.length} orders for this number. ` : ""}Here's the latest:\n\n${latest}`;
}

// ---------- main entry ----------

function addTag(tags: string[] | undefined, tag: string) {
  return tags?.includes(tag) ? tags : [...(tags ?? []), tag];
}

/** Writes tags and the opt-out flag onto the thread after the exchange has been recorded. */
async function patchThread(
  sessionId: string,
  patch: { add?: string[]; remove?: string[]; timeline?: string; email?: string }
) {
  const db = await readDb({ lists: ["conversations"], ids: { conversations: [sessionId] } });
  const conv = db.conversations.find(c => c.id === sessionId);
  if (!conv) return;
  let tags = conv.tags ?? [];
  for (const t of patch.add ?? []) tags = addTag(tags, t);
  tags = tags.filter(t => !(patch.remove ?? []).includes(t));
  conv.tags = tags;
  if (patch.email) conv.email = patch.email;
  if (patch.timeline) {
    conv.timeline = [{ time: new Date().toTimeString().slice(0, 5), who: "Bot", what: patch.timeline }, ...(conv.timeline ?? [])];
  }
  await writeDb(db);
}

function advisorHandoff(db: DatabaseSchema, opening: string): string {
  const h = hoursStatus(db.settings);
  return h.open
    ? `${opening} An advisor will reply right here in a few minutes.`
    : `${opening} Our advisors are offline right now${h.nextOpen ? ` and back ${h.nextOpen}` : ""} (UK time), and someone will reply here then.`;
}

export async function handleWhatsAppInbound(msg: WhatsAppInbound): Promise<WhatsAppResult> {
  const phone = normaliseUkPhone(msg.phone);
  const uk = isUkNumber(phone);
  const kind = msg.kind ?? "text";
  const text = kind === "text" ? msg.text.trim() : msg.text.trim() || MEDIA_LABEL[kind];
  const sessionId = sessionIdFor(phone);
  const name = msg.name && msg.name !== msg.phone ? msg.name : phone;
  const city = uk ? "UK · WhatsApp" : "Outside UK · WhatsApp";

  const db = await readDb({
    lists: ["kbArticles", "conversations", "orders"],
    ids: { conversations: [sessionId] },
  });
  const thread = db.conversations.find(c => c.id === sessionId);
  const baseTags = [
    ...(msg.test ? [TAG_TEST_PHONE] : []),
    ...(uk ? [] : [TAG_NON_UK]),
  ];

  const record = async (
    botText: string,
    label: string,
    action: string,
    extra: { escalated?: boolean; escalationReason?: string; priceCard?: { label: string; price: string; info: string; cta: string } } = {}
  ): Promise<WhatsAppResult> => {
    const conv = await recordChatExchange({
      sessionId,
      channel: "wa",
      userName: name,
      phone,
      city,
      userText: text,
      botText,
      meta: `${label} · ${msg.channelLabel}`,
      ...extra,
    });
    if (baseTags.length) await patchThread(sessionId, { add: baseTags });
    if (extra.escalated) {
      after(() => alertHandoff(db.settings, conv, extra.escalationReason ?? "Escalated", text));
    }
    return { conversationId: conv.id, reply: botText, escalated: !!extra.escalated, action };
  };

  // 1. Opt-out / opt-in are honoured even when a person owns the thread.
  if (OPT_OUT.test(text)) {
    const res = await record(
      "You've been unsubscribed from ProxyTech marketing on WhatsApp. You'll still get replies when you message us and updates about your orders. Reply *START* to opt back in.",
      "OPT-OUT",
      "opt_out"
    );
    await patchThread(sessionId, { add: [TAG_OPTED_OUT], timeline: "Opted out of WhatsApp marketing (STOP)" });
    return res;
  }
  if (OPT_IN.test(text)) {
    const res = await record(
      `You're opted back in to ProxyTech offers on WhatsApp. Reply *STOP* any time to opt out.\n\n${MENU_TEXT}`,
      "OPT-IN",
      "opt_in"
    );
    await patchThread(sessionId, { remove: [TAG_OPTED_OUT], timeline: "Opted back in to WhatsApp marketing (START)" });
    return res;
  }

  // 2. A person has this thread: log the message and let them answer.
  if (thread && (thread.status === "human" || thread.status === "waiting")) {
    const conv = await recordCustomerMessage({ sessionId, channel: "wa", userName: name, phone, city, text });
    return { conversationId: conv.id, reply: null, escalated: false, action: "queued_for_human" };
  }

  // 3. Customer shares an email address: send them the deals from this chat.
  const emailMatch = kind === "text" ? text.match(EMAIL_IN) : null;
  if (emailMatch) {
    const email = emailMatch[0].replace(/[.,!?]+$/, "").toLowerCase();
    const res = await record(
      `Done, I've emailed a summary of this chat${
        thread?.messages?.some(m => m.priceCard) ? " and the deals we talked about" : ""
      } to *${email}*. It should arrive in a minute (check your junk folder just in case). Anything else I can help with?`,
      "EMAIL",
      "chat_followup_email"
    );
    await patchThread(sessionId, { email, add: ["Email shared"], timeline: `Chat summary emailed to ${email}` });
    after(async () => {
      const fresh = await readDb({ lists: ["conversations"], ids: { conversations: [sessionId] } });
      const conv = fresh.conversations.find(c => c.id === sessionId);
      if (conv) await sendChatFollowUp(fresh.settings, conv, email);
    });
    return res;
  }

  // 4. Photos, voice notes, stickers…: the bot only reads text.
  if (kind !== "text") {
    return record(
      `Thanks for the ${MEDIA_LABEL[kind].replace(/[[\]]/g, "").toLowerCase()}. I can only read text messages, so please type your question, or reply *5* and an advisor will take a look.`,
      "MEDIA",
      "media_not_supported"
    );
  }

  // 5. First contact that's just "hi": welcome, privacy notice and menu.
  if (!thread && (GREETING.test(text) || text.length <= 2)) {
    return record(welcomeText(name, uk), "WELCOME", "welcome");
  }
  if (MENU.test(text)) return record(MENU_TEXT, "MENU", "menu");

  // 6. Talk to an advisor.
  if (text === "5") {
    return record(advisorHandoff(db, "No problem, I've passed you to our team."), "ESCALATED · HUMAN", "handoff", {
      escalated: true,
      escalationReason: "Asked for an advisor (menu)",
    });
  }

  // 7. Order tracking (menu 4, "where is my order", or an order number).
  if (text === "4" && !db.orders.some(o => last10(o.phone) === last10(phone))) {
    return record(
      "Please send your order number. It's in your confirmation email and starts with *3UK-* (for example 3UK-712853).",
      "ORDERS",
      "ask_order_number"
    );
  }
  const tracking = trackOrder(db, phone, text);
  if (tracking) return record(tracking, "ORDERS", "order_status");

  // 8. Possible vulnerable customer: a person takes over, with priority.
  if (VULNERABLE.test(text)) {
    const res = await record(
      advisorHandoff(db, "Thank you for telling us, and I'm sorry you're dealing with this. I've asked one of our team to look after you personally."),
      "ESCALATED · HUMAN",
      "vulnerable_handoff",
      { escalated: true, escalationReason: "Possible vulnerable customer" }
    );
    await patchThread(sessionId, { add: [TAG_VULNERABLE] });
    return res;
  }

  // 9. Menu 1 and 3 without Claude: answer from the catalogue rather than guessing.
  if (!process.env.ANTHROPIC_API_KEY?.trim()) {
    if (text === "1") return record(phonesText(), "CATALOGUE", "bot_reply");
    if (text === "3") return record(BROADBAND_TEXT(), "CATALOGUE", "bot_reply");
  }

  // 10. Everything else: the shared bot brain (escalation rules → Claude → catalogue).
  const question = MENU_PROMPTS[text] ?? text;
  const history: ChatTurn[] = (thread?.messages ?? [])
    .slice(-20)
    .map(m => ({ role: m.from === "client" ? "user" : "assistant", content: m.text }));
  const reply = await generateBotReply({
    db,
    turns: [...history, { role: "user", content: question }],
    channel: "whatsapp",
  });
  const offered = thread?.email || thread?.messages?.some(m => m.text.includes(EMAIL_OFFER));
  let body = reply.text;
  // First contact with a real question: thank them for reaching out before the answer.
  if (!thread) {
    const first = name && !name.startsWith("+") ? ` ${name.split(" ")[0]}` : "";
    body = `Hi${first}, thanks for reaching out to *ProxyTech customer support* 👋\n\n${body}`;
  }
  if (reply.priceCard && !reply.escalated && !offered) body += `\n\n${EMAIL_OFFER}`;
  if (!thread) body += "\n\n_Reply *MENU* for options or *STOP* to opt out of marketing._";
  return record(body, reply.label, reply.escalated ? "bot_escalated" : "bot_reply", {
    escalated: reply.escalated,
    escalationReason: reply.escalationReason,
    priceCard: reply.priceCard,
  });
}
