const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/db');

const lineItemFields = {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  item_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  item_name: { type: DataTypes.STRING(180), allowNull: false },
  description: { type: DataTypes.TEXT, allowNull: true },
  hsn_sac: { type: DataTypes.STRING(20), allowNull: false },
  quantity: { type: DataTypes.DECIMAL(12, 3), allowNull: false },
  unit: { type: DataTypes.STRING(30), allowNull: false, defaultValue: 'NOS' },
  rate: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  discount_percent: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '0.00' },
  discount_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  taxable_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
  gst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false },
  cgst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '0.00' },
  sgst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '0.00' },
  igst_rate: { type: DataTypes.DECIMAL(5, 2), allowNull: false, defaultValue: '0.00' },
  cgst_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  sgst_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  igst_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  total_gst: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  line_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
};

const poHeaderFields = {
  id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
  po_number: { type: DataTypes.STRING(60), allowNull: false, unique: true },
  po_date: { type: DataTypes.DATEONLY, allowNull: false },
  expected_delivery_date: { type: DataTypes.DATEONLY, allowNull: true },
  billing_address: { type: DataTypes.TEXT, allowNull: false },
  shipping_address: { type: DataTypes.TEXT, allowNull: false },
  place_of_supply_state: { type: DataTypes.STRING(100), allowNull: false },
  place_of_supply_code: { type: DataTypes.STRING(5), allowNull: false },
  tax_type: { type: DataTypes.ENUM('CGST_SGST', 'IGST'), allowNull: false },
  subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  discount_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  taxable_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  cgst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  sgst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  igst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  total_gst: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  grand_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
  amount_in_words: { type: DataTypes.STRING(500), allowNull: false },
  notes: { type: DataTypes.TEXT, allowNull: true },
  terms_conditions: { type: DataTypes.TEXT, allowNull: true },
  created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
};

const ClientPO = sequelize.define(
  'ClientPO',
  {
    ...poHeaderFields,
    client_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    status: {
      type: DataTypes.ENUM('draft', 'confirmed', 'invoiced', 'cancelled'),
      allowNull: false,
      defaultValue: 'confirmed',
    },
  },
  { tableName: 'client_pos' }
);

const ClientPOItem = sequelize.define(
  'ClientPOItem',
  {
    ...lineItemFields,
    client_po_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  },
  { tableName: 'client_po_items' }
);

const VendorPO = sequelize.define(
  'VendorPO',
  {
    ...poHeaderFields,
    vendor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    status: {
      type: DataTypes.ENUM('draft', 'issued', 'received', 'invoiced', 'cancelled'),
      allowNull: false,
      defaultValue: 'issued',
    },
  },
  { tableName: 'vendor_pos' }
);

const VendorPOItem = sequelize.define(
  'VendorPOItem',
  {
    ...lineItemFields,
    vendor_po_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  },
  { tableName: 'vendor_po_items' }
);

const Invoice = sequelize.define(
  'Invoice',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    invoice_type: { type: DataTypes.ENUM('sales', 'purchase'), allowNull: false },
    invoice_number: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    vendor_invoice_number: { type: DataTypes.STRING(80), allowNull: true },
    client_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    vendor_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    client_po_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    vendor_po_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
    invoice_date: { type: DataTypes.DATEONLY, allowNull: false },
    due_date: { type: DataTypes.DATEONLY, allowNull: false },
    billing_address: { type: DataTypes.TEXT, allowNull: false },
    shipping_address: { type: DataTypes.TEXT, allowNull: false },
    place_of_supply_state: { type: DataTypes.STRING(100), allowNull: false },
    place_of_supply_code: { type: DataTypes.STRING(5), allowNull: false },
    tax_type: { type: DataTypes.ENUM('CGST_SGST', 'IGST'), allowNull: false },
    status: {
      type: DataTypes.ENUM('unpaid', 'partially_paid', 'paid', 'overdue', 'cancelled'),
      allowNull: false,
      defaultValue: 'unpaid',
    },
    subtotal: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    discount_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    taxable_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    cgst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    sgst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    igst_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    total_gst: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    grand_total: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    paid_amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    balance_due: { type: DataTypes.DECIMAL(14, 2), allowNull: false, defaultValue: '0.00' },
    amount_in_words: { type: DataTypes.STRING(500), allowNull: false },
    notes: { type: DataTypes.TEXT, allowNull: true },
    terms_conditions: { type: DataTypes.TEXT, allowNull: true },
    created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  },
  { tableName: 'invoices' }
);

const InvoiceItem = sequelize.define(
  'InvoiceItem',
  {
    ...lineItemFields,
    invoice_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
  },
  { tableName: 'invoice_items' }
);

const Payment = sequelize.define(
  'Payment',
  {
    id: { type: DataTypes.INTEGER.UNSIGNED, autoIncrement: true, primaryKey: true },
    payment_number: { type: DataTypes.STRING(60), allowNull: false, unique: true },
    invoice_id: { type: DataTypes.INTEGER.UNSIGNED, allowNull: false },
    payment_type: { type: DataTypes.ENUM('received', 'paid'), allowNull: false },
    payment_date: { type: DataTypes.DATEONLY, allowNull: false },
    amount: { type: DataTypes.DECIMAL(14, 2), allowNull: false },
    payment_method: {
      type: DataTypes.ENUM('bank_transfer', 'upi', 'cheque', 'cash', 'card', 'other'),
      allowNull: false,
      defaultValue: 'bank_transfer',
    },
    reference_number: { type: DataTypes.STRING(100), allowNull: true },
    notes: { type: DataTypes.TEXT, allowNull: true },
    created_by: { type: DataTypes.INTEGER.UNSIGNED, allowNull: true },
  },
  { tableName: 'payments' }
);

module.exports = {
  ClientPO,
  ClientPOItem,
  VendorPO,
  VendorPOItem,
  Invoice,
  InvoiceItem,
  Payment,
};
