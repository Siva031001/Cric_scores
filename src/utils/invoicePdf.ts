import { formatMoney } from './broadcast';

const esc = (v: any) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const dt = (ms?: number | null) => (ms ? new Date(ms).toLocaleString('en-IN') : '-');

/**
 * Invoice / receipt HTML built ONLY from backend-verified data.
 * No seller name or GST number is ever invented: until the owner has saved the
 * verified seller details in the backend, this is a plain receipt, clearly marked.
 */
export function buildInvoiceHtml(d: { invoice: any; seller: any | null; sellerVerified: boolean; customerName: string | null; customerMobile: string | null; gstin: string | null }, purchase: any): string {
  const i = d.invoice;
  const title = d.sellerVerified ? 'Invoice' : 'Payment Receipt';
  const row = (k: string, v: any) => `<tr><td class="k">${esc(k)}</td><td>${esc(v)}</td></tr>`;
  const seller = d.seller;
  return `<html><head><meta charset="utf-8"><style>
    body{font-family:Helvetica,Arial,sans-serif;color:#111;padding:16px} h1{font-size:22px;margin:0} .brand{color:#7654E8;font-weight:bold}
    table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13px} td{padding:6px;border-bottom:1px solid #e5e5e5} .k{color:#555;width:38%}
    .warn{background:#fff4d6;border:1px solid #e0b400;padding:8px;margin:10px 0;font-size:12px} .total{font-size:18px;font-weight:bold;margin-top:14px}
  </style></head><body>
  <div class="brand">Cric Scores</div><h1>${title}</h1>
  ${d.sellerVerified ? '' : '<div class="warn">Seller and tax details are not yet configured. This is a payment receipt, not a tax invoice.</div>'}
  ${seller ? `<p>${esc(seller.legalName)}<br/>${esc(seller.address)}<br/>Support: ${esc(seller.supportEmail)}${d.gstin ? `<br/>GSTIN: ${esc(d.gstin)}` : ''}</p>` : ''}
  <table>
    ${row('Invoice / receipt no.', i.number)}${row('Date', dt(i.issuedAt))}
    ${row('Customer', d.customerName || '-')}${row('Registered mobile', d.customerMobile || '-')}
    ${row('Plan', i.planName)}${purchase?.matchId ? row('Selected match', purchase.matchId) : ''}
    ${row('Valid from', dt(purchase?.activatedAt))}${row('Valid until', dt(purchase?.expiresAt))}
    ${row('Payment method', i.method || '-')}${row('Razorpay order ID', i.orderId)}${row('Razorpay payment ID', i.razorpayPaymentId)}
    ${row('Payment status', purchase?.status || 'paid')}${row('Tax', d.gstin ? 'As per GST registration' : 'Not applicable / not configured')}
  </table>
  <div class="total">Total paid: ${esc(formatMoney(i.amount, i.currency))} (${esc(i.currency)})</div>
  </body></html>`;
}

export async function createInvoicePdf(d: any, purchase: any): Promise<{ base64: string; fileName: string }> {
  const RNHTMLtoPDF = require('react-native-html-to-pdf').default ?? require('react-native-html-to-pdf');
  const fileName = `Invoice_${String(d.invoice.number).replace(/[^A-Za-z0-9-]/g, '_')}`;
  const res = await RNHTMLtoPDF.convert({ html: buildInvoiceHtml(d, purchase), fileName, base64: true });
  if (!res?.base64) throw new Error('The invoice PDF could not be created.');
  return { base64: res.base64, fileName };
}
