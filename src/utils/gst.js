const Decimal = require('decimal.js');

Decimal.set({ precision: 20, rounding: Decimal.ROUND_HALF_UP });

/**
 * Determine GST tax type based on company and party state codes:
 * Same state -> IGST; Different state -> CGST_SGST (50% + 50%).
 */
function determineTaxType(companyStateCode, partyStateCode, overrideTaxType = null) {
  if (overrideTaxType === 'CGST_SGST' || overrideTaxType === 'IGST') {
    return overrideTaxType;
  }
  const compCode = String(companyStateCode || '').trim().padStart(2, '0');
  const partyCode = String(partyStateCode || '').trim().padStart(2, '0');
  if (!compCode || !partyCode) {
    return 'IGST';
  }
  return compCode === partyCode ? 'IGST' : 'CGST_SGST';
}

function toFixed2(dec) {
  return new Decimal(dec).toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2);
}

function toFixed3(dec) {
  return new Decimal(dec).toDecimalPlaces(3, Decimal.ROUND_HALF_UP).toFixed(3);
}

/**
 * Calculate decimal-safe GST and totals for a single line item.
 */
function calculateLineItem(line, taxType) {
  const qty = new Decimal(line.quantity || 0);
  const rate = new Decimal(line.rate || 0);
  const discountPercent = new Decimal(line.discount_percent || 0);
  const gstRate = new Decimal(line.gst_rate ?? 0);

  if (qty.lte(0)) {
    throw new Error(`Invalid quantity for item "${line.item_name || 'Unknown'}": must be > 0`);
  }
  if (rate.lt(0)) {
    throw new Error(`Invalid rate for item "${line.item_name || 'Unknown'}": must be >= 0`);
  }
  if (discountPercent.lt(0) || discountPercent.gt(100)) {
    throw new Error(`Invalid discount_percent for item "${line.item_name || 'Unknown'}": must be 0..100`);
  }
  if (gstRate.lt(0) || gstRate.gt(100)) {
    throw new Error(`Invalid gst_rate for item "${line.item_name || 'Unknown'}": must be 0..100`);
  }

  const gross = qty.mul(rate).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const discountAmount = gross.mul(discountPercent).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const taxableAmount = gross.sub(discountAmount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  let cgstRate = new Decimal(0);
  let sgstRate = new Decimal(0);
  let igstRate = new Decimal(0);
  let cgstAmount = new Decimal(0);
  let sgstAmount = new Decimal(0);
  let igstAmount = new Decimal(0);

  if (taxType === 'CGST_SGST') {
    cgstRate = gstRate.div(2).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    sgstRate = gstRate.div(2).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    cgstAmount = taxableAmount.mul(cgstRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    sgstAmount = taxableAmount.mul(sgstRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  } else {
    igstRate = gstRate.toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    igstAmount = taxableAmount.mul(igstRate).div(100).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  }

  const totalGst = cgstAmount.add(sgstAmount).add(igstAmount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const lineTotal = taxableAmount.add(totalGst).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    item_id: line.item_id || null,
    item_name: String(line.item_name || '').trim(),
    description: line.description ? String(line.description).trim() : null,
    hsn_sac: String(line.hsn_sac || '').trim(),
    quantity: toFixed3(qty),
    unit: String(line.unit || 'NOS').trim(),
    rate: toFixed2(rate),
    discount_percent: toFixed2(discountPercent),
    discount_amount: toFixed2(discountAmount),
    taxable_amount: toFixed2(taxableAmount),
    gst_rate: toFixed2(gstRate),
    cgst_rate: toFixed2(cgstRate),
    sgst_rate: toFixed2(sgstRate),
    igst_rate: toFixed2(igstRate),
    cgst_amount: toFixed2(cgstAmount),
    sgst_amount: toFixed2(sgstAmount),
    igst_amount: toFixed2(igstAmount),
    total_gst: toFixed2(totalGst),
    line_total: toFixed2(lineTotal),
    _gross: gross,
  };
}

/**
 * Calculate decimal-safe totals for an entire PO or Invoice.
 */
function calculateDocumentTotals(rawItems, taxType) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw new Error('At least one line item is required');
  }

  let subtotal = new Decimal(0);
  let discountTotal = new Decimal(0);
  let taxableTotal = new Decimal(0);
  let cgstTotal = new Decimal(0);
  let sgstTotal = new Decimal(0);
  let igstTotal = new Decimal(0);
  let totalGst = new Decimal(0);
  let grandTotal = new Decimal(0);

  const computedItems = rawItems.map((raw) => {
    const item = calculateLineItem(raw, taxType);
    subtotal = subtotal.add(item._gross);
    discountTotal = discountTotal.add(item.discount_amount);
    taxableTotal = taxableTotal.add(item.taxable_amount);
    cgstTotal = cgstTotal.add(item.cgst_amount);
    sgstTotal = sgstTotal.add(item.sgst_amount);
    igstTotal = igstTotal.add(item.igst_amount);
    totalGst = totalGst.add(item.total_gst);
    grandTotal = grandTotal.add(item.line_total);
    const { _gross, ...cleanItem } = item;
    return cleanItem;
  });

  return {
    items: computedItems,
    totals: {
      subtotal: toFixed2(subtotal),
      discount_total: toFixed2(discountTotal),
      taxable_amount: toFixed2(taxableTotal),
      cgst_total: toFixed2(cgstTotal),
      sgst_total: toFixed2(sgstTotal),
      igst_total: toFixed2(igstTotal),
      total_gst: toFixed2(totalGst),
      grand_total: toFixed2(grandTotal),
    },
  };
}

module.exports = {
  Decimal,
  determineTaxType,
  calculateLineItem,
  calculateDocumentTotals,
  toFixed2,
};
