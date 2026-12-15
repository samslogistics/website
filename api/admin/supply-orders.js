// Admin supply orders.
// GET  /api/admin/supply-orders?status=new|confirmed|completed|cancelled|all&q=text&offset=0 -> 25 per page + total + count of new
// POST /api/admin/supply-orders  { id, action: 'confirm' | 'complete' | 'cancel' | 'payment_request' }
//   confirm:  new -> confirmed
//   complete: new or confirmed -> completed
//   cancel:   new or confirmed -> cancelled
//   payment_request: { amount: '37.50', link?, note? } emails the customer a PayPal payment link for a new or
//     confirmed order. The link is the pasted PayPal link, or built from PAYPAL_ME + amount. Changes no status.
// DELETE /api/admin/supply-orders?id=123 -> remove an order and its lines
import { db } from '../../backend/lib/db.js';
import { requireAdmin } from '../../backend/lib/auth.js';
import {
  json, methodGuard, bodyOf, listParams, clean, parsePricePence, validPaypalLink, paypalMeLink,
} from '../../backend/lib/http.js';
import { emailPaymentRequest } from '../../backend/lib/customerMail.js';

const FILTERS = ['new', 'confirmed', 'completed', 'cancelled', 'all'];
const ACTIONS = ['confirm', 'complete', 'cancel', 'payment_request'];
const MAX_PAYMENT_PENCE = 1000000; // GBP 10,000 - a typo guard, not a business rule

export default async function handler(req, res) {
  if (!methodGuard(req, res, ['GET', 'POST', 'DELETE'])) return;
  if (!requireAdmin(req, res)) return;

  try {
    if (req.method === 'GET') {
      const sql = db();
      const status = FILTERS.includes(req.query?.status) ? req.query.status : 'new';
      const { like, offset, limit } = listParams(req);
      const rows = await sql`
        SELECT o.id, o.reference, o.customer_name, o.customer_phone, o.customer_email,
               o.fulfilment, o.address, o.note, o.status, o.created_at, o.handled_at,
               COALESCE((
                 SELECT json_agg(json_build_object(
                          'name', l.name, 'quantity', l.quantity, 'unitPricePence', l.unit_price_pence
                        ) ORDER BY l.id)
                 FROM supply_order_items l WHERE l.order_id = o.id
               ), '[]'::json) AS lines
        FROM supply_orders o
        WHERE (${status} = 'all' OR o.status = ${status})
          AND (${like}::text IS NULL OR o.reference ILIKE ${like} OR o.customer_name ILIKE ${like}
               OR o.customer_email ILIKE ${like} OR o.customer_phone ILIKE ${like})
        ORDER BY o.created_at DESC, o.id DESC LIMIT ${limit} OFFSET ${offset}`;
      const t = await sql`
        SELECT count(*)::int AS n FROM supply_orders o
        WHERE (${status} = 'all' OR o.status = ${status})
          AND (${like}::text IS NULL OR o.reference ILIKE ${like} OR o.customer_name ILIKE ${like}
               OR o.customer_email ILIKE ${like} OR o.customer_phone ILIKE ${like})`;
      const counts = await sql`SELECT count(*)::int AS n FROM supply_orders WHERE status = 'new'`;
      return json(res, 200, { orders: rows, total: t[0].n, newCount: counts[0].n });
    }

    if (req.method === 'DELETE') {
      const did = Number(req.query?.id);
      if (!Number.isSafeInteger(did) || did < 1) return json(res, 400, { error: 'Invalid order id.' });
      const gone = await db()`DELETE FROM supply_orders WHERE id = ${did} RETURNING id`;
      if (!gone.length) return json(res, 404, { error: 'Order not found.' });
      return json(res, 200, { ok: true });
    }

    const b = bodyOf(req);
    const id = Number(b.id);
    if (!Number.isSafeInteger(id) || id < 1) return json(res, 400, { error: 'Invalid order id.' });
    if (!ACTIONS.includes(b.action)) return json(res, 400, { error: 'Invalid action.' });

    if (b.action === 'payment_request') {
      const amount = parsePricePence(b.amount);
      if (!amount.ok || amount.pence === null || amount.pence < 100 || amount.pence > MAX_PAYMENT_PENCE) {
        return json(res, 400, { error: 'Enter the amount to pay in pounds, e.g. 37.50.' });
      }
      const pasted = clean(b.link, 300);
      const link = pasted ? validPaypalLink(pasted) : paypalMeLink(process.env.PAYPAL_ME, amount.pence);
      if (!link) {
        return json(res, 400, { error: pasted
          ? 'The payment link must be a PayPal link (https://www.paypal.com/... or https://paypal.me/...).'
          : 'Paste a PayPal payment link first.' });
      }
      const note = clean(b.note, 500);
      const found = await db()`
        SELECT o.reference, o.customer_name, o.customer_email, o.status,
               COALESCE((
                 SELECT json_agg(json_build_object(
                          'name', l.name, 'qty', l.quantity, 'unitPricePence', l.unit_price_pence
                        ) ORDER BY l.id)
                 FROM supply_order_items l WHERE l.order_id = o.id
               ), '[]'::json) AS items
        FROM supply_orders o WHERE o.id = ${id}`;
      if (!found.length) return json(res, 404, { error: 'Order not found.' });
      const o = found[0];
      if (o.status !== 'new' && o.status !== 'confirmed') {
        return json(res, 409, { error: 'Payment can only be requested for a new or confirmed order.' });
      }
      const emailed = await emailPaymentRequest({
        reference: o.reference, name: o.customer_name, email: o.customer_email,
        items: o.items, amountPence: amount.pence, link, note,
      });
      return json(res, 200, { ok: true, emailed, link });
    }

    const sql = db();
    let rows;
    if (b.action === 'confirm') {
      rows = await sql`
        UPDATE supply_orders SET status = 'confirmed', handled_at = now()
        WHERE id = ${id} AND status = 'new' RETURNING id`;
    } else if (b.action === 'complete') {
      rows = await sql`
        UPDATE supply_orders SET status = 'completed', handled_at = now()
        WHERE id = ${id} AND status IN ('new', 'confirmed') RETURNING id`;
    } else {
      rows = await sql`
        UPDATE supply_orders SET status = 'cancelled', handled_at = now()
        WHERE id = ${id} AND status IN ('new', 'confirmed') RETURNING id`;
    }
    if (!rows.length) return json(res, 409, { error: 'This order was already handled or no longer exists.' });
    return json(res, 200, { ok: true });
  } catch (err) {
    console.error('supply orders failed', err);
    return json(res, 500, { error: 'Something went wrong.' });
  }
}
