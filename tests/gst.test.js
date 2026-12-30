const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const Decimal = require('decimal.js');
const { determineTaxType, calculateLineItem, calculateDocumentTotals, toFixed2 } = require('../src/utils/gst');
const { amountToIndianWords } = require('../src/utils/amountInWords');

describe('Indian GST Calculation Engine', () => {
  it('applies IGST when company and party state codes match', () => {
    assert.equal(determineTaxType('27', '27'), 'IGST');
    assert.equal(determineTaxType('7', '07'), 'IGST');
  });

  it('applies CGST+SGST when company and party state codes differ', () => {
    assert.equal(determineTaxType('27', '29'), 'CGST_SGST');
    assert.equal(determineTaxType('27', '07'), 'CGST_SGST');
  });

  it('respects explicit taxType override', () => {
    assert.equal(determineTaxType('27', '27', 'IGST'), 'IGST');
    assert.equal(determineTaxType('27', '29', 'CGST_SGST'), 'CGST_SGST');
  });

  it('computes decimal-safe CGST + SGST with discount without float drift', () => {
    const line = calculateLineItem(
      {
        item_name: 'Enterprise Router',
        hsn_sac: '8517',
        quantity: 3,
        unit: 'NOS',
        rate: 1000.1,
        discount_percent: 10,
        gst_rate: 18,
      },
      'CGST_SGST'
    );

    // 3 * 1000.10 = 3000.30; 10% discount = 300.03; taxable = 2700.27
    assert.equal(line.discount_amount, '300.03');
    assert.equal(line.taxable_amount, '2700.27');
    assert.equal(line.cgst_rate, '9.00');
    assert.equal(line.sgst_rate, '9.00');
    assert.equal(line.igst_rate, '0.00');
    // 2700.27 * 9% = 243.0243 -> 243.02 each
    assert.equal(line.cgst_amount, '243.02');
    assert.equal(line.sgst_amount, '243.02');
    assert.equal(line.total_gst, '486.04');
    assert.equal(line.line_total, '3186.31');
  });

  it('computes decimal-safe IGST for inter-state supplies', () => {
    const line = calculateLineItem(
      {
        item_name: 'Cloud Implementation',
        hsn_sac: '998314',
        quantity: 1,
        unit: 'HRS',
        rate: 50000,
        discount_percent: 0,
        gst_rate: 18,
      },
      'IGST'
    );

    assert.equal(line.taxable_amount, '50000.00');
    assert.equal(line.cgst_amount, '0.00');
    assert.equal(line.sgst_amount, '0.00');
    assert.equal(line.igst_amount, '9000.00');
    assert.equal(line.total_gst, '9000.00');
    assert.equal(line.line_total, '59000.00');
  });

  it('aggregates multi-item document totals accurately', () => {
    const { items, totals } = calculateDocumentTotals(
      [
        { item_name: 'Item A', hsn_sac: '1001', quantity: 2, rate: 199.99, discount_percent: 5, gst_rate: 12 },
        { item_name: 'Item B', hsn_sac: '1002', quantity: 1, rate: 499.5, discount_percent: 0, gst_rate: 18 },
      ],
      'CGST_SGST'
    );

    assert.equal(items.length, 2);
    // Item A: gross 399.98, disc 20.00, taxable 379.98, cgst 22.80, sgst 22.80, total 425.58
    // Item B: gross 499.50, disc 0.00, taxable 499.50, cgst 44.96, sgst 44.96, total 589.42
    assert.equal(totals.subtotal, '899.48');
    assert.equal(totals.discount_total, '20.00');
    assert.equal(totals.taxable_amount, '879.48');
    assert.equal(totals.cgst_total, '67.76');
    assert.equal(totals.sgst_total, '67.76');
    assert.equal(totals.total_gst, '135.52');
    assert.equal(totals.grand_total, '1015.00');
  });

  it('maintains exact balance_due across partial and full payments', () => {
    const grandTotal = new Decimal('1015.00');
    const p1 = new Decimal('400.50');
    const p2 = new Decimal('614.50');
    const balanceAfterP1 = grandTotal.sub(p1);
    const balanceAfterP2 = balanceAfterP1.sub(p2);

    assert.equal(toFixed2(balanceAfterP1), '614.50');
    assert.equal(toFixed2(balanceAfterP2), '0.00');
  });

  it('formats Indian Rupees and Paise in words', () => {
    assert.equal(amountToIndianWords('123456.50'), 'INR One Lakh Twenty Three Thousand Four Hundred Fifty Six and Fifty Paise Only');
    assert.equal(amountToIndianWords('10000000.00'), 'INR One Crore Only');
  });
});
