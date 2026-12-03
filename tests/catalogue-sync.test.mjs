// Parser + auto-publish rule tests. Run with `npm test` (Node 24 strips the TypeScript types).
// The HTML below is a hand-written stand-in that mirrors the structure of a Fonehouse model page:
// a schema.org Product block, network tab panes, and one .deal-box per pane.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseModelPage, parseBrandPage, parseDealText, dealId, htmlText } from "../src/lib/fonehouse.ts";
import { autoPublishBlockers } from "../src/lib/syncPolicy.ts";

const box = ({ upfront, monthly, data = "100GB", term = 24, rise, total, pound = "£" }) => `
  <div class="deal-box" style="padding:20px;">
    <div class="upfront"><span>${pound}${upfront} Upfront cost</span></div>
    <div class="cost"> ${pound}${monthly} <span class="length">p/m</span></div>
    <ul><li>${data} Data (5G)*</li><li>Unlimited Minutes</li><li>Unlimited Texts</li><li>${term} Month Contract</li></ul>
    ${rise ? `<p>Monthly price will increase to ${pound}${rise[0]} 1st Apr-27 &amp; ${pound}${rise[1]} 1st Apr-28.</p>` : ""}
    ${total ? `<p>Total cost is ${pound}${total} over ${term} months.</p>` : ""}
  </div>`;

const page = ({ name = "Galaxy S26 256GB Cobalt Violet", brand = "Samsung", colourSlugs = ["cobalt-violet", "black"], panes, simFree = "879.00" }) => `
<html><head><script type="application/ld+json">
{ "@context": "http://schema.org", "@type": "Product", "name": "${name}",
  "brand": { "@type": "Brand", "name": "${brand}" }, "sku": "1" }
</script></head><body>
${colourSlugs.map(c => `<a href="/mobile-phone-deals/samsung-galaxy-s26?product-variant=samsung-galaxy-s26-256gb-${c}">x</a>`).join("")}
<a href="/mobile-phone-deals/samsung-galaxy-s26?product-variant=samsung-galaxy-s26-512gb-black">x</a>
<div class="tab-content">
${panes.map(([id, deal]) => `<div class="tab-pane fade" id="${id}" role="tabpanel">${box(deal)}</div>`).join("\n")}
</div>
<div>SIM Free £${simFree} inc VAT &amp; Delivery</div>
</body></html>`;

const PATH = "/mobile-phone-deals/samsung-galaxy-s26";

test("reads one deal per network tab with prices, rises and totals", () => {
  const html = page({
    panes: [
      ["three", { upfront: "29.00", monthly: "36.00", rise: ["38.30", "40.60"], total: "893.40" }],
      ["vodafone", { upfront: "0.00", monthly: "41.00", data: "Unlimited" }],
      ["talkmobile", { upfront: "149.00", monthly: "21.95", data: "30GB", term: 36 }],
    ],
  });
  const r = parseModelPage(html, PATH);
  assert.ok(r?.model);
  assert.equal(r.model.model, "Galaxy S26");
  assert.equal(r.model.brand, "Samsung");
  assert.equal(r.model.simFreeFrom, 879);
  assert.equal(r.model.fromMonthly, 21.95);
  assert.deepEqual(r.model.storages, [256, 512]);
  assert.deepEqual(r.model.colours.sort(), ["Black", "Cobalt Violet"]);
  assert.deepEqual(r.warnings, []);

  const [three, voda, tm] = r.deals;
  assert.deepEqual(
    { network: three.network, monthly: three.monthly, upfront: three.upfront, months: three.contractMonths, data: three.dataGb, total: three.totalCost },
    { network: "Three", monthly: 36, upfront: 29, months: 24, data: 100, total: 893.4 }
  );
  assert.deepEqual(three.priceRises, [
    { from: "2027-04-01", monthly: 38.3 },
    { from: "2028-04-01", monthly: 40.6 },
  ]);
  assert.equal(voda.dataGb, "unlimited");
  assert.equal(voda.priceRises, undefined);
  assert.equal(tm.contractMonths, 36);
  assert.equal(tm.id, "fh-samsung-galaxy-s26-256gb-talkmobile-36m-30gb");
  assert.equal(three.colour, "Cobalt Violet");
  assert.equal(three.url, PATH);
});

test("handles the mis-encoded pound sign Fonehouse sometimes serves", () => {
  const html = page({ panes: [["three", { upfront: "1,049.00", monthly: "12.00", pound: "�" }]] });
  const [deal] = parseModelPage(html, PATH).deals;
  assert.equal(deal.upfront, 1049);
  assert.equal(deal.monthly, 12);
});

