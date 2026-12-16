// Emails to CUSTOMERS about their own order (not marketing). Sent only when the customer gave an
// email address and RESEND_API_KEY is set. Like the owner alerts, these NEVER throw and never block
// the request that triggered them: short timeout, failures are only logged (no customer data).
//
// Settings (all optional except RESEND_API_KEY):
//   CUSTOMER_EMAIL_FROM  sender, falls back to ALERT_EMAIL_FROM, then the Resend sandbox sender
//   REPLY_TO_EMAIL       where customer replies go (default: the Gmail inbox of the business)
//   SITE_URL             used for the tracking link
//
// Safety: subjects and links only contain our own references and fixed status names. Anything the
// customer typed appears only in the plain-text body, never in headers.
import { SERVICES, FULFILMENT } from './constants.js';
import { EMAIL_RE } from './http.js';
import { request, siteUrl, describeItems } from './notify.js';

const PHONE = '+447432294414';
const brand = "Sam's Line Logistics";

const replyTo = () => process.env.REPLY_TO_EMAIL || 'info@samslinelogistics.co.uk';
const fromAddress = () =>
  process.env.CUSTOMER_EMAIL_FROM || process.env.ALERT_EMAIL_FROM || "Sam's Line Logistics <onboarding@resend.dev>";

export const trackUrl = (ref) => `${siteUrl()}/?track=${encodeURIComponent(ref)}#tracking`;

const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || 'there';

const signOff = () => [
  '',
  `Questions? Just reply to this email, or call / WhatsApp us on ${PHONE}.`,
  '',
  `${brand}`,
  siteUrl(),
].join('\n');

// Returns 'sent' | 'skipped' | 'failed'. Never throws.
export async function sendCustomerEmail({ to, subject, text, html }) {
  try {
    const key = process.env.RESEND_API_KEY;
    if (!key || typeof to !== 'string' || !EMAIL_RE.test(to.trim())) return 'skipped';
    await request('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: fromAddress(), to: [to.trim()], reply_to: replyTo(), subject, text, ...(html ? { html } : {}) }),
    });
    return 'sent';
  } catch (e) {
    console.error('customer email failed:', e?.name === 'AbortError' ? 'timeout' : e?.message);
    return 'failed';
  }
}

// ---- message builders (pure, easy to test) ----

export function bookingReceivedMail(r) {
  const service = SERVICES[r.service] || r.service;
  return {
    subject: `We received your request ${r.reference}`,
    text: [
      `Hello ${firstName(r.name)},`,
      '',
      `Thank you for your booking request with ${brand}. We have received it and will contact you shortly to confirm the details and the price.`,
      '',
      `Reference: ${r.reference}`,
      `Service: ${service}`,
      `Destination: ${r.destination}`,
      '',
      'This is a request, not yet a confirmed booking. You will get your tracking number as soon as we accept it.',
      signOff(),
    ].join('\n'),
  };
}

export function supplyReceivedMail(o) {
  const { lines, total } = describeItems(o.items);
  const fulfilment = FULFILMENT[o.fulfilment] || o.fulfilment;
  return {
    subject: `We received your supplies order ${o.reference}`,
    text: [
      `Hello ${firstName(o.name)},`,
      '',
      `Thank you for your supplies order with ${brand}. We have received it and will contact you shortly to confirm availability and payment.`,
      '',
      `Reference: ${o.reference}`,
      ...lines,
      total,
      `Fulfilment: ${fulfilment}`,
      '',
      'Nothing has been charged. You pay later, after we have confirmed your order.',
      signOff(),
    ].join('\n'),
  };
}

export function bookingAcceptedMail(r) {
  const service = SERVICES[r.service] || r.service;
  return {
    subject: `Your booking is accepted - tracking number ${r.trackingRef}`,
    text: [
      `Hello ${firstName(r.name)},`,
      '',
      `Good news: your booking ${r.reference} (${service} to ${r.destination}) has been accepted.`,
      '',
      `Your tracking number: ${r.trackingRef}`,
      `Track your shipment any time: ${trackUrl(r.trackingRef)}`,
      signOff(),
    ].join('\n'),
  };
}

export function bookingDeclinedMail(r) {
  return {
    subject: `About your request ${r.reference}`,
    text: [
      `Hello ${firstName(r.name)},`,
      '',
      `Thank you for your request ${r.reference}. Unfortunately we are not able to take this one on.`,
      `If you would like to talk it through or change the details, please reply to this email or call us.`,
      signOff(),
    ].join('\n'),
  };
}

