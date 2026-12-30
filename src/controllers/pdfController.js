const {
  ClientPO,
  ClientPOItem,
  VendorPO,
  VendorPOItem,
  Invoice,
  InvoiceItem,
  Client,
  Vendor,
  CompanySetting,
} = require('../models');
const { renderDocumentPdf } = require('../utils/pdf');
const { AppError } = require('../middleware/errorHandler');

async function downloadClientPoPdf(req, res, next) {
  try {
    const po = await ClientPO.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: ClientPOItem, as: 'items', order: [['id', 'ASC']] },
      ],
    });
    if (!po) throw new AppError('Client PO not found', 404);
    const company = await CompanySetting.findOne();

    renderDocumentPdf(res, {
      docTitle: 'CLIENT PURCHASE ORDER',
      docNumber: po.po_number,
      docDate: po.po_date,
      secondaryDateLabel: 'Expected Delivery',
      secondaryDate: po.expected_delivery_date,
      partyLabel: 'CLIENT / BILL TO',
      party: po.client,
      billingAddress: po.billing_address,
      shippingAddress: po.shipping_address,
      placeOfSupply: `${po.place_of_supply_state} (${po.place_of_supply_code})`,
      taxType: po.tax_type,
      items: po.items,
      totals: po,
      amountInWords: po.amount_in_words,
      notes: po.notes,
      terms: po.terms_conditions,
      company,
    });
  } catch (err) {
    next(err);
  }
}

async function downloadVendorPoPdf(req, res, next) {
  try {
    const po = await VendorPO.findByPk(req.params.id, {
      include: [
        { model: Vendor, as: 'vendor' },
        { model: VendorPOItem, as: 'items', order: [['id', 'ASC']] },
      ],
    });
    if (!po) throw new AppError('Vendor PO not found', 404);
    const company = await CompanySetting.findOne();

    renderDocumentPdf(res, {
      docTitle: 'VENDOR PURCHASE ORDER',
      docNumber: po.po_number,
      docDate: po.po_date,
      secondaryDateLabel: 'Expected Delivery',
      secondaryDate: po.expected_delivery_date,
      partyLabel: 'VENDOR / SUPPLIER',
      party: po.vendor,
      billingAddress: po.billing_address,
      shippingAddress: po.shipping_address,
      placeOfSupply: `${po.place_of_supply_state} (${po.place_of_supply_code})`,
      taxType: po.tax_type,
      items: po.items,
      totals: po,
      amountInWords: po.amount_in_words,
      notes: po.notes,
      terms: po.terms_conditions,
      company,
    });
  } catch (err) {
    next(err);
  }
}

async function downloadInvoicePdf(req, res, next) {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Vendor, as: 'vendor' },
        { model: InvoiceItem, as: 'items', order: [['id', 'ASC']] },
      ],
    });
    if (!invoice) throw new AppError('Invoice not found', 404);
    const company = await CompanySetting.findOne();

    const isSales = invoice.invoice_type === 'sales';
    const extraMeta = [{ label: 'Status', value: invoice.status.toUpperCase().replace('_', ' ') }];
    if (invoice.vendor_invoice_number) {
      extraMeta.push({ label: 'Vendor Ref', value: invoice.vendor_invoice_number });
    }

    renderDocumentPdf(res, {
      docTitle: isSales ? '' : 'PURCHASE INVOICE',
      docNumber: invoice.invoice_number,
      docDate: invoice.invoice_date,
      secondaryDateLabel: 'Due Date',
      secondaryDate: invoice.due_date,
      partyLabel: isSales ? 'BILL TO (CLIENT)' : 'SUPPLIER (VENDOR)',
      party: isSales ? invoice.client : invoice.vendor,
      billingAddress: invoice.billing_address,
      shippingAddress: invoice.shipping_address,
      placeOfSupply: `${invoice.place_of_supply_state} (${invoice.place_of_supply_code})`,
      taxType: invoice.tax_type,
      items: invoice.items,
      totals: invoice,
      amountInWords: invoice.amount_in_words,
      notes: invoice.notes,
      terms: invoice.terms_conditions,
      company,
      extraMeta,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  downloadClientPoPdf,
  downloadVendorPoPdf,
  downloadInvoicePdf,
};
