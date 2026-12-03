/**
 * The shop's SIM plans, used everywhere: the SIM Only page, the "choose your SIM plan" step when
 * buying a phone, the AI chat and the WhatsApp agent. Change a price here and every place follows.
 */

export type SimOnlyOffer = {
  id: string;
  data: string; // headline, e.g. "50GB 5G Data"
  dataGb: number | "unlimited";
  monthly: number;
  termMonths: number;
  badge?: string;
  popular?: boolean;
  savings?: string;
  features: string[];
  priceNote: string;
};

export const SIM_ONLY_OFFERS: SimOnlyOffer[] = [
  {
    id: "sim-50gb",
    data: "50GB 5G Data",
    dataGb: 50,
    monthly: 10,
    termMonths: 24,
    badge: "BEST PRICE",
    features: [
      "50GB 5G data every month",
      "Unlimited UK calls & texts",
      "Free SIM delivery or instant eSIM",
      "Keep your number: we move it for you",
    ],
    priceNote: "£10 a month for 24 months, £0 upfront.",
  },
  {
    id: "sim-100gb",
    data: "100GB 5G Data",
    dataGb: 100,
    monthly: 15,
    termMonths: 24,
    badge: "MOST POPULAR",
    popular: true,
    features: [
      "100GB 5G data every month",
      "Unlimited UK calls & texts",
      "Personal hotspot included",
      "Free SIM delivery or instant eSIM",
    ],
    priceNote: "£15 a month for 24 months, £0 upfront.",
  },
  {
    id: "sim-unlimited",
    data: "Unlimited 5G Data",
    dataGb: "unlimited",
    monthly: 23,
    termMonths: 24,
    badge: "UNLIMITED",
    features: [
      "Truly unlimited 5G data, no speed caps",
      "Unlimited UK calls & texts",
      "12GB roaming in 49 European destinations",
      "Unlimited hotspot and tethering",
    ],
    priceNote: "£23 a month for 24 months, £0 upfront.",
  },
];

/** SIM plans offered with a phone. addOn = extra per month on top of the phone's 50GB price. */
export type PhoneSimPlan = {
  id: string;
  name: string;
  data: string;
  addOn: number;
  popular?: boolean;
  features: string[];
};

export const PHONE_SIM_PLANS: PhoneSimPlan[] = [
  {
    id: "phone-50gb",
    name: "50GB SIM plan",
    data: "50GB 5G Data",
    addOn: 0,
    features: ["50GB 5G data", "Unlimited UK calls & texts", "Free SIM or eSIM in the box"],
  },
  {
    id: "phone-100gb",
    name: "100GB SIM plan",
    data: "100GB 5G Data",
    addOn: 5,
    popular: true,
    features: ["100GB 5G data", "Unlimited UK calls & texts", "Personal hotspot included"],
  },
  {
    id: "phone-unlimited",
    name: "Unlimited SIM plan",
    data: "Unlimited 5G Data",
    addOn: 13,
    features: ["Truly unlimited 5G data", "Unlimited UK calls & texts", "12GB roaming in 49 European destinations"],
  },
];

const money = (n: number) => `£${n % 1 ? n.toFixed(2) : n}`;

/** One-line summary of the SIM only plans for the AI chat and WhatsApp. */
export function simOnlySummary(bold: "**" | "*" = "**"): string {
  return SIM_ONLY_OFFERS.map(
    p => `• ${bold}${money(p.monthly)}/month${bold}: ${p.data}, unlimited UK calls & texts (${p.termMonths} months, £0 upfront)`,
  ).join("\n");
}
