const { Op } = require('sequelize');
const { sequelize, Vendor, VendorPO, Invoice, CompanySetting } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../utils/logger');
const { generateNextNumber } = require('../utils/sequence');

async function listVendors(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (req.query.active === 'true') where.is_active = true;
    if (search) {
      where[Op.or] = [
        { vendor_code: { [Op.like]: `%${search}%` } },
        { company_name: { [Op.like]: `%${search}%` } },
        { gst_number: { [Op.like]: `%${search}%` } },
        { contact_person_name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phone: { [Op.like]: `%${search}%` } },
        { msme_number: { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await Vendor.findAndCountAll({
      where,
      order: [['id', 'DESC']],
      limit,
      offset,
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

async function getVendor(req, res, next) {
  try {
    const vendor = await Vendor.findByPk(req.params.id, {
      include: [
        { model: VendorPO, as: 'vendorPos', limit: 10, order: [['id', 'DESC']] },
        { model: Invoice, as: 'invoices', limit: 10, order: [['id', 'DESC']] },
      ],
    });
    if (!vendor) throw new AppError('Vendor not found', 404);
    res.json({ success: true, data: vendor });
  } catch (err) {
    next(err);
  }
}

async function createVendor(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const company = await CompanySetting.findOne({ transaction: t });
    const vendorCode = await generateNextNumber('vendor', t, company?.vendor_prefix);
    const vendor = await Vendor.create(
      { ...req.validatedBody, vendor_code: vendorCode },
      { transaction: t }
    );
    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'vendor',
        entityId: vendor.id,
        description: `Created vendor ${vendor.company_name} (${vendorCode})`,
        ipAddress: req.ip,
      },
      t
    );
    await t.commit();
    res.status(201).json({ success: true, data: vendor });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateVendor(req, res, next) {
  try {
    const vendor = await Vendor.findByPk(req.params.id);
    if (!vendor) throw new AppError('Vendor not found', 404);
    await vendor.update(req.validatedBody);
    await logActivity({
      userId: req.user.id,
      action: 'UPDATE',
      entityType: 'vendor',
      entityId: vendor.id,
      description: `Updated vendor ${vendor.company_name}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: vendor });
  } catch (err) {
    next(err);
  }
}

async function deleteVendor(req, res, next) {
  try {
    const vendor = await Vendor.findByPk(req.params.id);
    if (!vendor) throw new AppError('Vendor not found', 404);
    await vendor.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'vendor',
      entityId: req.params.id,
      description: `Deleted vendor ${vendor.company_name}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Vendor deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listVendors, getVendor, createVendor, updateVendor, deleteVendor };
