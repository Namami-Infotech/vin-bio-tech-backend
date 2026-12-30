const bcrypt = require('bcryptjs');
const {
  sequelize,
  Role,
  User,
  TaxRate,
  CompanySetting,
  InvoiceSequence,
} = require('../models');

const DEFAULT_ROLES = [
  {
    name: 'Admin',
    description: 'Full system access across all modules and settings',
    permissions: ['*'],
    is_system: true,
  },
  {
    name: 'Accountant',
    description: 'Manage invoices, POs, payments, vendors, clients, and items',
    permissions: [
      'dashboard:view',
      'vendors:read', 'vendors:write',
      'clients:read', 'clients:write',
      'items:read', 'items:write',
      'client_pos:read', 'client_pos:write',
      'vendor_pos:read', 'vendor_pos:write',
      'invoices:read', 'invoices:write',
      'payments:read', 'payments:write',
      'tax_rates:read',
      'settings:read',
    ],
    is_system: true,
  },
  {
    name: 'Manager',
    description: 'Manage POs, vendors, clients, items, and view financial reports',
    permissions: [
      'dashboard:view',
      'vendors:read', 'vendors:write',
      'clients:read', 'clients:write',
      'items:read', 'items:write',
      'client_pos:read', 'client_pos:write',
      'vendor_pos:read', 'vendor_pos:write',
      'invoices:read',
      'payments:read',
      'tax_rates:read',
    ],
    is_system: true,
  },
  {
    name: 'Viewer',
    description: 'Read-only access to operational modules',
    permissions: [
      'dashboard:view',
      'vendors:read',
      'clients:read',
      'items:read',
      'client_pos:read',
      'vendor_pos:read',
      'invoices:read',
      'payments:read',
      'tax_rates:read',
    ],
    is_system: true,
  },
];

const DEFAULT_TAX_RATES = [
  { name: 'GST 0% (Exempt)', rate: '0.00', cgst_rate: '0.00', sgst_rate: '0.00', igst_rate: '0.00', description: 'Zero-rated / Exempt goods & services', is_default: false },
  { name: 'GST 5%', rate: '5.00', cgst_rate: '2.50', sgst_rate: '2.50', igst_rate: '5.00', description: '5% GST slab (2.5% CGST + 2.5% SGST)', is_default: false },
  { name: 'GST 12%', rate: '12.00', cgst_rate: '6.00', sgst_rate: '6.00', igst_rate: '12.00', description: '12% GST slab (6% CGST + 6% SGST)', is_default: false },
  { name: 'GST 18%', rate: '18.00', cgst_rate: '9.00', sgst_rate: '9.00', igst_rate: '18.00', description: 'Standard 18% GST slab (9% CGST + 9% SGST)', is_default: true },
  { name: 'GST 28%', rate: '28.00', cgst_rate: '14.00', sgst_rate: '14.00', igst_rate: '28.00', description: '28% GST slab (14% CGST + 14% SGST)', is_default: false },
];

const DEFAULT_SEQUENCES = [
  { sequence_key: 'client_po', prefix: 'VW-CPO-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'vendor_po', prefix: 'VW-VPO-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'sales_invoice', prefix: 'VW-SI-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'purchase_invoice', prefix: 'VW-PI-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'payment', prefix: 'VW-PAY-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'client', prefix: 'VW-CL-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'vendor', prefix: 'VW-VN-', next_number: 1, padding: 4, fiscal_year: '2026-27' },
  { sequence_key: 'user', prefix: 'VW-USR-', next_number: 2, padding: 4, fiscal_year: '2026-27' },
];

async function runSeeders({ skipSync = false } = {}) {
  if (!skipSync) {
    await sequelize.authenticate();
    console.log('Database connected. Syncing tables...');

    // Create any missing tables without dropping existing data
    await sequelize.sync();
    console.log('All tables synced successfully.');
  }

  for (const roleData of DEFAULT_ROLES) {
    await Role.findOrCreate({
      where: { name: roleData.name },
      defaults: roleData,
    });
  }

  const adminRole = await Role.findOne({ where: { name: 'Admin' } });
  const existingAdmin = await User.findOne({ where: { email: 'admin@vinworld.com' } });
  if (!existingAdmin && adminRole) {
    const passwordHash = await bcrypt.hash('Admin@123456', 12);
    await User.create({
      user_code: 'VW-USR-0001',
      role_id: adminRole.id,
      full_name: 'Vin World Administrator',
      email: 'admin@vinworld.com',
      phone: '+91 9876543210',
      password_hash: passwordHash,
      is_active: true,
    });
  }

  for (const taxData of DEFAULT_TAX_RATES) {
    await TaxRate.findOrCreate({
      where: { name: taxData.name },
      defaults: taxData,
    });
  }

  const existingCompany = await CompanySetting.findOne();
  if (!existingCompany) {
    await CompanySetting.create({
      company_name: 'Vin World Enterprises Pvt. Ltd.',
      gstin: '27AAACV1234F1Z5',
      pan: 'AAACV1234F',
      msme_number: 'UDYAM-MH-01-0012345',
      registered_address: '402, Trade Center, Bandra Kurla Complex',
      city: 'Mumbai',
      state: 'Maharashtra',
      state_code: '27',
      pincode: '400051',
      phone: '+91 22 4000 5000',
      email: 'billing@vinworld.com',
      website: 'https://www.vinworld.com',
      bank_name: 'HDFC Bank',
      bank_account_name: 'Vin World Enterprises Pvt. Ltd.',
      bank_account_number: '50200012345678',
      bank_ifsc: 'HDFC0000060',
      bank_branch: 'BKC Mumbai',
      sales_invoice_prefix: 'VW-SI-',
      purchase_invoice_prefix: 'VW-PI-',
      client_po_prefix: 'VW-CPO-',
      vendor_po_prefix: 'VW-VPO-',
      client_prefix: 'VW-CL-',
      vendor_prefix: 'VW-VN-',
      user_prefix: 'VW-USR-',
      default_gst_rate: '18.00',
      invoice_terms: '1. Payment is due within the specified due date.\n2. Interest @ 18% p.a. will be charged on overdue invoices.\n3. Subject to Mumbai jurisdiction only.',
      po_terms: '1. Please quote PO Number on all invoices and delivery challans.\n2. Goods must match specified quality and HSN/SAC codes.\n3. Delivery must be completed on or before the expected delivery date.',
    });
  }

  for (const seq of DEFAULT_SEQUENCES) {
    await InvoiceSequence.findOrCreate({
      where: { sequence_key: seq.sequence_key },
      defaults: seq,
    });
  }

  console.log('Database seeding completed successfully.');
}

if (require.main === module) {
  runSeeders()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}

module.exports = { runSeeders };
