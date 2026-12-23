// Receipt / invoice content and PDF. The PDF is drawn from the stored invoice
// record (never recalculated), so a later price or seller change cannot alter an
// issued document. Test-mode payments are marked clearly as test receipts.

const PDFDocument = require('pdfkit');

const rupees = (paise) => `INR ${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const istDate = (ms) => new Date(ms + 5.5 * 3600 * 1000).toISOString().replace('T', ' ').slice(0, 16) + ' IST';

/** Plain lines of the document, used for the PDF and for tests. */
function invoiceLines(inv) {
  const title = inv.docType === 'TAX_INVOICE' ? 'TAX INVOICE' : inv.testMode ? 'TEST RECEIPT (not a tax invoice)' : 'PAYMENT RECEIPT';
  const lines = [
    [title, ''],
    ['Number', inv.number],
    ['Date', istDate(inv.issuedAtMs)],
    ['Seller', `${inv.seller.legalName} (${inv.seller.brand})`],
    ['Business type', inv.seller.businessType],
    ['Address', inv.seller.address],
  ];
  if (inv.seller.supportContact) lines.push(['Support', inv.seller.supportContact]);
  if (inv.docType === 'TAX_INVOICE' && inv.gstin) lines.push(['GSTIN', inv.gstin]);
  lines.push(
    ['Plan', inv.planName + (inv.validityHours ? ` (${inv.validityHours} hours)` : ' (one selected match)')],
  );
  if (inv.matchId) lines.push(['Match', inv.matchId]);
  lines.push(['Price', rupees(inv.basePaise)]);
  if (inv.taxPaise > 0) lines.push(['Tax', rupees(inv.taxPaise)]);
  lines.push(['Total paid', rupees(inv.totalPaise)], ['Paid on', istDate(inv.paidAtMs)], ['Order ID', inv.orderId], ['Payment ID', inv.paymentId || '-']);
  if (inv.docType !== 'TAX_INVOICE') lines.push(['Note', 'No GST is charged. This is a payment receipt, not a tax invoice.']);
  return lines;
}

/** Draws the PDF and returns it as a Buffer. */
function invoicePdfBuffer(inv) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 50 });
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    const lines = invoiceLines(inv);
    doc.fontSize(22).text(inv.seller.brand, { align: 'left' });
    doc.moveDown(0.3).fontSize(15).text(lines[0][0]);
    doc.moveDown();
    doc.fontSize(11);
    for (const [k, v] of lines.slice(1)) {
      doc.font('Helvetica-Bold').text(k + ': ', { continued: true }).font('Helvetica').text(String(v));
    }
    doc.end();
  });
}

module.exports = { invoiceLines, invoicePdfBuffer, rupees, istDate };
