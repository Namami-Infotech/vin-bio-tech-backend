const { Op } = require('sequelize');
const { sequelize, VendorPO, VendorPOItem, Vendor, CompanySetting } = require('../models');
const { determineTaxType, calculateDocumentTotals } = require('../utils/gst');
const { amountToIndianWords } = require('../utils/amountInWords');
const { generateNextNumber } = require('../utils/sequence');
const { logActivity } = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

async function listVendorPos(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const status = req.query.status || '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (status) where.status = status;
    if (search) {
      where[Op.or] = [
        { po_number: { [Op.like]: `%${search}%` } },
        { '$vendor.company_name$': { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await VendorPO.findAndCountAll({
      where,
      include: [{ model: Vendor, as: 'vendor', attributes: ['id', 'company_name', 'gst_number', 'state', 'state_code'] }],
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

async function getVendorPo(req, res, next) {
  try {
    const [po, company] = await Promise.all([
      VendorPO.findByPk(req.params.id, {
        include: [
          { model: Vendor, as: 'vendor' },
          { model: VendorPOItem, as: 'items', order: [['id', 'ASC']] },
        ],
      }),
      CompanySetting.findOne(),
    ]);
    if (!po) throw new AppError('Vendor PO not found', 404);
    res.json({ success: true, data: { ...po.toJSON(), company } });
  } catch (err) {
    next(err);
  }
}

async function createVendorPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const vendor = await Vendor.findByPk(data.vendor_id, { transaction: t });
    if (!vendor) throw new AppError('Vendor not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';
    const placeState = data.place_of_supply_state || vendor.state;
    const placeCode = data.place_of_supply_code || vendor.state_code;

    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);
    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    const poNumber = data.po_number || (await generateNextNumber('vendor_po', t, company?.vendor_po_prefix));

    const po = await VendorPO.create(
      {
        po_number: poNumber,
        vendor_id: vendor.id,
        po_date: data.po_date,
        expected_delivery_date: data.expected_delivery_date || null,
        billing_address: data.billing_address,
        shipping_address: data.shipping_address,
        place_of_supply_state: placeState,
        place_of_supply_code: placeCode,
        tax_type: taxType,
        status: data.status || 'issued',
        ...totals,
        amount_in_words: amountInWords,
        notes: data.notes,
        terms_conditions: data.terms_conditions ?? company?.po_terms ?? null,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await VendorPOItem.bulkCreate(
      items.map((item) => ({ ...item, vendor_po_id: po.id })),
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'vendor_po',
        entityId: po.id,
        description: `Created Vendor PO ${po.po_number} for ${vendor.company_name}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const created = await VendorPO.findByPk(po.id, {
      include: [
        { model: Vendor, as: 'vendor' },
        { model: VendorPOItem, as: 'items' },
      ],
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateVendorPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const po = await VendorPO.findByPk(req.params.id, { transaction: t });
    if (!po) throw new AppError('Vendor PO not found', 404);

    const data = req.validatedBody;
    const vendor = await Vendor.findByPk(data.vendor_id, { transaction: t });
    if (!vendor) throw new AppError('Vendor not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';
    const placeState = data.place_of_supply_state || vendor.state;
    const placeCode = data.place_of_supply_code || vendor.state_code;

    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);
    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    await po.update(
      {
        vendor_id: vendor.id,
        po_date: data.po_date,
        expected_delivery_date: data.expected_delivery_date || null,
        billing_address: data.billing_address,
        shipping_address: data.shipping_address,
        place_of_supply_state: placeState,
        place_of_supply_code: placeCode,
        tax_type: taxType,
        status: data.status || po.status,
        ...totals,
        amount_in_words: amountInWords,
        notes: data.notes,
        terms_conditions: data.terms_conditions,
      },
      { transaction: t }
    );

    await VendorPOItem.destroy({ where: { vendor_po_id: po.id }, transaction: t });
    await VendorPOItem.bulkCreate(
      items.map((item) => ({ ...item, vendor_po_id: po.id })),
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'UPDATE',
        entityType: 'vendor_po',
        entityId: po.id,
        description: `Updated Vendor PO ${po.po_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const updated = await VendorPO.findByPk(po.id, {
      include: [
        { model: Vendor, as: 'vendor' },
        { model: VendorPOItem, as: 'items' },
      ],
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function duplicateVendorPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const source = await VendorPO.findByPk(req.params.id, {
      include: [{ model: VendorPOItem, as: 'items' }],
      transaction: t,
    });
    if (!source) throw new AppError('Source Vendor PO not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const newPoNumber = await generateNextNumber('vendor_po', t, company?.vendor_po_prefix);
    const today = new Date().toISOString().slice(0, 10);

    const cloned = await VendorPO.create(
      {
        po_number: newPoNumber,
        vendor_id: source.vendor_id,
        po_date: today,
        expected_delivery_date: source.expected_delivery_date,
        billing_address: source.billing_address,
        shipping_address: source.shipping_address,
        place_of_supply_state: source.place_of_supply_state,
        place_of_supply_code: source.place_of_supply_code,
        tax_type: source.tax_type,
        status: 'draft',
        subtotal: source.subtotal,
        discount_total: source.discount_total,
        taxable_amount: source.taxable_amount,
        cgst_total: source.cgst_total,
        sgst_total: source.sgst_total,
        igst_total: source.igst_total,
        total_gst: source.total_gst,
        grand_total: source.grand_total,
        amount_in_words: source.amount_in_words,
        notes: source.notes,
        terms_conditions: source.terms_conditions,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await VendorPOItem.bulkCreate(
      source.items.map((i) => ({
        vendor_po_id: cloned.id,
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

    await logActivity(
      {
        userId: req.user.id,
        action: 'DUPLICATE',
        entityType: 'vendor_po',
        entityId: cloned.id,
        description: `Duplicated Vendor PO ${source.po_number} to ${cloned.po_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    res.status(201).json({ success: true, data: cloned });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function deleteVendorPo(req, res, next) {
  try {
    const po = await VendorPO.findByPk(req.params.id);
    if (!po) throw new AppError('Vendor PO not found', 404);
    if (po.status === 'invoiced') {
      throw new AppError('Cannot delete an invoiced PO', 400);
    }
    await po.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'vendor_po',
      entityId: req.params.id,
      description: `Deleted Vendor PO ${po.po_number}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Vendor PO deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listVendorPos,
  getVendorPo,
  createVendorPo,
  updateVendorPo,
  duplicateVendorPo,
  deleteVendorPo,
};
