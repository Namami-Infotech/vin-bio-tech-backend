const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');

function formatCurrency(val) {
  const num = Number(val || 0);
  return `INR ${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function renderDocumentPdf(res, { docTitle, docNumber, docDate, secondaryDateLabel, secondaryDate, partyLabel, party, billingAddress, shippingAddress, placeOfSupply, taxType, items, totals, amountInWords, notes, terms, company, extraMeta = [] }) {
  const primaryColor = company?.pdf_primary_color || '#0F2942';
  const accentColor = company?.pdf_accent_color || '#2563EB';

  const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${docNumber}.pdf"`);
  doc.pipe(res);

  const pageWidth = doc.page.width - 72; // 595.28 - 72 = 523.28

  // Top Header Banner
  doc.rect(36, 36, pageWidth, 4).fill(primaryColor);

  let y = 50;
  // Company Logo if exists on disk
  let textX = 36;
  if (company?.logo_url) {
    const localLogo = path.resolve(__dirname, '../../', company.logo_url.replace(/^\//, ''));
    if (fs.existsSync(localLogo)) {
      try {
        doc.image(localLogo, 36, y, { fit: [64, 48] });
        textX = 110;
      } catch (_) {
        // Ignore invalid image format
      }
    }
  }

  // Company Info (Left)
  doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(15).text(company?.company_name || 'Vin World Enterprises', textX, y, { width: 270 });
  let compY = doc.y + 2;
  doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
  if (company?.registered_address) {
    doc.text(`${company.registered_address}${company.city ? `, ${company.city}` : ''} - ${company.pincode || ''}`, textX, compY, { width: 270 });
    compY = doc.y + 1;
  }
  doc.text(`State: ${company?.state || ''} (${company?.state_code || ''})`, textX, compY);
  compY = doc.y + 1;
  if (company?.gstin) {
    doc.text(`GSTIN: ${company.gstin}${company.pan ? `  |  PAN: ${company.pan}` : ''}`, textX, compY);
    compY = doc.y + 1;
  }
  if (company?.msme_number) {
    doc.text(`MSME: ${company.msme_number}`, textX, compY);
    compY = doc.y + 1;
  }
  if (company?.email || company?.phone) {
    doc.text(`${company.email || ''}  ${company.phone ? `| ${company.phone}` : ''}`, textX, compY);
    compY = doc.y + 1;
  }

  // Document Title & Meta (Right)
  let metaY = y;
  if (docTitle) {
    doc.fillColor(accentColor).font('Helvetica-Bold').fontSize(16).text(docTitle, 340, y, { width: 219, align: 'right' });
    metaY = doc.y + 6;
  }
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5).text(`# ${docNumber}`, 340, metaY, { width: 219, align: 'right' });
  metaY = doc.y + 3;
  doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
  doc.text(`Date: ${docDate}`, 340, metaY, { width: 219, align: 'right' });
  metaY = doc.y + 2;
  if (secondaryDate) {
    doc.text(`${secondaryDateLabel}: ${secondaryDate}`, 340, metaY, { width: 219, align: 'right' });
    metaY = doc.y + 2;
  }
  doc.text(`Place of Supply: ${placeOfSupply}`, 340, metaY, { width: 219, align: 'right' });
  metaY = doc.y + 2;
  doc.text(`Tax Type: ${taxType === 'CGST_SGST' ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}`, 340, metaY, { width: 219, align: 'right' });
  metaY = doc.y + 2;
  for (const m of extraMeta) {
    doc.text(`${m.label}: ${m.value}`, 340, metaY, { width: 219, align: 'right' });
    metaY = doc.y + 2;
  }

  y = Math.max(compY, metaY) + 14;
  doc.moveTo(36, y).lineTo(36 + pageWidth, y).strokeColor('#CBD5E1').lineWidth(0.75).stroke();
  y += 10;

  // Billing & Shipping Blocks
  const colWidth = (pageWidth - 16) / 2;
  doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(9).text(partyLabel, 36, y);
  doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(9).text('SHIPPING ADDRESS', 36 + colWidth + 16, y);
  y += 13;

  const partyName = party?.client_name || party?.company_name || '-';
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(9.5).text(partyName, 36, y, { width: colWidth });
  let leftY = doc.y + 2;
  doc.fillColor('#475569').font('Helvetica').fontSize(8.5);
  doc.text(billingAddress || '-', 36, leftY, { width: colWidth });
  leftY = doc.y + 2;
  if (party?.gst_number) {
    doc.text(`GSTIN: ${party.gst_number}`, 36, leftY, { width: colWidth });
    leftY = doc.y + 2;
  }
  const contact = party?.contact_person_name || party?.contact_person;
  if (contact) {
    doc.text(`Attn: ${contact} (${party?.phone || party?.phone_number || ''})`, 36, leftY, { width: colWidth });
    leftY = doc.y + 2;
  }

  doc.fillColor('#475569').font('Helvetica').fontSize(8.5).text(shippingAddress || billingAddress || '-', 36 + colWidth + 16, y, { width: colWidth });
  const rightY = doc.y + 2;

  y = Math.max(leftY, rightY) + 14;

  // Line Items Table Header
  const cols = [
    { label: '#', w: 22, align: 'left' },
    { label: 'Item & Description', w: 145, align: 'left' },
    { label: 'HSN/SAC', w: 48, align: 'left' },
    { label: 'Qty', w: 38, align: 'right' },
    { label: 'Rate', w: 58, align: 'right' },
    { label: 'Disc%', w: 34, align: 'right' },
    { label: 'Taxable', w: 62, align: 'right' },
    { label: 'GST', w: 52, align: 'right' },
    { label: 'Total', w: 64.28, align: 'right' },
  ];

  const drawTableHeader = (topY) => {
    doc.rect(36, topY, pageWidth, 20).fill(primaryColor);
    let cx = 40;
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(7.8);
    for (const c of cols) {
      doc.text(c.label, cx, topY + 6, { width: c.w - 4, align: c.align });
      cx += c.w;
    }
    return topY + 20;
  };

  y = drawTableHeader(y);

  items.forEach((item, idx) => {
    const descText = item.description ? `${item.item_name}\n${item.description}` : item.item_name;
    const textHeight = doc.heightOfString(descText, { width: cols[1].w - 4, fontSize: 8 });
    const rowH = Math.max(22, textHeight + 8);

    if (y + rowH > doc.page.height - 140) {
      doc.addPage();
      y = drawTableHeader(36);
    }

    if (idx % 2 === 1) {
      doc.rect(36, y, pageWidth, rowH).fill('#F8FAFC');
    }

    let cx = 40;
    doc.fillColor('#0F172A').font('Helvetica').fontSize(8);
    const values = [
      String(idx + 1),
      descText,
      item.hsn_sac || '-',
      `${Number(item.quantity)} ${item.unit || ''}`,
      Number(item.rate).toFixed(2),
      `${Number(item.discount_percent || 0).toFixed(1)}%`,
      Number(item.taxable_amount).toFixed(2),
      `${Number(item.gst_rate).toFixed(0)}% (${Number(item.total_gst).toFixed(2)})`,
      Number(item.line_total).toFixed(2),
    ];

    cols.forEach((c, cIdx) => {
      doc.text(values[cIdx], cx, y + 5, { width: c.w - 4, align: c.align });
      cx += c.w;
    });

    doc.moveTo(36, y + rowH).lineTo(36 + pageWidth, y + rowH).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
    y += rowH;
  });

  y += 12;
  if (y > doc.page.height - 190) {
    doc.addPage();
    y = 36;
  }

  // Left: Amount in words + Bank details; Right: Totals Box
  const leftBoxW = 290;
  const rightBoxX = 36 + leftBoxW + 16;
  const rightBoxW = pageWidth - leftBoxW - 16;

  let infoY = y;
  doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(8.5).text('AMOUNT IN WORDS', 36, infoY);
  infoY = doc.y + 2;
  doc.fillColor('#0F172A').font('Helvetica').fontSize(8.5).text(amountInWords, 36, infoY, { width: leftBoxW });
  infoY = doc.y + 10;

  if (company?.pdf_show_bank_details && company?.bank_name) {
    doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(8.5).text('BANK DETAILS', 36, infoY);
    infoY = doc.y + 2;
    doc.fillColor('#475569').font('Helvetica').fontSize(8);
    doc.text(`Bank: ${company.bank_name}${company.bank_branch ? ` (${company.bank_branch})` : ''}`, 36, infoY, { width: leftBoxW });
    infoY = doc.y + 1;
    doc.text(`A/C Name: ${company.bank_account_name || company.company_name}`, 36, infoY, { width: leftBoxW });
    infoY = doc.y + 1;
    doc.text(`A/C No: ${company.bank_account_number || '-'}  |  IFSC: ${company.bank_ifsc || '-'}`, 36, infoY, { width: leftBoxW });
    infoY = doc.y + 8;
  }

  let totY = y;
  const addTotalRow = (label, val, bold = false, highlight = false) => {
    if (highlight) {
      doc.rect(rightBoxX, totY - 2, rightBoxW, 18).fill(primaryColor);
      doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(9.5);
    } else {
      doc.fillColor('#0F172A').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
    }
    doc.text(label, rightBoxX + 6, totY + 2, { width: 110, align: 'left' });
    doc.text(val, rightBoxX + 116, totY + 2, { width: rightBoxW - 122, align: 'right' });
    totY += highlight ? 20 : 15;
  };

  addTotalRow('Subtotal', formatCurrency(totals.subtotal));
  if (Number(totals.discount_total) > 0) {
    addTotalRow('Discount', `- ${formatCurrency(totals.discount_total)}`);
  }
  addTotalRow('Taxable Amount', formatCurrency(totals.taxable_amount));
  if (taxType === 'CGST_SGST') {
    addTotalRow('CGST', formatCurrency(totals.cgst_total));
    addTotalRow('SGST', formatCurrency(totals.sgst_total));
  } else {
    addTotalRow('IGST', formatCurrency(totals.igst_total));
  }
  addTotalRow('Total GST', formatCurrency(totals.total_gst), true);
  addTotalRow('Grand Total', formatCurrency(totals.grand_total), true, true);

  if (totals.paid_amount !== undefined) {
    addTotalRow('Paid Amount', formatCurrency(totals.paid_amount));
    addTotalRow('Balance Due', formatCurrency(totals.balance_due), true);
  }

  y = Math.max(infoY, totY) + 14;

  if (notes) {
    doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(8.5).text('NOTES', 36, y);
    y = doc.y + 2;
    doc.fillColor('#475569').font('Helvetica').fontSize(8).text(notes, 36, y, { width: pageWidth });
    y = doc.y + 8;
  }

  if (terms) {
    doc.fillColor(primaryColor).font('Helvetica-Bold').fontSize(8.5).text('TERMS & CONDITIONS', 36, y);
    y = doc.y + 2;
    doc.fillColor('#475569').font('Helvetica').fontSize(8).text(terms, 36, y, { width: pageWidth });
    y = doc.y + 12;
  }

  if (company?.pdf_show_signature) {
    const sigY = Math.min(doc.page.height - 85, y + 10);
    doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(8.5).text(`For ${company.company_name}`, 360, sigY, { width: 199, align: 'right' });
    doc.fillColor('#64748B').font('Helvetica').fontSize(8).text('Authorized Signatory', 360, sigY + 28, { width: 199, align: 'right' });
  }

  if (company?.pdf_footer_text) {
    doc.fillColor('#94A3B8').font('Helvetica').fontSize(7.5).text(company.pdf_footer_text, 36, doc.page.height - 34, { width: pageWidth, align: 'center' });
  }

  doc.end();
}

module.exports = { renderDocumentPdf };
