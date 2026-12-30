const { Op } = require('sequelize');
const { sequelize, ClientPO, ClientPOItem, Client, CompanySetting } = require('../models');
const { determineTaxType, calculateDocumentTotals } = require('../utils/gst');
const { amountToIndianWords } = require('../utils/amountInWords');
const { generateNextNumber } = require('../utils/sequence');
const { logActivity } = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

async function listClientPos(req, res, next) {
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
        { '$client.client_name$': { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await ClientPO.findAndCountAll({
      where,
      include: [{ model: Client, as: 'client', attributes: ['id', 'client_name', 'gst_number', 'state', 'state_code'] }],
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

async function getClientPo(req, res, next) {
  try {
    const [po, company] = await Promise.all([
      ClientPO.findByPk(req.params.id, {
        include: [
          { model: Client, as: 'client' },
          { model: ClientPOItem, as: 'items', order: [['id', 'ASC']] },
        ],
      }),
      CompanySetting.findOne(),
    ]);
    if (!po) throw new AppError('Client PO not found', 404);
    res.json({ success: true, data: { ...po.toJSON(), company } });
  } catch (err) {
    next(err);
  }
}

async function createClientPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const client = await Client.findByPk(data.client_id, { transaction: t });
    if (!client) throw new AppError('Client not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';
    const placeState = data.place_of_supply_state || client.state;
    const placeCode = data.place_of_supply_code || client.state_code;

    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);
    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    const poNumber = data.po_number || (await generateNextNumber('client_po', t, company?.client_po_prefix));

    const po = await ClientPO.create(
      {
        po_number: poNumber,
        client_id: client.id,
        po_date: data.po_date,
        expected_delivery_date: data.expected_delivery_date || null,
        billing_address: data.billing_address,
        shipping_address: data.shipping_address,
        place_of_supply_state: placeState,
        place_of_supply_code: placeCode,
        tax_type: taxType,
        status: data.status || 'confirmed',
        ...totals,
        amount_in_words: amountInWords,
        notes: data.notes,
        terms_conditions: data.terms_conditions ?? company?.po_terms ?? null,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    await ClientPOItem.bulkCreate(
      items.map((item) => ({ ...item, client_po_id: po.id })),
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'client_po',
        entityId: po.id,
        description: `Created Client PO ${po.po_number} for ${client.client_name}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const created = await ClientPO.findByPk(po.id, {
      include: [
        { model: Client, as: 'client' },
        { model: ClientPOItem, as: 'items' },
      ],
    });
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateClientPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const po = await ClientPO.findByPk(req.params.id, { transaction: t });
    if (!po) throw new AppError('Client PO not found', 404);

    const data = req.validatedBody;
    const client = await Client.findByPk(data.client_id, { transaction: t });
    if (!client) throw new AppError('Client not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const companyStateCode = company?.state_code || '27';
    const placeState = data.place_of_supply_state || client.state;
    const placeCode = data.place_of_supply_code || client.state_code;

    const taxType = determineTaxType(companyStateCode, placeCode, data.tax_type);
    const { items, totals } = calculateDocumentTotals(data.items, taxType);
    const amountInWords = amountToIndianWords(totals.grand_total);

    await po.update(
      {
        client_id: client.id,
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

    await ClientPOItem.destroy({ where: { client_po_id: po.id }, transaction: t });
    await ClientPOItem.bulkCreate(
      items.map((item) => ({ ...item, client_po_id: po.id })),
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'UPDATE',
        entityType: 'client_po',
        entityId: po.id,
        description: `Updated Client PO ${po.po_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const updated = await ClientPO.findByPk(po.id, {
      include: [
        { model: Client, as: 'client' },
        { model: ClientPOItem, as: 'items' },
      ],
    });
    res.json({ success: true, data: updated });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function duplicateClientPo(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const source = await ClientPO.findByPk(req.params.id, {
      include: [{ model: ClientPOItem, as: 'items' }],
      transaction: t,
    });
    if (!source) throw new AppError('Source Client PO not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const newPoNumber = await generateNextNumber('client_po', t, company?.client_po_prefix);
    const today = new Date().toISOString().slice(0, 10);

    const cloned = await ClientPO.create(
      {
        po_number: newPoNumber,
        client_id: source.client_id,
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

    await ClientPOItem.bulkCreate(
      source.items.map((i) => ({
        client_po_id: cloned.id,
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
        entityType: 'client_po',
        entityId: cloned.id,
        description: `Duplicated Client PO ${source.po_number} to ${cloned.po_number}`,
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

async function deleteClientPo(req, res, next) {
  try {
    const po = await ClientPO.findByPk(req.params.id);
    if (!po) throw new AppError('Client PO not found', 404);
    if (po.status === 'invoiced') {
      throw new AppError('Cannot delete an invoiced PO', 400);
    }
    await po.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'client_po',
      entityId: req.params.id,
      description: `Deleted Client PO ${po.po_number}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Client PO deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  listClientPos,
  getClientPo,
  createClientPo,
  updateClientPo,
  duplicateClientPo,
  deleteClientPo,
};
