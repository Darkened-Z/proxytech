/** wa.me click-to-chat link for the business's WhatsApp number. Safe to use on client and server. */
export function waLink(number: string | undefined | null, text?: string): string | null {
  const digits = (number ?? "").replace(/[^0-9]/g, "").replace(/^0(?=7)/, "44");
  if (digits.length < 10) return null;
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}
