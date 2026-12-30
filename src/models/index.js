const { sequelize } = require('../config/db');
const { Role, User } = require('./authModels');
const { Vendor, Client, TaxRate, Item } = require('./masterModels');
const {
  ClientPO,
  ClientPOItem,
  VendorPO,
  VendorPOItem,
  Invoice,
  InvoiceItem,
  Payment,
} = require('./transactionModels');
const { CompanySetting, InvoiceSequence, ActivityLog } = require('./systemModels');

// Auth Associations
Role.hasMany(User, { foreignKey: 'role_id', as: 'users' });
User.belongsTo(Role, { foreignKey: 'role_id', as: 'role' });

// Master Associations
TaxRate.hasMany(Item, { foreignKey: 'tax_rate_id', as: 'items' });
Item.belongsTo(TaxRate, { foreignKey: 'tax_rate_id', as: 'taxRate' });

// Client PO Associations
Client.hasMany(ClientPO, { foreignKey: 'client_id', as: 'clientPos' });
ClientPO.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });
ClientPO.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
ClientPO.hasMany(ClientPOItem, { foreignKey: 'client_po_id', as: 'items', onDelete: 'CASCADE' });
ClientPOItem.belongsTo(ClientPO, { foreignKey: 'client_po_id', as: 'clientPo' });
ClientPOItem.belongsTo(Item, { foreignKey: 'item_id', as: 'item' });

// Vendor PO Associations
Vendor.hasMany(VendorPO, { foreignKey: 'vendor_id', as: 'vendorPos' });
VendorPO.belongsTo(Vendor, { foreignKey: 'vendor_id', as: 'vendor' });
VendorPO.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
VendorPO.hasMany(VendorPOItem, { foreignKey: 'vendor_po_id', as: 'items', onDelete: 'CASCADE' });
VendorPOItem.belongsTo(VendorPO, { foreignKey: 'vendor_po_id', as: 'vendorPo' });
VendorPOItem.belongsTo(Item, { foreignKey: 'item_id', as: 'item' });

// Invoice Associations
Client.hasMany(Invoice, { foreignKey: 'client_id', as: 'invoices' });
Invoice.belongsTo(Client, { foreignKey: 'client_id', as: 'client' });
Vendor.hasMany(Invoice, { foreignKey: 'vendor_id', as: 'invoices' });
Invoice.belongsTo(Vendor, { foreignKey: 'vendor_id', as: 'vendor' });
ClientPO.hasMany(Invoice, { foreignKey: 'client_po_id', as: 'invoices' });
Invoice.belongsTo(ClientPO, { foreignKey: 'client_po_id', as: 'clientPo' });
VendorPO.hasMany(Invoice, { foreignKey: 'vendor_po_id', as: 'invoices' });
Invoice.belongsTo(VendorPO, { foreignKey: 'vendor_po_id', as: 'vendorPo' });
Invoice.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

Invoice.hasMany(InvoiceItem, { foreignKey: 'invoice_id', as: 'items', onDelete: 'CASCADE' });
InvoiceItem.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });
InvoiceItem.belongsTo(Item, { foreignKey: 'item_id', as: 'item' });

// Payment Associations
Invoice.hasMany(Payment, { foreignKey: 'invoice_id', as: 'payments' });
Payment.belongsTo(Invoice, { foreignKey: 'invoice_id', as: 'invoice' });
Payment.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });

// Activity Log Associations
User.hasMany(ActivityLog, { foreignKey: 'user_id', as: 'activityLogs' });
ActivityLog.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

module.exports = {
  sequelize,
  Role,
  User,
  Vendor,
  Client,
  TaxRate,
  Item,
  ClientPO,
  ClientPOItem,
  VendorPO,
  VendorPOItem,
  Invoice,
  InvoiceItem,
  Payment,
  CompanySetting,
  InvoiceSequence,
  ActivityLog,
};
