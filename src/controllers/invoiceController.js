const Decimal = require('decimal.js');
const { Op } = require('sequelize');
const {
  sequelize,
  Invoice,
  InvoiceItem,
  Client,
  Vendor,
  ClientPO,
  ClientPOItem,
  VendorPO,
  VendorPOItem,
  Payment,
  CompanySetting,
} = require('../models');
const { determineTaxType, calculateDocumentTotals, toFixed2 } = require('../utils/gst');
const { amountToIndianWords } = require('../utils/amountInWords');
const { generateNextNumber } = require('../utils/sequence');
const { logActivity } = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

async function refreshOverdueStatuses() {
  const today = new Date().toISOString().slice(0, 10);
  await Invoice.update(
    { status: 'overdue' },
    {
      where: {
        due_date: { [Op.lt]: today },
        status: { [Op.in]: ['unpaid', 'partially_paid'] },
        balance_due: { [Op.gt]: 0 },
      },
    }
  );
}

async function listInvoices(req, res, next) {
  try {
    await refreshOverdueStatuses();

    const search = (req.query.search || '').trim();
    const invoiceType = req.query.invoice_type || '';
    const status = req.query.status || '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (invoiceType) where.invoice_type = invoiceType;
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { invoice_number: { [Op.like]: `%${search}%` } },
        { vendor_invoice_number: { [Op.like]: `%${search}%` } },
        { '$client.client_name$': { [Op.like]: `%${search}%` } },
        { '$vendor.company_name$': { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await Invoice.findAndCountAll({
      where,
      include: [
        { model: Client, as: 'client', attributes: ['id', 'client_name', 'gst_number', 'state', 'state_code'] },
        { model: Vendor, as: 'vendor', attributes: ['id', 'company_name', 'gst_number', 'state', 'state_code'] },
      ],
      order: [['id', 'DESC']],
      limit,
      offset,
      subQuery: false,
    });

    res.json({
      success: true,
      data: rows,
      pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
    });
  } catch (err) {
    next(err);
  }
}

async function getInvoice(req, res, next) {
  try {
    await refreshOverdueStatuses();
    const [invoice, company] = await Promise.all([
      Invoice.findByPk(req.params.id, {
        include: [
          { model: Client, as: 'client' },
          { model: Vendor, as: 'vendor' },
          { model: ClientPO, as: 'clientPo', attributes: ['id', 'po_number', 'po_date'] },
          { model: VendorPO, as: 'vendorPo', attributes: ['id', 'po_number', 'po_date'] },
          { model: InvoiceItem, as: 'items', order: [['id', 'ASC']] },
          { model: Payment, as: 'payments', order: [['payment_date', 'DESC']] },
        ],
      }),
      CompanySetting.findOne(),
    ]);
    if (!invoice) throw new AppError('Invoice not found', 404);
    res.json({ success: true, data: { ...invoice.toJSON(), company } });
  } catch (err) {
    next(err);
  }
}

async function createInvoice(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';

    let party = null;
    if (data.invoice_type === 'sales') {
      if (!data.client_id) throw new AppError('Client is required for a Sales Invoice', 400);
      party = await Client.findByPk(data.client_id, { transaction: t });
      if (!party) throw new AppError('Client not found', 404);
    } else {
      if (!data.vendor_id) throw new AppError('Vendor is required for a Purchase Invoice', 400);
      party = await Vendor.findByPk(data.vendor_id, { transaction: t });
      if (!party) throw new AppError('Vendor not found', 404);
    }

    const placeState = data.place_of_supply_state || party.state;
    const placeCode = data.place_of_supply_code || party.state_code;
    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);

    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    const seqKey = data.invoice_type === 'sales' ? 'sales_invoice' : 'purchase_invoice';
    const prefix =
      data.invoice_type === 'sales'
        ? company?.sales_invoice_prefix
        : company?.purchase_invoice_prefix;
    const invoiceNumber = data.invoice_number || (await generateNextNumber(seqKey, t, prefix));

    const today = new Date().toISOString().slice(0, 10);
    const initialStatus = data.due_date < today ? 'overdue' : 'unpaid';

    const invoice = await Invoice.create(
      {
        invoice_type: data.invoice_type,
        invoice_number: invoiceNumber,
        vendor_invoice_number: data.vendor_invoice_number || null,
        client_id: data.invoice_type === 'sales' ? party.id : null,
        vendor_id: data.invoice_type === 'purchase' ? party.id : null,
        client_po_id: data.client_po_id || null,
        vendor_po_id: data.vendor_po_id || null,
        invoice_date: data.invoice_date,
        due_date: data.due_date,
        billing_address: data.billing_address,
        shipping_address: data.shipping_address,
        place_of_supply_state: placeState,
        place_of_supply_code: placeCode,
        tax_type: taxType,
        status: initialStatus,
        ...totals,
        paid_amount: '0.00',
        balance_due: totals.grand_total,
        amount_in_words: amountInWords,
        notes: data.notes,
        terms_conditions: data.terms_conditions ?? company?.invoice_terms ?? null,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await InvoiceItem.bulkCreate(
      items.map((item) => ({ ...item, invoice_id: invoice.id })),
      { transaction: t }
    );

    if (data.client_po_id) {
      await ClientPO.update({ status: 'invoiced' }, { where: { id: data.client_po_id }, transaction: t });
    }
    if (data.vendor_po_id) {
      await VendorPO.update({ status: 'invoiced' }, { where: { id: data.vendor_po_id }, transaction: t });
    }

    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'invoice',
        entityId: invoice.id,
        description: `Created ${data.invoice_type} invoice ${invoice.invoice_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const created = await Invoice.findByPk(invoice.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Vendor, as: 'vendor' },
        { model: InvoiceItem, as: 'items' },
      ],
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function createInvoiceFromClientPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const po = await ClientPO.findByPk(req.params.poId, {
      include: [{ model: ClientPOItem, as: 'items' }, { model: Client, as: 'client' }],
      transaction: t,
    });
    if (!po) throw new AppError('Client PO not found', 404);
    if (po.status === 'cancelled') throw new AppError('Cannot invoice a cancelled PO', 400);

    const company = await CompanySetting.findOne({ transaction: t });
    const invoiceNumber = await generateNextNumber('sales_invoice', t, company?.sales_invoice_prefix);

    const today = new Date().toISOString().slice(0, 10);
    const dueDate = req.body.due_date || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
    const invoiceDate = req.body.invoice_date || today;

    const invoice = await Invoice.create(
      {
        invoice_type: 'sales',
        invoice_number: invoiceNumber,
        client_id: po.client_id,
        client_po_id: po.id,
        invoice_date: invoiceDate,
        due_date: dueDate,
        billing_address: po.billing_address,
        shipping_address: po.shipping_address,
        place_of_supply_state: po.place_of_supply_state,
        place_of_supply_code: po.place_of_supply_code,
        tax_type: po.tax_type,
        status: dueDate < today ? 'overdue' : 'unpaid',
        subtotal: po.subtotal,
        discount_total: po.discount_total,
        taxable_amount: po.taxable_amount,
        cgst_total: po.cgst_total,
        sgst_total: po.sgst_total,
        igst_total: po.igst_total,
        total_gst: po.total_gst,
        grand_total: po.grand_total,
        paid_amount: '0.00',
        balance_due: po.grand_total,
        amount_in_words: po.amount_in_words,
        notes: po.notes,
        terms_conditions: company?.invoice_terms ?? po.terms_conditions,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await InvoiceItem.bulkCreate(
      po.items.map((i) => ({
        invoice_id: invoice.id,
        item_id: i.item_id,
        item_name: i.item_name,
        description: i.description,
        hsn_sac: i.hsn_sac,
        quantity: i.quantity,
        unit: i.unit,
        rate: i.rate,
        discount_percent: i.discount_percent,
        discount_amount: i.discount_amount,
        taxable_amount: i.taxable_amount,
        gst_rate: i.gst_rate,
        cgst_rate: i.cgst_rate,
        sgst_rate: i.sgst_rate,
        igst_rate: i.igst_rate,
        cgst_amount: i.cgst_amount,
        sgst_amount: i.sgst_amount,
        igst_amount: i.igst_amount,
        total_gst: i.total_gst,
        line_total: i.line_total,
      })),
      { transaction: t }
    );

    await po.update({ status: 'invoiced' }, { transaction: t });

    await logActivity(
      {
        userId: req.user.id,
        action: 'CONVERT_PO',
        entityType: 'invoice',
        entityId: invoice.id,
        description: `Generated Sales Invoice ${invoice.invoice_number} from Client PO ${po.po_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function createInvoiceFromVendorPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const po = await VendorPO.findByPk(req.params.poId, {
      include: [{ model: VendorPOItem, as: 'items' }, { model: Vendor, as: 'vendor' }],
      transaction: t,
    });
    if (!po) throw new AppError('Vendor PO not found', 404);
    if (po.status === 'cancelled') throw new AppError('Cannot invoice a cancelled PO', 400);

    const company = await CompanySetting.findOne({ transaction: t });
    const invoiceNumber = await generateNextNumber('purchase_invoice', t, company?.purchase_invoice_prefix);

    const today = new Date().toISOString().slice(0, 10);
    const dueDate = req.body.due_date || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);
    const invoiceDate = req.body.invoice_date || today;

    const invoice = await Invoice.create(
      {
        invoice_type: 'purchase',
        invoice_number: invoiceNumber,
        vendor_invoice_number: req.body.vendor_invoice_number || null,
        vendor_id: po.vendor_id,
        vendor_po_id: po.id,
        invoice_date: invoiceDate,
        due_date: dueDate,
        billing_address: po.billing_address,
        shipping_address: po.shipping_address,
        place_of_supply_state: po.place_of_supply_state,
        place_of_supply_code: po.place_of_supply_code,
        tax_type: po.tax_type,
        status: dueDate < today ? 'overdue' : 'unpaid',
        subtotal: po.subtotal,
        discount_total: po.discount_total,
        taxable_amount: po.taxable_amount,
        cgst_total: po.cgst_total,
        sgst_total: po.sgst_total,
        igst_total: po.igst_total,
        total_gst: po.total_gst,
        grand_total: po.grand_total,
        paid_amount: '0.00',
        balance_due: po.grand_total,
        amount_in_words: po.amount_in_words,
        notes: po.notes,
        terms_conditions: company?.invoice_terms ?? po.terms_conditions,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await InvoiceItem.bulkCreate(
      po.items.map((i) => ({
        invoice_id: invoice.id,
        item_id: i.item_id,
        item_name: i.item_name,
        description: i.description,
        hsn_sac: i.hsn_sac,
        quantity: i.quantity,
        unit: i.unit,
        rate: i.rate,
        discount_percent: i.discount_percent,
        discount_amount: i.discount_amount,
        taxable_amount: i.taxable_amount,
        gst_rate: i.gst_rate,
        cgst_rate: i.cgst_rate,
        sgst_rate: i.sgst_rate,
        igst_rate: i.igst_rate,
        cgst_amount: i.cgst_amount,
        sgst_amount: i.sgst_amount,
        igst_amount: i.igst_amount,
        total_gst: i.total_gst,
        line_total: i.line_total,
      })),
      { transaction: t }
    );

    await po.update({ status: 'invoiced' }, { transaction: t });

    await logActivity(
      {
        userId: req.user.id,
        action: 'CONVERT_PO',
        entityType: 'invoice',
        entityId: invoice.id,
        description: `Generated Purchase Invoice ${invoice.invoice_number} from Vendor PO ${po.po_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    res.status(201).json({ success: true, data: invoice });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateInvoice(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const invoice = await Invoice.findByPk(req.params.id, { transaction: t, lock: t.LOCK.UPDATE });
    if (!invoice) throw new AppError('Invoice not found', 404);

    const data = req.validatedBody;
    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';

    let party = null;
    if (invoice.invoice_type === 'sales') {
      party = await Client.findByPk(data.client_id || invoice.client_id, { transaction: t });
      if (!party) throw new AppError('Client not found', 404);
    } else {
      party = await Vendor.findByPk(data.vendor_id || invoice.vendor_id, { transaction: t });
      if (!party) throw new AppError('Vendor not found', 404);
    }

    const placeState = data.place_of_supply_state || party.state;
    const placeCode = data.place_of_supply_code || party.state_code;
    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);

    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    const paidDec = new Decimal(invoice.paid_amount || 0);
    const grandDec = new Decimal(totals.grand_total);
    if (grandDec.lt(paidDec)) {
      throw new AppError('Grand total cannot be less than already paid amount', 400);
    }

    const balanceDec = grandDec.sub(paidDec);
    const today = new Date().toISOString().slice(0, 10);
    let nextStatus = 'unpaid';
    if (balanceDec.eq(0)) nextStatus = 'paid';
    else if (paidDec.gt(0)) nextStatus = data.due_date < today ? 'overdue' : 'partially_paid';
    else nextStatus = data.due_date < today ? 'overdue' : 'unpaid';

    await invoice.update(
      {
        vendor_invoice_number: data.vendor_invoice_number ?? invoice.vendor_invoice_number,
        client_id: invoice.invoice_type === 'sales' ? party.id : null,
        vendor_id: invoice.invoice_type === 'purchase' ? party.id : null,
        invoice_date: data.invoice_date,
        due_date: data.due_date,
        billing_address: data.billing_address,
        shipping_address: data.shipping_address,
        place_of_supply_state: placeState,
        place_of_supply_code: placeCode,
        tax_type: taxType,
        status: nextStatus,
        ...totals,
        balance_due: toFixed2(balanceDec),
        amount_in_words: amountInWords,
        notes: data.notes,
        terms_conditions: data.terms_conditions,
      },
      { transaction: t }
    );

    await InvoiceItem.destroy({ where: { invoice_id: invoice.id }, transaction: t });
    await InvoiceItem.bulkCreate(
      items.map((item) => ({ ...item, invoice_id: invoice.id })),
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'UPDATE',
        entityType: 'invoice',
        entityId: invoice.id,
        description: `Updated invoice ${invoice.invoice_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const updated = await Invoice.findByPk(invoice.id, {
      include: [
        { model: Client, as: 'client' },
        { model: Vendor, as: 'vendor' },
        { model: InvoiceItem, as: 'items' },
      ],
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function deleteInvoice(req, res, next) {
  try {
    const invoice = await Invoice.findByPk(req.params.id, {
      include: [{ model: Payment, as: 'payments' }],
    });
    if (!invoice) throw new AppError('Invoice not found', 404);
    if (invoice.payments && invoice.payments.length > 0) {
      throw new AppError('Cannot delete an invoice that has recorded payments', 400);
    }
    await invoice.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'invoice',
      entityId: req.params.id,
      description: `Deleted invoice ${invoice.invoice_number}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Invoice deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listInvoices,
  getInvoice,
  createInvoice,
  createInvoiceFromClientPo,
  createInvoiceFromVendorPo,
  updateInvoice,
  deleteInvoice,
};
