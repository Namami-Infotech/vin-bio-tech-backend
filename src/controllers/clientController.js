const { Op } = require('sequelize');
const { sequelize, Client, ClientPO, Invoice, CompanySetting } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../utils/logger');
const { generateNextNumber } = require('../utils/sequence');

async function listClients(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (req.query.active === 'true') where.is_active = true;
    if (search) {
      where[Op.or] = [
        { client_code: { [Op.like]: `%${search}%` } },
        { client_name: { [Op.like]: `%${search}%` } },
        { gst_number: { [Op.like]: `%${search}%` } },
        { contact_person: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
        { phone_number: { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await Client.findAndCountAll({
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

async function getClient(req, res, next) {
  try {
    const client = await Client.findByPk(req.params.id, {
      include: [
        { model: ClientPO, as: 'clientPos', limit: 10, order: [['id', 'DESC']] },
        { model: Invoice, as: 'invoices', limit: 10, order: [['id', 'DESC']] },
      ],
    });
    if (!client) throw new AppError('Client not found', 404);
    res.json({ success: true, data: client });
  } catch (err) {
    next(err);
  }
}

async function createClient(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const company = await CompanySetting.findOne({ transaction: t });
    const clientCode = await generateNextNumber('client', t, company?.client_prefix);
    const client = await Client.create(
      { ...req.validatedBody, client_code: clientCode },
      { transaction: t }
    );
    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'client',
        entityId: client.id,
        description: `Created client ${client.client_name} (${clientCode})`,
        ipAddress: req.ip,
      },
      t
    );
    await t.commit();
    res.status(201).json({ success: true, data: client });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateClient(req, res, next) {
  try {
    const client = await Client.findByPk(req.params.id);
    if (!client) throw new AppError('Client not found', 404);
    await client.update(req.validatedBody);
    await logActivity({
      userId: req.user.id,
      action: 'UPDATE',
      entityType: 'client',
      entityId: client.id,
      description: `Updated client ${client.client_name}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, data: client });
  } catch (err) {
    next(err);
  }
}

async function deleteClient(req, res, next) {
  try {
    const client = await Client.findByPk(req.params.id);
    if (!client) throw new AppError('Client not found', 404);
    await client.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'client',
      entityId: req.params.id,
      description: `Deleted client ${client.client_name}`,
      ipAddress: req.ip,
    });
    res.json({ success: true, message: 'Client deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listClients, getClient, createClient, updateClient, deleteClient };
