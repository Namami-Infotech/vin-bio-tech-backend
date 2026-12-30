const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const Vendor = sequelize.define(
  'Vendor',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    vendor_code: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    company_name: { type: DataTypes.STRING(180), allowNull: false },
    gst_number: { type: DataTypes.STRING(20), allowNull: true, unique: true },
    pan_number: { type: DataTypes.STRING(15), allowNull: true },
    msme_number: { type: DataTypes.STRING(40), allowNull: true },
    address: { type: DataTypes.TEXT, allowNull: false },
    city: { type: DataTypes.STRING(100), allowNull: true },
    state: { type: DataTypes.STRING(100), allowNull: false },
    state_code: { type: DataTypes.STRING(5), allowNull: false },
    pincode: { type: DataTypes.STRING(12), allowNull: true },
    contact_person: { type: DataTypes.STRING(120), allowNull: true },
    contact_person_name: { type: DataTypes.STRING(120), allowNull: false },
    phone: { type: DataTypes.STRING(25), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
  },
  { tableName: 'vendors' }
);

const Client = sequelize.define(
  'Client',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    client_code: { type: DataTypes.STRING(40), allowNull: true, unique: true },
    client_name: { type: DataTypes.STRING(180), allowNull: false },
    email: { type: DataTypes.STRING(150), allowNull: false },
    phone_number: { type: DataTypes.STRING(25), allowNull: false },
    gst_number: { type: DataTypes.STRING(20), allowNull: true, unique: true },
    pan_number: { type: DataTypes.STRING(15), allowNull: true },
    billing_address: { type: DataTypes.TEXT, allowNull: false },
    shipping_address: { type: DataTypes.TEXT, allowNull: false },
    city: { type: DataTypes.STRING(100), allowNull: true },
    state: { type: DataTypes.STRING(100), allowNull: false },
    state_code: { type: DataTypes.STRING(5), allowNull: false },
    pincode: { type: DataTypes.STRING(12), allowNull: true },
    contact_person: { type: DataTypes.STRING(120), allowNull: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
  },
  { tableName: 'clients' }
);

const TaxRate = sequelize.define(
  'TaxRate',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    name: { type: DataTypes.STRING(80), allowNull: false, unique: true },
    rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    cgst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    sgst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    igst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
    description: { type: DataTypes.STRING(255), allowNull: true },
    is_default: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'tax_rates' }
);

const Item = sequelize.define(
  'Item',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    sku: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    name: { type: DataTypes.STRING(180), allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: true },
    item_type: { type: DataTypes.ENUM('product', 'service'), allowNull: false, defaultValue: 'product' },
    hsn_sac: { type: DataTypes.STRING(20), allowNull: false },
    unit: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NOS' },
    sale_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    purchase_price: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    tax_rate_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    gst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '18.00' },
    is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  },
  { tableName: 'items' }
);

module.exports = { Vendor, Client, TaxRate, Item };
