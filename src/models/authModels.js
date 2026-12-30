const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Role = sequelize.define(
  'Role',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    description: { type: DataTypes.STRING(255), allowNull: true },
    permissions: { type: DataTypes.JSON, allowNull: false, defaultValue: [] },
    is_system: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  },
  { tableName: 'roles' }
);

const User = sequelize.define(
  'User',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_code: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    role_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    full_name: { type: DataTypes.STRING(120), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false, unique: true },
    phone: { type: DataTypes.STRING(25), allowNull: true },
    password_hash: { type: DataTypes.STRING(255), allowNull: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    last_login_at: { type: DataTypes.DATE, allowNull: true },
  },
  { tableName: 'users' }
);

module.exports = { Role, User };
