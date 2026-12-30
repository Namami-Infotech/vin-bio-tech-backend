const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize, User, Role, CompanySetting } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../utils/logger');
const { generateNextNumber } = require('../utils/sequence');

async function listUsers(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (search) {
      where[Op.or] = [
        { user_code: { [Op.like]: `%${search}%` } },
        { full_name: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await User.findAndCountAll({
      where,
      attributes: { exclude: ['password_hash'] },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }],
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

async function listRoles(req, res, next) {
  try {
    const roles = await Role.findAll({ order: [['id', 'ASC']] });
    res.json({ success: true, data: roles });
  } catch (err) {
    next(err);
  }
}

async function createUser(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const role = await Role.findByPk(data.role_id, { transaction: t });
    if (!role) throw new AppError('Selected role not found', 404);

    const company = await CompanySetting.findOne({ transaction: t });
    const userCode = await generateNextNumber('user', t, company?.user_prefix);

    const password_hash = await bcrypt.hash(data.password, 12);
    const user = await User.create(
      {
        user_code: userCode,
        full_name: data.full_name,
        email: data.email.toLowerCase(),
        phone: data.phone,
        password_hash,
        role_id: data.role_id,
        is_active: data.is_active,
      },
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'user',
        entityId: user.id,
        description: `Created user ${user.email} (${userCode}) with role ${role.name}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();

    const created = await User.findByPk(user.id, {
      attributes: { exclude: ['password_hash'] },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }],
    });

    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateUser(req, res, next) {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) throw new AppError('User not found', 404);

    const data = req.validatedBody;
    const updates = {};
    if (data.full_name !== undefined) updates.full_name = data.full_name;
    if (data.email !== undefined) updates.email = data.email.toLowerCase();
    if (data.phone !== undefined) updates.phone = data.phone;
    if (data.role_id !== undefined) {
      const role = await Role.findByPk(data.role_id);
      if (!role) throw new AppError('Role not found', 404);
      updates.role_id = data.role_id;
    }
    if (data.is_active !== undefined) updates.is_active = data.is_active;
    if (data.password && data.password.length >= 6) {
      updates.password_hash = await bcrypt.hash(data.password, 12);
    }

    await user.update(updates);

    const updated = await User.findByPk(user.id, {
      attributes: { exclude: ['password_hash'] },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }],
    });

    await logActivity({
      userId: req.user.id,
      action: 'UPDATE',
      entityType: 'user',
      entityId: user.id,
      description: `Updated user ${user.email}`,
      ipAddress: req.ip,
    });

    res.json({ success: true, data: updated });
  } catch (err) {
    next(err);
  }
}

async function deleteUser(req, res, next) {
  try {
    if (Number(req.params.id) === req.user.id) {
      throw new AppError('You cannot delete your own active account', 400);
    }
    const user = await User.findByPk(req.params.id);
    if (!user) throw new AppError('User not found', 404);

    await user.destroy();
    await logActivity({
      userId: req.user.id,
      action: 'DELETE',
      entityType: 'user',
      entityId: req.params.id,
      description: `Deleted user ${user.email}`,
      ipAddress: req.ip,
    });

    res.json({ success: true, message: 'User deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = { listUsers, listRoles, createUser, updateUser, deleteUser };
