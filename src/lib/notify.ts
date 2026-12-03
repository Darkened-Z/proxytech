import crypto from "crypto";
import { appUrl, isEmailConfigured, isValidEmail, sendBatch } from "./email";
import { renderTransactional } from "./emailTemplate";
import { newId, readDb, writeDb } from "./store";
import type { AppSettings, LeadRecord, OrderRecord, OutboxEmail, OutboxKind } from "./store";
import type { Conversation } from "./mockData";
import { waLink } from "./waLink";

type Content = { html: string; text: string };

/** Keep the outbox from growing forever on the file store. */
const OUTBOX_LIMIT = 300;

/**
 * Sends through Resend when it's connected. Every email is also logged to the outbox so staff can
 * see exactly what each customer received (and, before Resend is set up, what they *would* receive).
 */
async function send(
  meta: { kind: OutboxKind; audience: "customer" | "staff"; ref?: string },
  to: string,
  subject: string,
  content: Content,
  replyTo?: string
) {
  if (!isValidEmail(to)) return;
  let status: OutboxEmail["status"] = "demo";
  let error: string | undefined;
  if (isEmailConfigured()) {
    try {
      await sendBatch([{ to, subject, ...content, replyTo }], `notify-${crypto.randomUUID()}`);
      status = "sent";
    } catch (e) {
      status = "failed";
      error = e instanceof Error ? e.message : String(e);
      console.error("notification email failed", error);
    }
  }
  try {
    const db = await readDb({ lists: ["outbox"], ids: { outbox: [] } });
    db.outbox.unshift({
      id: newId("MAIL"),
      createdAt: new Date().toISOString(),
      to,
      subject,
      ...content,
      ...meta,
      status,
      ...(error ? { error } : {}),
    });
    if (db.outbox.length > OUTBOX_LIMIT) db.outbox.length = OUTBOX_LIMIT;
    await writeDb(db);
  } catch (e) {
    console.error("outbox log failed", e instanceof Error ? e.message : e);
  }
}

/** "Questions? Message us on WhatsApp" line, when a WhatsApp number is set. */
function whatsappNote(settings: AppSettings, text: string): string {
  const link = waLink(settings.whatsapp?.displayNumber, text);
  return link
    ? `Questions? Message us on WhatsApp: ${link}`
    : `Questions? Just reply to this email or chat with us at ${appUrl()}.`;
}

export async function alertNewLead(settings: AppSettings, lead: LeadRecord) {
  await send(
    { kind: "staff_alert", audience: "staff", ref: lead.id },
    settings.general.contactEmail,
    `New lead: ${lead.name} (${lead.status})`,
    renderTransactional(
      settings.general,
      "New callback request",
      [`${lead.name} wants a call about: ${lead.interest}.`],
      [
        ["Phone", lead.phone],
        ["City", lead.city],
        ["Best time", lead.bestTime ?? "any"],
        ["Score", `${lead.score} (${lead.status})`],
        ["Open in admin", `${appUrl()}/admin/leads`],
      ]
    )
  );
}

export async function alertHandoff(
  settings: AppSettings,
  conv: { id: string; name: string; phone: string; channel: string },
  reason: string,
  lastMessage: string
) {
  await send(
    { kind: "staff_alert", audience: "staff", ref: conv.id },
    settings.general.contactEmail,
    `Customer needs a person: ${conv.name}`,
    renderTransactional(
      settings.general,
      "A conversation was handed to your team",
      [`Reason: ${reason}.`, `Last message: “${lastMessage}”`],
      [
        ["Customer", conv.name],
        ["Phone", conv.phone || "—"],
        ["Channel", conv.channel === "wa" ? "WhatsApp" : "Website chat"],
        ["Reply in admin", `${appUrl()}/admin`],
      ]
    )
  );
}

export async function alertNewOrder(settings: AppSettings, order: OrderRecord) {
  await send(
    { kind: "staff_alert", audience: "staff", ref: order.id },
    settings.general.contactEmail,
    `New order ${order.id}: ${order.customerName}`,
    renderTransactional(
      settings.general,
      "New order to dispatch",
      [order.items.map(i => i.name).join(", ")],
      [
        ["Customer", `${order.customerName} · ${order.phone}`],
        ["Deliver to", `${order.address}, ${order.city} ${order.postcode}`],
        ["Monthly", order.monthlyTotal],
        ["Upfront", order.upfrontTotal],
        ["Payment", order.paymentMethod],
        ...(order.pacCode ? ([["PAC code", order.pacCode]] as [string, string][]) : []),
      ]
    )
  );
}

/** Catalogue sync failed or needs a person to review the draft. */
export async function alertCatalogueSync(
  settings: AppSettings,
  subject: string,
  paragraphs: string[],
  rows: [string, string][]
) {
  await send(
    { kind: "staff_alert", audience: "staff", ref: "catalogue-sync" },
    settings.general.contactEmail,
    subject,
    renderTransactional(settings.general, subject, paragraphs, rows, {
      cta: { label: "Open Plans & SIMs", url: `${appUrl()}/admin/plans` },
    })
  );
}

const itemRows = (order: OrderRecord): [string, string][] =>
  order.items.map(i => [i.name, [i.price, i.upfront].filter(Boolean).join(" · ")]);