export function statusUpdateMail(s) {
  return {
    subject: `Shipment ${s.trackingRef}: ${s.status}`,
    text: [
      `Hello ${firstName(s.name)},`,
      '',
      `There is an update on your shipment ${s.trackingRef}.`,
      '',
      `Status: ${s.status}`,
      ...(s.location ? [`Location: ${s.location}`] : []),
      ...(s.note ? [`Note: ${s.note}`] : []),
      '',
      `Full tracking history: ${trackUrl(s.trackingRef)}`,
      signOff(),
    ].join('\n'),
  };
}

// Asks the customer to pay for a confirmed supplies order. The PayPal link is checked by the API before it
// gets here; the note is Sam's own text and only ever appears in the body.
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Payment request for a supplies order (o.items) or a shipping booking (o.booking = true).
// Sent as text AND html: the html version has a big "Pay with PayPal" button (the link is validated before this).
export function paymentRequestMail(o) {
  const amount = `£${(o.amountPence / 100).toFixed(2)}`;
  const intro = o.booking
    ? `Thank you for booking with ${brand} (${o.reference}). Your booking is ready for payment.`
    : `Thank you for your supplies order ${o.reference} with ${brand}. It is confirmed and ready for payment.`;
  const lines = o.booking ? [] : describeItems(o.items).lines;
  const text = [
    `Hello ${firstName(o.name)},`,
    '',
    intro,
    ...(lines.length ? ['', ...lines] : []),
    '',
    `Amount to pay: ${amount}`,
    '',
    'Pay securely with PayPal:',
    o.link,
    ...(o.note ? ['', o.note] : []),
    '',
    'Please only pay through the link above. We will never ask for your card details by email.',
    signOff(),
  ].join('\n');
  const row = (style, inner) => `<tr><td style="${style}">${inner}</td></tr>`;
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#f3f4f6;font-family:Arial,Helvetica,sans-serif;color:#1f2937">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:12px;padding:28px">
${row('font-size:20px;font-weight:bold;color:#0a2351;padding-bottom:12px', esc(brand))}
${row('font-size:15px;line-height:22px;padding-bottom:8px', `Hello ${esc(firstName(o.name))},`)}
${row('font-size:15px;line-height:22px;padding-bottom:12px', esc(intro))}
${lines.length ? row('font-size:14px;line-height:21px;color:#4b5563;padding-bottom:12px', lines.map((l) => esc(l.trim())).join('<br>')) : ''}
${row('font-size:15px;padding-bottom:16px', `Amount to pay: <strong style="font-size:20px">${esc(amount)}</strong>`)}
${row('padding-bottom:18px', `<a href="${esc(o.link)}" style="display:inline-block;background:#0a2351;color:#ffffff;text-decoration:none;font-weight:bold;font-size:16px;padding:14px 28px;border-radius:10px">Pay with PayPal</a>`)}
${o.note ? row('font-size:14px;line-height:21px;padding-bottom:14px', esc(o.note)) : ''}
${row('font-size:12px;line-height:18px;color:#6b7280;padding-bottom:12px', `Button not working? Copy this link into your browser:<br><a href="${esc(o.link)}" style="color:#2563eb;word-break:break-all">${esc(o.link)}</a>`)}
${row('font-size:12px;line-height:18px;color:#6b7280;border-top:1px solid #e5e7eb;padding-top:12px', `Please only pay through the link above. We will never ask for your card details by email.<br>Questions? Reply to this email, or call / WhatsApp us on ${esc(PHONE)}.`)}
</table></td></tr></table></body></html>`;
  return { subject: `Payment for your ${o.booking ? 'booking' : 'order'} ${o.reference}`, text, html };
}

// ---- helpers used by the API handlers ----
export const emailBookingReceived = (r) => r.email ? sendCustomerEmail({ to: r.email, ...bookingReceivedMail(r) }) : 'skipped';
export const emailSupplyReceived = (o) => o.email ? sendCustomerEmail({ to: o.email, ...supplyReceivedMail(o) }) : 'skipped';
export const emailBookingAccepted = (r) => r.email ? sendCustomerEmail({ to: r.email, ...bookingAcceptedMail(r) }) : 'skipped';
export const emailBookingDeclined = (r) => r.email ? sendCustomerEmail({ to: r.email, ...bookingDeclinedMail(r) }) : 'skipped';
export const emailPaymentRequest = (o) => o.email ? sendCustomerEmail({ to: o.email, ...paymentRequestMail(o) }) : 'skipped';
export const emailStatusUpdate = (s) => s.email ? sendCustomerEmail({ to: s.email, ...statusUpdateMail(s) }) : 'skipped';