test("deal ids ignore the featured colour, so a colour rotation isn't a remove + add", () => {
  const a = parseModelPage(page({ panes: [["three", { upfront: "29.00", monthly: "36.00" }]] }), PATH).deals[0];
  const b = parseModelPage(page({ name: "Galaxy S26 256GB Black", panes: [["three", { upfront: "29.00", monthly: "36.00" }]] }), PATH).deals[0];
  assert.equal(a.id, b.id);
  assert.equal(dealId("x", 1024, "iD Mobile", 24, "unlimited"), "fh-x-1024gb-id-mobile-24m-unl");
});

test("TB storage and unknown tabs", () => {
  const html = page({ name: "Galaxy S26 1TB Black", panes: [["mystery", { upfront: "0.00", monthly: "50.00" }]] });
  const r = parseModelPage(html, PATH);
  assert.equal(r.deals[0].storageGb, 1024);
  assert.equal(r.deals[0].network, "Unknown");
  assert.match(r.warnings.join(), /unknown network tab "mystery"/);
});

test("pages without a product or deals don't produce a model", () => {
  assert.equal(parseModelPage("<html>404</html>", PATH), null);
  const r = parseModelPage(page({ panes: [] }), PATH);
  assert.equal(r.model, null);
  assert.equal(r.deals.length, 0);
});

test("a deal box missing its price is skipped, not guessed", () => {
  assert.equal(parseDealText(htmlText("<div>Coming soon · 24 Month Contract</div>"), "Three"), null);
});

test("brand page links", () => {
  const html = `<a href="/mobile-phone-deals/iphone-17">a</a><a href="https://www.fonehouse.co.uk/mobile-phone-deals/iphone-18-pro">b</a>
    <a href="/mobile-phone-deals/iphone-17">dup</a><a href="/sim-only-deals">no</a>`;
  assert.deepEqual(parseBrandPage(html).sort(), ["/mobile-phone-deals/iphone-17", "/mobile-phone-deals/iphone-18-pro"]);
});

// ---------- auto-publish rules ----------

const deal = (id, monthly, upfront = 0) => ({ id, monthly, upfront });
const emptyList = { added: [], removed: [], changed: [] };
const diffOf = (phoneDeals) => ({
  phoneDeals: { ...emptyList, ...phoneDeals },
  phoneModels: emptyList,
  simOnlyPlans: emptyList,
  simFreePhones: emptyList,
  refurbPhones: emptyList,
  totals: {},
});
const liveDeals = Array.from({ length: 40 }, (_, i) => deal(`d${i}`, 30));
const live = (source = "fonehouse") => ({ source, data: { phoneDeals: liveDeals } });
const noFailures = { failed: [] };

test("small changes auto-publish", () => {
  const draft = { phoneDeals: liveDeals.map(d => (d.id === "d1" ? { ...d, monthly: 32 } : d)) };
  const diff = diffOf({ changed: [{ key: "d1", label: "d1", fields: [] }], added: [{ key: "n1" }] });
  assert.deepEqual(autoPublishBlockers(live(), diff, draft, noFailures), []);
});

test("first sync over the built-in snapshot needs review", () => {
  assert.match(autoPublishBlockers(live("seed"), diffOf({}), { phoneDeals: liveDeals }, noFailures)[0], /First Fonehouse sync/);
});

test("too many removals, failed pages or a big price jump need review", () => {
  const removed = Array.from({ length: 5 }, (_, i) => ({ key: `d${i}` }));
  assert.match(autoPublishBlockers(live(), diffOf({ removed }), { phoneDeals: liveDeals }, noFailures).join(), /5 deals removed/);

  assert.match(autoPublishBlockers(live(), diffOf({}), { phoneDeals: liveDeals }, { failed: [{ path: "/x", error: "HTTP 500" }] }).join(), /couldn't be read/);

  const draft = { phoneDeals: liveDeals.map(d => (d.id === "d2" ? { ...d, monthly: 45 } : d)) };
  const diff = diffOf({ changed: [{ key: "d2", label: "Pixel 10 · Three", fields: [] }] });
  assert.match(autoPublishBlockers(live(), diff, draft, noFailures).join(), /Pixel 10 · Three: monthly £30 → £45/);
});

test("small upfront changes don't block, large ones do", () => {
  const live2 = { source: "fonehouse", data: { phoneDeals: [deal("a", 30, 0), deal("b", 30, 100), ...liveDeals.slice(2)] } };
  const draft = { phoneDeals: [deal("a", 30, 9), deal("b", 30, 200), ...liveDeals.slice(2)] };
  const diff = diffOf({ changed: [{ key: "a", label: "A" }, { key: "b", label: "B" }] });
  const reasons = autoPublishBlockers(live2, diff, draft, noFailures).join();
  assert.doesNotMatch(reasons, /A: upfront/);
  assert.match(reasons, /B: upfront £100 → £200/);
});
