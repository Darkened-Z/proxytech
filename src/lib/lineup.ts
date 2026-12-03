import type { DeviceDetail, DeviceAirtimePlan } from "./deviceDetails";
import { PHONE_SIM_PLANS } from "./simPlans";

/**
 * The Apple and Samsung range the shop sells, in one compact table.
 * Each row becomes a full product page (colours, storage, SIM plans, specs) via buildLineup().
 * Colours use the manufacturers' own names; the hex is used to draw the phone in that colour (see PhoneArt).
 */

export type PhoneArtKind =
  | "iphone-dual" // iPhone 16 / 17: two lenses in a pill
  | "iphone-pro" // iPhone 16 Pro: square three-lens bump
  | "iphone-plateau" // iPhone 17 Pro / 18 Pro: full-width camera plateau
  | "iphone-air" // iPhone Air: slim bar with one lens
  | "iphone-fold" // iPhone Fold: book-style foldable
  | "galaxy" // Galaxy S: separate vertical lenses
  | "galaxy-ultra" // Galaxy S Ultra: five lenses, squarer corners
  | "galaxy-fold" // Galaxy Z Fold: opened book
  | "galaxy-flip"; // Galaxy Z Flip: closed clamshell with cover screen

export type Series =
  | "iPhone 18"
  | "iPhone 17"
  | "iPhone 16"
  | "Galaxy S26"
  | "Galaxy S25"
  | "Galaxy S24"
  | "Galaxy Z Fold & Flip";

type Row = {
  slug: string;
  brand: "Apple" | "Samsung";
  model: string;
  series: Series;
  art: PhoneArtKind;
  /** How the AI matches loose wording, when the official name has no number ("iPhone Air" → "17 air"). */
  searchAs?: string;
  badge: string;
  tagline: string;
  colours: [name: string, hex: string][];
  storages: [size: string, monthlyDiff: number, upfrontDiff: number][];
  /** Monthly price on the 50GB SIM plan, 36-month contract, smallest storage. */
  from: number;
  upfront: number;
  screen: string;
  chip: string;
  camera: string;
  battery: string;
  tradeIn: number;
};

const S = (...s: [string, number, number][]) => s;

