const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { User, Role } = require('../models');
const { logActivity } = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

async function login(req, res, next) {
  try {
    const { email, password } = req.validatedBody;
    const user = await User.findOne({
      where: { email: email.toLowerCase() },
      include: [{ model: Role, as: 'role', attributes: ['id', 'name', 'permissions'] }],
    });

    if (!user || !user.is_active) {
      throw new AppError('Invalid email or password', 401);
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      throw new AppError('Invalid email or password', 401);
    }

    await user.update({ last_login_at: new Date() });

    const token = jwt.sign(
      { userId: user.id, role: user.role.name },
      env.jwt.secret,
      { expiresIn: env.jwt.expiresIn }
    );

    await logActivity({
      userId: user.id,
      action: 'LOGIN',
      entityType: 'user',
      entityId: user.id,
      description: `User ${user.email} signed in`,
      ipAddress: req.ip,
    });

    return res.json({
      success: true,
      data: {
        token,
        user: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
          phone: user.phone,
          role: user.role,
        },
      },
    });
  } catch (err) {
    next(err);
  }
}

async function me(req, res) {
  return res.json({
    success: true,
    data: req.user,
  });
}

module.exports = { login, me };
