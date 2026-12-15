// Single source of truth for the booking price estimate.
// Used by the booking form (live total in the browser) AND by api/booking.js (the server
// recalculates it, so a visitor can never send in their own price).
// To change a price, edit it here AND in the "Price list" table in index.html
// (a test checks that the two agree).
//
// Prices are whole pounds. A destination with no entry in `shipping` is "price on request".

export const PRICE_ITEMS = [
  { id: 'box-38',  name: 'Box #38',           size: '62 x 89 x 74 cm', box: 17 },
  { id: 'box-34',  name: 'Box #34',           size: '62 x 84 x 72 cm', box: 15 },
  { id: 'box-29',  name: 'Box #29',           size: '60 x 71 x 68 cm', box: 12 },
  { id: 'box-24',  name: 'Box #24',           size: '60 x 60 x 60 cm', box: 10 },
  { id: 'tea-cut', name: 'Tea cut box',       size: '42 x 38 x 35 cm', box: 7 },
  { id: 'barrel',  name: 'Heavy-duty barrel', size: 'Large',           box: 55 },
];

// Shipping price PER ITEM, door to door, by destination.
// Jamaica is not listed yet: add a "Jamaica: { ... }" block when Sam has the prices.
export const SHIPPING = {
  Ghana: { 'box-38': 150, 'box-34': 120, 'box-29': 100, 'box-24': 90, 'tea-cut': 60, 'barrel': 120 },
};

// Services the price list applies to (air freight, removals and courier are quoted by hand).
export const PRICED_SERVICES = ['sea_freight', 'doorstep', 'store_pickup'];

export const MAX_QTY_PER_ITEM = 20;

export const priceable = (service, destination) =>
  PRICED_SERVICES.includes(service) && !!SHIPPING[destination];

// items: [{ id, qty }]  ->  { ok, lines, boxTotal, shippingTotal, total } or { ok:false, error }
export function estimate(destination, items) {
  const table = SHIPPING[destination];
  if (!table) return { ok: false, error: 'No prices for this destination.' };
  if (!Array.isArray(items)) return { ok: false, error: 'Invalid items.' };
  const lines = [];
  const seen = new Set();
  for (const it of items) {
    const qty = Number(it?.qty);
    if (!qty) continue; // 0 / empty rows are simply ignored
    const def = PRICE_ITEMS.find((p) => p.id === it?.id);
    if (!def || table[def.id] == null || seen.has(def.id)) return { ok: false, error: 'Invalid item.' };
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QTY_PER_ITEM) return { ok: false, error: 'Invalid quantity.' };
    seen.add(def.id);
    lines.push({ id: def.id, name: def.name, qty, box: def.box, shipping: table[def.id] });
  }
  const boxTotal = lines.reduce((s, l) => s + l.box * l.qty, 0);
  const shippingTotal = lines.reduce((s, l) => s + l.shipping * l.qty, 0);
  return { ok: true, lines, boxTotal, shippingTotal, total: boxTotal + shippingTotal };
}

// Plain-text summary stored with the booking (the owner sees it in the alert and in Admin).
export function estimateText(destination, est) {
  if (!est?.ok || !est.lines.length) return '';
  const rows = est.lines.map((l) =>
    `${l.qty} x ${l.name}: box £${l.box * l.qty} + shipping to ${destination} £${l.shipping * l.qty}`);
  return ['Price estimate (from website):', ...rows,
    `Boxes £${est.boxTotal} + shipping £${est.shippingTotal} = £${est.total} in total`].join('\n');
}
