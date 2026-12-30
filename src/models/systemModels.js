const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const CompanySetting = sequelize.define(
  'CompanySetting',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    company_name: { type: DataTypes.STRING(180), allowNull: false },
    logo_url: { type: DataTypes.STRING(500), allowNull: true },
    gstin: { type: DataTypes.STRING(20), allowNull: true },
    pan: { type: DataTypes.STRING(15), allowNull: true },
    msme_number: { type: DataTypes.STRING(40), allowNull: true },
    registered_address: { type: DataTypes.TEXT, allowNull: false },
    city: { type: DataTypes.STRING(100), allowNull: true },
    state: { type: DataTypes.STRING(100), allowNull: false },
    state_code: { type: DataTypes.STRING(5), allowNull: false },
    pincode: { type: DataTypes.STRING(12), allowNull: true },
    phone: { type: DataTypes.STRING(25), allowNull: true },
    email: { type: DataTypes.STRING(150), allowNull: true },
    website: { type: DataTypes.STRING(200), allowNull: true },
    bank_name: { type: DataTypes.STRING(150), allowNull: true },
    bank_account_name: { type: DataTypes.STRING(150), allowNull: true },
    bank_account_number: { type: DataTypes.STRING(50), allowNull: true },
    bank_ifsc: { type: DataTypes.STRING(20), allowNull: true },
    bank_branch: { type: DataTypes.STRING(150), allowNull: true },
    sales_invoice_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-SI-' },
    purchase_invoice_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-PI-' },
    client_po_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-CPO-' },
    vendor_po_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-VPO-' },
    client_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-CL-' },
    vendor_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-VN-' },
    user_prefix: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'VW-USR-' },
    default_gst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '18.00' },
    invoice_terms: { type: DataTypes.TEXT, allowNull: true },
    po_terms: { type: DataTypes.TEXT, allowNull: true },
    pdf_primary_color: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '#0F2942' },
    pdf_accent_color: { type: DataTypes.STRING(20), allowNull: false, defaultValue: '#2563EB' },
    pdf_show_bank_details: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    pdf_show_signature: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    pdf_footer_text: {
      type: DataTypes.STRING(255),
      allowNull: true,
      defaultValue: 'This is a computer-generated document.',
    },
  },
  { tableName: 'company_settings' }
);

const InvoiceSequence = sequelize.define(
  'InvoiceSequence',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    sequence_key: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    prefix: { type: DataTypes.STRING(30), allowNull: false },
    next_number: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false, defaultValue: 1 },
    padding: { type: DataTypes.TINYINT.UNSIGNED, allowNull: false, defaultValue: 4 },
    fiscal_year: { type: DataTypes.STRING(15), allowNull: true },
  },
  { tableName: 'invoice_sequences' }
);

const ActivityLog = sequelize.define(
  'ActivityLog',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    action: { type: DataTypes.STRING(80), allowNull: false },
    entity_type: { type: DataTypes.STRING(80), allowNull: false },
    entity_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    description: { type: DataTypes.STRING(500), allowNull: false },
    metadata: { type: DataTypes.JSON, allowNull: true },
    ip_address: { type: DataTypes.STRING(45), allowNull: true },
  },
  { tableName: 'activity_logs' }
);

module.exports = { CompanySetting, InvoiceSequence, ActivityLog };
