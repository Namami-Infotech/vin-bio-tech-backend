const { Op } = require('sequelize');
const { Item, TaxRate } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../utils/logger');

async function listItems(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (req.query.active === 'true') where.is_active = true;
    if (req.query.item_type) where.item_type = req.query.item_type;
    if (search) {
      where[Op.or] = [
        { name: { [Op.like]: `%${search}%` } },
        { sku: { [Op.like]: `%${search}%` } },
        { hsn_sac: { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await Item.findAndCountAll({
      where,
      include: [{ model: TaxRate, as: 'taxRate', attributes: ['id', 'name', 'rate'] }],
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

async function getItem(req, res, next) {
  try {
    const item = await Item.findByPk(req.params.id, {
      include: [{ model: TaxRate, as: 'taxRate' }],
    });
    if (!item) throw new AppError('Item not found', 404);
    res.json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

async function createItem(req, res, next) {
  try {
    const item = await Item.create(req.validatedBody);
    await logActivity({
      userId: req.user.id,
      action: 'CREATE',
      entityType: 'item',
      entityId: item.id,
      description: `Created item ${item.sku} - ${item.name}`,
      ipAddress: req.ip,
    });
    res.status(201).json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

async function updateItem(req, res, next) {
  try {
    const item = await Item.findByPk(req.params.id);
    if (!item) throw new AppError('Item not found', 404);
    await item.update(req.validatedBody);
    await logActivity({
      userId: req.user.id,
      action: 'UPDATE',
      entityType: 'item',
      entityId: item.id,
      description: `Updated item ${item.sku} - ${item.name}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: item });
  } catch (err) {
    next(err);
  }
}

async function deleteItem(req, res, next) {
  try {
    const item = await Item.findByPk(req.params.id);
    if (!item) throw new AppError('Item not found', 404);
    await item.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'item',
      entityId: req.params.id,
      description: `Deleted item ${item.sku}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Item deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listItems, getItem, createItem, updateItem, deleteItem };