export const LINEUP: Row[] = [
  // ---------------- iPhone 18 ----------------
  {
    slug: "iphone-18-pro", brand: "Apple", model: "iPhone 18 Pro", series: "iPhone 18", art: "iphone-plateau",
    badge: "FLAGSHIP LAUNCH", tagline: "Pro cameras, Pro performance, in the size you love.",
    colours: [["Silver", "#e3e4e5"], ["Dark Grey", "#4a4b4f"], ["Light Blue", "#a9c4dc"], ["Burgundy", "#6e2a35"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50]),
    from: 42, upfront: 30, screen: "6.3-inch Super Retina XDR with ProMotion", chip: "Apple A20 Pro",
    camera: "Triple 48MP Pro camera system", battery: "All-day battery", tradeIn: 550,
  },
  {
    slug: "iphone-18-pro-max", brand: "Apple", model: "iPhone 18 Pro Max", series: "iPhone 18", art: "iphone-plateau",
    badge: "NEW · PRO MAX", tagline: "The biggest Pro display and the longest battery life on an iPhone.",
    colours: [["Silver", "#e3e4e5"], ["Dark Grey", "#4a4b4f"], ["Light Blue", "#a9c4dc"], ["Burgundy", "#6e2a35"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50], ["2TB", 20, 90]),
    from: 48, upfront: 30, screen: "6.9-inch Super Retina XDR with ProMotion", chip: "Apple A20 Pro",
    camera: "Triple 48MP Pro camera system", battery: "Biggest battery on any iPhone", tradeIn: 600,
  },
  {
    slug: "iphone-fold", brand: "Apple", model: "iPhone Fold", series: "iPhone 18", art: "iphone-fold", searchAs: "iPhone 18 Fold",
    badge: "NEW · FOLDABLE", tagline: "The first iPhone that opens into a tablet.",
    colours: [["Space Black", "#2b2b2d"], ["Cloud White", "#ecebe6"]],
    storages: S(["256GB", 0, 0], ["512GB", 8, 30], ["1TB", 16, 60]),
    from: 85, upfront: 99, screen: "7.8-inch inner display, 5.5-inch cover display", chip: "Apple A20 Pro",
    camera: "Dual 48MP Fusion cameras", battery: "All-day battery", tradeIn: 700,
  },
  // ---------------- iPhone 17 ----------------
  {
    slug: "iphone-17-pro-max", brand: "Apple", model: "iPhone 17 Pro Max", series: "iPhone 17", art: "iphone-plateau",
    badge: "PRO MAX", tagline: "The most powerful iPhone yet, with the longest battery life.",
    colours: [["Silver", "#e3e4e5"], ["Cosmic Orange", "#e5793e"], ["Deep Blue", "#2d3a55"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50], ["2TB", 20, 90]),
    from: 44, upfront: 30, screen: "6.9-inch Super Retina XDR with ProMotion", chip: "Apple A19 Pro",
    camera: "Three 48MP Fusion cameras, 8x optical-quality zoom", battery: "Up to 37 hours video playback", tradeIn: 500,
  },
  {
    slug: "iphone-17-pro", brand: "Apple", model: "iPhone 17 Pro", series: "iPhone 17", art: "iphone-plateau",
    badge: "PRO", tagline: "Pro performance in an aluminium unibody.",
    colours: [["Silver", "#e3e4e5"], ["Cosmic Orange", "#e5793e"], ["Deep Blue", "#2d3a55"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50]),
    from: 39, upfront: 30, screen: "6.3-inch Super Retina XDR with ProMotion", chip: "Apple A19 Pro",
    camera: "Three 48MP Fusion cameras, 8x optical-quality zoom", battery: "Up to 31 hours video playback", tradeIn: 450,
  },
  {
    slug: "iphone-air", brand: "Apple", model: "iPhone Air", series: "iPhone 17", art: "iphone-air", searchAs: "iPhone 17 Air",
    badge: "THINNEST IPHONE", tagline: "The thinnest iPhone ever, at just 5.6mm.",
    colours: [["Space Black", "#232325"], ["Cloud White", "#f2f1ec"], ["Light Gold", "#e8d9b9"], ["Sky Blue", "#bcd3e6"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50]),
    from: 33, upfront: 19, screen: "6.5-inch Super Retina XDR with ProMotion", chip: "Apple A19 Pro",
    camera: "48MP Fusion camera", battery: "Up to 27 hours video playback", tradeIn: 400,
  },
  {
    slug: "iphone-17", brand: "Apple", model: "iPhone 17", series: "iPhone 17", art: "iphone-dual",
    badge: "BEST SELLER", tagline: "Now with ProMotion and a bigger 6.3-inch display.",
    colours: [["Black", "#2a2a2c"], ["White", "#f1f1ef"], ["Mist Blue", "#a7bfd6"], ["Sage", "#a9b59b"], ["Lavender", "#cfc2e3"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20]),
    from: 28, upfront: 19, screen: "6.3-inch Super Retina XDR with ProMotion", chip: "Apple A19",
    camera: "48MP Dual Fusion cameras", battery: "Up to 30 hours video playback", tradeIn: 350,
  },
  // ---------------- iPhone 16 ----------------
  {
    slug: "iphone-16-pro-max", brand: "Apple", model: "iPhone 16 Pro Max", series: "iPhone 16", art: "iphone-pro",
    badge: "GREAT VALUE PRO", tagline: "Titanium design with the biggest iPhone 16 display.",
    colours: [["Black Titanium", "#3a3a3c"], ["White Titanium", "#e9e7e2"], ["Natural Titanium", "#b9b2a6"], ["Desert Titanium", "#c9b49b"]],
    storages: S(["256GB", 0, 0], ["512GB", 5, 20], ["1TB", 11, 50]),
    from: 38, upfront: 19, screen: "6.9-inch Super Retina XDR with ProMotion", chip: "Apple A18 Pro",
    camera: "48MP Fusion, 48MP Ultra Wide, 12MP 5x telephoto", battery: "Up to 33 hours video playback", tradeIn: 400,
  },
  {
    slug: "iphone-16-pro", brand: "Apple", model: "iPhone 16 Pro", series: "iPhone 16", art: "iphone-pro",
    badge: "PRO", tagline: "Titanium Pro iPhone with a 5x telephoto.",
    colours: [["Black Titanium", "#3a3a3c"], ["White Titanium", "#e9e7e2"], ["Natural Titanium", "#b9b2a6"], ["Desert Titanium", "#c9b49b"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20], ["1TB", 15, 50]),
    from: 33, upfront: 19, screen: "6.3-inch Super Retina XDR with ProMotion", chip: "Apple A18 Pro",
    camera: "48MP Fusion, 48MP Ultra Wide, 12MP 5x telephoto", battery: "Up to 27 hours video playback", tradeIn: 350,
  },
  {
    slug: "iphone-16-plus", brand: "Apple", model: "iPhone 16 Plus", series: "iPhone 16", art: "iphone-dual",
    badge: "BIG SCREEN", tagline: "A big 6.7-inch screen and a big battery.",
    colours: [["Black", "#2b2b2d"], ["White", "#f1f1ef"], ["Pink", "#f2c6d4"], ["Teal", "#8ec3c0"], ["Ultramarine", "#6e7fe0"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 27, upfront: 0, screen: "6.7-inch Super Retina XDR", chip: "Apple A18",
    camera: "48MP Fusion and 12MP Ultra Wide", battery: "Up to 27 hours video playback", tradeIn: 300,
  },
  {
    slug: "iphone-16", brand: "Apple", model: "iPhone 16", series: "iPhone 16", art: "iphone-dual",
    badge: "LOW PRICE", tagline: "Apple Intelligence and Camera Control at a lower price.",
    colours: [["Black", "#2b2b2d"], ["White", "#f1f1ef"], ["Pink", "#f2c6d4"], ["Teal", "#8ec3c0"], ["Ultramarine", "#6e7fe0"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 24, upfront: 0, screen: "6.1-inch Super Retina XDR", chip: "Apple A18",
    camera: "48MP Fusion and 12MP Ultra Wide", battery: "Up to 22 hours video playback", tradeIn: 250,
  },
  // ---------------- Galaxy S26 ----------------
  {
    slug: "samsung-galaxy-s26-ultra", brand: "Samsung", model: "Galaxy S26 Ultra", series: "Galaxy S26", art: "galaxy-ultra",
    badge: "NEW · ULTRA", tagline: "Galaxy AI, a 200MP camera and the built-in S Pen.",
    colours: [["Black", "#25262a"], ["White", "#ecedef"], ["Cobalt Violet", "#5b4f8f"], ["Sky Blue", "#a9c8e4"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20], ["1TB", 14, 50]),
    from: 45, upfront: 30, screen: "6.9-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Elite Gen 5 for Galaxy",
    camera: "200MP wide, 50MP ultra-wide, 50MP 5x and 10MP 3x telephoto", battery: "5,000mAh, 60W fast charging", tradeIn: 550,
  },
  {
    slug: "samsung-galaxy-s26-plus", brand: "Samsung", model: "Galaxy S26+", series: "Galaxy S26", art: "galaxy",
    badge: "NEW", tagline: "Bigger screen and battery, with Galaxy AI.",
    colours: [["Black", "#25262a"], ["White", "#ecedef"], ["Cobalt Violet", "#5b4f8f"], ["Sky Blue", "#a9c8e4"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 36, upfront: 19, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2600",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,900mAh, 45W fast charging", tradeIn: 400,
  },
  {
    slug: "samsung-galaxy-s26", brand: "Samsung", model: "Galaxy S26", series: "Galaxy S26", art: "galaxy",
    badge: "NEW", tagline: "A compact flagship with Galaxy AI built in.",
    colours: [["Black", "#25262a"], ["White", "#ecedef"], ["Cobalt Violet", "#5b4f8f"], ["Sky Blue", "#a9c8e4"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 30, upfront: 19, screen: "6.3-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2600",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,300mAh", tradeIn: 350,
  },
  // ---------------- Galaxy S25 ----------------
  {
    slug: "samsung-galaxy-s25-ultra", brand: "Samsung", model: "Galaxy S25 Ultra", series: "Galaxy S25", art: "galaxy-ultra",
    badge: "ULTRA", tagline: "Titanium Ultra with S Pen and a 200MP camera.",
    colours: [["Titanium Silverblue", "#9aa7b8"], ["Titanium Black", "#3a3b3d"], ["Titanium Whitesilver", "#e4e4e2"], ["Titanium Gray", "#8d8a86"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20], ["1TB", 14, 50]),
    from: 36, upfront: 19, screen: "6.9-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Elite for Galaxy",
    camera: "200MP wide, 50MP ultra-wide, 50MP 5x and 10MP 3x telephoto", battery: "5,000mAh, 45W fast charging", tradeIn: 450,
  },
  {
    slug: "samsung-galaxy-s25-edge", brand: "Samsung", model: "Galaxy S25 Edge", series: "Galaxy S25", art: "galaxy",
    badge: "ULTRA THIN", tagline: "Just 5.8mm thin, with a 200MP camera.",
    colours: [["Titanium Silver", "#c9cbcd"], ["Titanium Jetblack", "#202124"], ["Titanium Icyblue", "#bcd0e0"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 30, upfront: 19, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Elite for Galaxy",
    camera: "200MP wide, 12MP ultra-wide", battery: "3,900mAh", tradeIn: 350,
  },
  {
    slug: "samsung-galaxy-s25-plus", brand: "Samsung", model: "Galaxy S25+", series: "Galaxy S25", art: "galaxy",
    badge: "GREAT VALUE", tagline: "Big screen Galaxy AI phone.",
    colours: [["Navy", "#2c3550"], ["Icyblue", "#bcd0e0"], ["Mint", "#bfe0d0"], ["Silver Shadow", "#c4c5c7"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 29, upfront: 0, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Elite for Galaxy",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,900mAh, 45W fast charging", tradeIn: 300,
  },
  {
    slug: "samsung-galaxy-s25", brand: "Samsung", model: "Galaxy S25", series: "Galaxy S25", art: "galaxy",
    badge: "GREAT VALUE", tagline: "Compact Galaxy AI flagship.",
    colours: [["Navy", "#2c3550"], ["Icyblue", "#bcd0e0"], ["Mint", "#bfe0d0"], ["Silver Shadow", "#c4c5c7"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 25, upfront: 0, screen: "6.2-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Elite for Galaxy",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,000mAh", tradeIn: 250,
  },
  {
    slug: "samsung-galaxy-s25-fe", brand: "Samsung", model: "Galaxy S25 FE", series: "Galaxy S25", art: "galaxy",
    badge: "LOW PRICE", tagline: "Flagship features at a friendly price.",
    colours: [["Navy", "#2c3550"], ["Jetblack", "#202124"], ["Icyblue", "#bcd0e0"], ["White", "#eeeeec"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 19, upfront: 0, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2400",
    camera: "50MP wide, 12MP ultra-wide, 8MP 3x telephoto", battery: "4,900mAh, 45W fast charging", tradeIn: 200,
  },
  // ---------------- Galaxy S24 ----------------
  {
    slug: "samsung-galaxy-s24-ultra", brand: "Samsung", model: "Galaxy S24 Ultra", series: "Galaxy S24", art: "galaxy-ultra",
    badge: "BIG SAVING", tagline: "Titanium Ultra with S Pen, now at a lower price.",
    colours: [["Titanium Black", "#3a3b3d"], ["Titanium Gray", "#8d8a86"], ["Titanium Violet", "#6d6478"], ["Titanium Yellow", "#e6d9a8"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20], ["1TB", 14, 50]),
    from: 30, upfront: 0, screen: "6.8-inch Dynamic AMOLED 2X, 120Hz", chip: "Snapdragon 8 Gen 3 for Galaxy",
    camera: "200MP wide, 12MP ultra-wide, 50MP 5x and 10MP 3x telephoto", battery: "5,000mAh, 45W fast charging", tradeIn: 350,
  },
  {
    slug: "samsung-galaxy-s24-plus", brand: "Samsung", model: "Galaxy S24+", series: "Galaxy S24", art: "galaxy",
    badge: "BIG SAVING", tagline: "Big screen Galaxy AI at a lower price.",
    colours: [["Onyx Black", "#232427"], ["Marble Grey", "#c9c9c7"], ["Cobalt Violet", "#5e5a8a"], ["Amber Yellow", "#ecd88e"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 24, upfront: 0, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2400",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,900mAh, 45W fast charging", tradeIn: 250,
  },
  {
    slug: "samsung-galaxy-s24", brand: "Samsung", model: "Galaxy S24", series: "Galaxy S24", art: "galaxy",
    badge: "BIG SAVING", tagline: "Compact Galaxy AI phone at a lower price.",
    colours: [["Onyx Black", "#232427"], ["Marble Grey", "#c9c9c7"], ["Cobalt Violet", "#5e5a8a"], ["Amber Yellow", "#ecd88e"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 21, upfront: 0, screen: "6.2-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2400",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,000mAh", tradeIn: 200,
  },
  {
    slug: "samsung-galaxy-s24-fe", brand: "Samsung", model: "Galaxy S24 FE", series: "Galaxy S24", art: "galaxy",
    badge: "LOWEST PRICE", tagline: "The lowest-priced Galaxy S phone.",
    colours: [["Blue", "#6f8fc2"], ["Graphite", "#3b3c3f"], ["Gray", "#b7b8ba"], ["Mint", "#bfe0cf"], ["Yellow", "#efdf8d"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0], ["512GB", 9, 20]),
    from: 16, upfront: 0, screen: "6.7-inch Dynamic AMOLED 2X, 120Hz", chip: "Exynos 2400e",
    camera: "50MP wide, 12MP ultra-wide, 8MP 3x telephoto", battery: "4,700mAh", tradeIn: 150,
  },
  // ---------------- Galaxy Z Fold & Flip ----------------
  {
    slug: "samsung-galaxy-z-fold8", brand: "Samsung", model: "Galaxy Z Fold8", series: "Galaxy Z Fold & Flip", art: "galaxy-fold",
    badge: "NEW · FOLD", tagline: "Samsung's newest phone that opens into a tablet.",
    colours: [["Blue Shadow", "#3d4a63"], ["Silver Shadow", "#c4c5c7"], ["Jetblack", "#202124"]],
    storages: S(["256GB", 0, 0], ["512GB", 8, 30], ["1TB", 16, 60]),
    from: 72, upfront: 49, screen: "8-inch main screen, 6.5-inch cover screen", chip: "Latest Snapdragon for Galaxy",
    camera: "200MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "All-day battery, 25W fast charging", tradeIn: 650,
  },
  {
    slug: "samsung-galaxy-z-flip8", brand: "Samsung", model: "Galaxy Z Flip8", series: "Galaxy Z Fold & Flip", art: "galaxy-flip",
    badge: "NEW · FLIP", tagline: "Samsung's newest pocket-size flip phone.",
    colours: [["Blue Shadow", "#3d4a63"], ["Jetblack", "#202124"], ["Coralred", "#e0705f"], ["Mint", "#bfe0cf"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 42, upfront: 30, screen: "6.9-inch main screen, 4.1-inch FlexWindow", chip: "Latest Exynos",
    camera: "50MP wide, 12MP ultra-wide", battery: "All-day battery", tradeIn: 400,
  },
  {
    slug: "samsung-galaxy-z-fold7", brand: "Samsung", model: "Galaxy Z Fold7", series: "Galaxy Z Fold & Flip", art: "galaxy-fold",
    badge: "FOLD", tagline: "Thin, light, and opens into an 8-inch screen.",
    colours: [["Blue Shadow", "#3d4a63"], ["Silver Shadow", "#c4c5c7"], ["Jetblack", "#202124"]],
    storages: S(["256GB", 0, 0], ["512GB", 8, 30], ["1TB", 16, 60]),
    from: 62, upfront: 49, screen: "8-inch main screen, 6.5-inch cover screen", chip: "Snapdragon 8 Elite for Galaxy",
    camera: "200MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,400mAh, 25W fast charging", tradeIn: 550,
  },
  {
    slug: "samsung-galaxy-z-flip7", brand: "Samsung", model: "Galaxy Z Flip7", series: "Galaxy Z Fold & Flip", art: "galaxy-flip",
    badge: "FLIP", tagline: "A full-size FlexWindow cover screen that fits in your pocket.",
    colours: [["Blue Shadow", "#3d4a63"], ["Jetblack", "#202124"], ["Coralred", "#e0705f"], ["Mint", "#bfe0cf"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 36, upfront: 19, screen: "6.9-inch main screen, 4.1-inch FlexWindow", chip: "Exynos 2500",
    camera: "50MP wide, 12MP ultra-wide", battery: "4,300mAh, 25W fast charging", tradeIn: 350,
  },
  {
    slug: "samsung-galaxy-z-flip7-fe", brand: "Samsung", model: "Galaxy Z Flip7 FE", series: "Galaxy Z Fold & Flip", art: "galaxy-flip",
    badge: "LOW PRICE FLIP", tagline: "The lowest-priced Galaxy flip phone.",
    colours: [["Black", "#232427"], ["White", "#eeeeec"]],
    storages: S(["128GB", 0, 0], ["256GB", 4, 0]),
    from: 27, upfront: 0, screen: "6.7-inch main screen, 3.4-inch FlexWindow", chip: "Exynos 2400",
    camera: "50MP wide, 12MP ultra-wide", battery: "4,000mAh, 25W fast charging", tradeIn: 250,
  },
  {
    slug: "samsung-galaxy-z-fold6", brand: "Samsung", model: "Galaxy Z Fold6", series: "Galaxy Z Fold & Flip", art: "galaxy-fold",
    badge: "BIG SAVING", tagline: "A Galaxy Fold at a much lower price.",
    colours: [["Silver Shadow", "#c4c5c7"], ["Pink", "#e9c4c9"], ["Navy", "#2c3550"]],
    storages: S(["256GB", 0, 0], ["512GB", 8, 30]),
    from: 50, upfront: 30, screen: "7.6-inch main screen, 6.3-inch cover screen", chip: "Snapdragon 8 Gen 3 for Galaxy",
    camera: "50MP wide, 12MP ultra-wide, 10MP 3x telephoto", battery: "4,400mAh, 25W fast charging", tradeIn: 450,
  },
  {
    slug: "samsung-galaxy-z-flip6", brand: "Samsung", model: "Galaxy Z Flip6", series: "Galaxy Z Fold & Flip", art: "galaxy-flip",
    badge: "BIG SAVING", tagline: "A Galaxy Flip at a lower price.",
    colours: [["Blue", "#a9c3e2"], ["Yellow", "#f1e3a0"], ["Mint", "#bfe0cf"], ["Silver Shadow", "#c4c5c7"]],
    storages: S(["256GB", 0, 0], ["512GB", 6, 20]),
    from: 29, upfront: 0, screen: "6.7-inch main screen, 3.4-inch FlexWindow", chip: "Snapdragon 8 Gen 3 for Galaxy",
    camera: "50MP wide, 12MP ultra-wide", battery: "4,000mAh, 25W fast charging", tradeIn: 250,
  },
];

export const SERIES_ORDER: Series[] = ["iPhone 18", "iPhone 17", "iPhone 16", "Galaxy S26", "Galaxy S25", "Galaxy S24", "Galaxy Z Fold & Flip"];

function plansFor(r: Row): DeviceAirtimePlan[] {
  return PHONE_SIM_PLANS.map(p => ({
    id: p.id,
    name: p.name,
    data: p.data,
    monthly: r.from + p.addOn,
    upfront: r.upfront,
    popular: p.popular,
    features: p.features,
  }));
}

export function buildLineup(): Record<string, DeviceDetail> {
  const out: Record<string, DeviceDetail> = {};
  for (const r of LINEUP) {
    const plans = plansFor(r);
    out[r.slug] = {
      slug: r.slug,
      brand: r.brand,
      model: r.model,
      tagline: r.tagline,
      badge: r.badge,
      rating: 4.8,
      reviewsCount: 200 + ((r.from * 37) % 900),
      colors: r.colours.map(([name, hex]) => ({ name, hex, image: "" })),
      storages: r.storages.map(([size, monthlyDiff, upfrontDiff], i) => ({ size, monthlyDiff, upfrontDiff, ...(i === 0 ? { popular: true } : {}) })),
      defaultMonthly: plans[0].monthly,
      defaultUpfront: r.upfront,
      contractOptions: [36, 24],
      airtimePlans: plans,
      highlights: [
        { icon: "chip", title: r.chip, desc: "Fast, efficient and ready for the latest AI features." },
        { icon: "camera", title: "Camera", desc: r.camera + "." },
        { icon: "shield", title: "Display", desc: r.screen + "." },
        { icon: "battery", title: "Battery", desc: r.battery + "." },
      ],
      whatsInTheBox: [
        { name: `${r.brand} ${r.model}`, icon: "device" },
        { name: "USB-C charging cable", icon: "cable" },
        { name: "Quick start guide & SIM tool", icon: "guide" },
        { name: "SIM card (or instant eSIM)", icon: "box" },
      ],
      specs: [
        { category: "Display", items: [{ label: "Screen", value: r.screen }] },
        { category: "Camera", items: [{ label: "Cameras", value: r.camera }] },
        {
          category: "Performance & Battery",
          items: [
            { label: "Chip", value: r.chip },
            { label: "Battery", value: r.battery },
          ],
        },
        {
          category: "Connectivity",
          items: [
            { label: "5G", value: "5G Standalone & Non-Standalone (all UK bands)" },
            { label: "SIM", value: "Nano-SIM and eSIM" },
          ],
        },
      ],
      tradeInBonus: r.tradeIn,
      art: r.art,
      series: r.series,
      ...(r.searchAs ? { searchAs: r.searchAs } : {}),
    };
  }
  return out;
}