export async function confirmOrderToCustomer(settings: AppSettings, order: OrderRecord) {
  const first = order.customerName.split(" ")[0];
  await send(
    { kind: "order_confirmation", audience: "customer", ref: order.id },
    order.email,
    `Your order ${order.id} is confirmed`,
    renderTransactional(
      settings.general,
      `Thanks, ${first}, your order is in`,
      [
        "We've received your order and will email your tracking number as soon as it's dispatched. Orders placed before 5pm Mon–Fri usually ship the same day.",
        order.pacCode ? "We'll use your PAC code to move your number across on the day your SIM is activated." : "",
      ].filter(Boolean),
      [
        ["Order number", order.id],
        ...itemRows(order),
        ["Monthly total", order.monthlyTotal],
        ["Paid upfront", order.upfrontTotal],
        ["Payment", order.paymentMethod],
        ["Delivering to", `${order.address}, ${order.city} ${order.postcode}`],
      ],
      {
        cta: { label: "Track your order on WhatsApp", url: waLink(settings.whatsapp?.displayNumber, `Hi, where is my order ${order.id}?`) ?? `${appUrl()}/` },
        note: `You have a 14-day cooling-off period from delivery. ${whatsappNote(settings, `Hi, I have a question about order ${order.id}`)}`,
      }
    ),
    settings.general.contactEmail
  );
}

export async function notifyDispatched(settings: AppSettings, order: OrderRecord) {
  await send(
    { kind: "order_dispatched", audience: "customer", ref: order.id },
    order.email,
    `Your order ${order.id} is on its way`,
    renderTransactional(
      settings.general,
      "Your order has been dispatched",
      [
        "Good news: your order has left us and should arrive on the next working day. The courier will text you a 1-hour delivery slot.",
      ],
      [
        ["Order number", order.id],
        ["Tracking number", order.trackingNumber || "Your courier will text you a delivery slot"],
        ["Courier", order.trackingNumber.startsWith("RM") ? "Royal Mail Tracked 24" : "DPD Next Day"],
        ["Delivering to", `${order.address}, ${order.city} ${order.postcode}`],
      ],
      {
        ...(order.trackingNumber.startsWith("DPD")
          ? { cta: { label: "Track with DPD", url: `https://track.dpd.co.uk/search?reference=${encodeURIComponent(order.trackingNumber)}` } }
          : {}),
        note: whatsappNote(settings, `Hi, where is my order ${order.id}?`),
      }
    ),
    settings.general.contactEmail
  );
}

export async function notifyDelivered(settings: AppSettings, order: OrderRecord) {
  const first = order.customerName.split(" ")[0];
  await send(
    { kind: "order_delivered", audience: "customer", ref: order.id },
    order.email,
    `Your order ${order.id} has been delivered`,
    renderTransactional(
      settings.general,
      `It's arrived, ${first}`,
      [
        "Your order has been delivered. Pop the SIM in and it will activate within a few hours.",
        order.pacCode
          ? "Your number will move across within 1 working day of activation. Keep your old SIM in until it stops working."
          : "Want to keep your old number? Text PAC to 65075 (free) and send us the code.",
      ],
      [
        ["Order number", order.id],
        ...itemRows(order),
      ],
      {
        cta: { label: "Get help setting up", url: waLink(settings.whatsapp?.displayNumber, `Hi, I need help setting up order ${order.id}`) ?? `${appUrl()}/` },
        note: "Changed your mind? You have 14 days from today to return it in like-new condition.",
      }
    ),
    settings.general.contactEmail
  );
}

/** After a chat (WhatsApp or website) where the customer shared their email: the deals they asked about. */
export async function sendChatFollowUp(settings: AppSettings, conv: Conversation, email: string) {
  const first = conv.name && !conv.name.startsWith("+") && !conv.name.startsWith("Web Visitor") ? conv.name.split(" ")[0] : "";
  const cards = new Map<string, string>();
  for (const m of conv.messages ?? []) {
    if (m.priceCard) cards.set(m.priceCard.label, `${m.priceCard.price} · ${m.priceCard.info.replace(/\n/g, " · ")}`);
  }
  const lastAnswers = (conv.messages ?? [])
    .filter(m => m.from !== "client" && !m.priceCard && m.text.length > 40 && !/email/i.test(m.text))
    .slice(-2)
    .map(m => m.text.replace(/\*\*?/g, "").replace(/_/g, ""));

  await send(
    { kind: "chat_followup", audience: "customer", ref: conv.id },
    email,
    cards.size ? "The deals from your chat with ProxyTech" : "Your chat with ProxyTech",
    renderTransactional(
      settings.general,
      `${first ? `Hi ${first}, h` : "H"}ere's what we talked about`,
      [
        `Thanks for chatting with us on ${conv.channel === "wa" ? "WhatsApp" : "our website"}. Here's a copy so you have it to hand.`,
        ...lastAnswers,
      ],
      [...cards.entries()],
      {
        cta: { label: "Order online", url: `${appUrl()}/checkout` },
        note: `Prices are correct today and can rise each April. ${whatsappNote(settings, "Hi, I'd like to carry on with my enquiry")}`,
      }
    ),
    settings.general.contactEmail
  );
}
