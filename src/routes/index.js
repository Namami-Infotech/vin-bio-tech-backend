const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const env = require('../config/env');

const { authenticate } = require('../middleware/auth');
const { requirePermission } = require('../middleware/rbac');
const { validateBody } = require('../middleware/validate');
const schemas = require('../validators/schemas');

const authCtrl = require('../controllers/authController');
const userCtrl = require('../controllers/userController');
const vendorCtrl = require('../controllers/vendorController');
const clientCtrl = require('../controllers/clientController');
const itemCtrl = require('../controllers/itemController');
const clientPoCtrl = require('../controllers/clientPoController');
const vendorPoCtrl = require('../controllers/vendorPoController');
const invoiceCtrl = require('../controllers/invoiceController');
const paymentCtrl = require('../controllers/paymentController');
const settingsCtrl = require('../controllers/settingsController');
const dashboardCtrl = require('../controllers/dashboardController');
const pdfCtrl = require('../controllers/pdfController');

const router = express.Router();

// Configure multer for company logo uploads
const uploadPath = path.resolve(__dirname, '../../', env.uploadDir);
if (!fs.existsSync(uploadPath)) {
  fs.mkdirSync(uploadPath, { recursive: true });
}
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, uploadPath),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname).toLowerCase();
      cb(null, `logo-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (['image/png', 'image/jpeg', 'image/webp'].includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only PNG, JPEG, and WebP images are allowed'));
  },
});

// Health
router.get('/health', (req, res) => res.json({ success: true, status: 'ok', service: 'Vin World ERP API' }));

// Auth
router.post('/auth/login', validateBody(schemas.loginSchema), authCtrl.login);
router.get('/auth/me', authenticate, authCtrl.me);

// Dashboard
router.get('/dashboard', authenticate, requirePermission('dashboard:view'), dashboardCtrl.getDashboardStats);

// Users & Roles
router.get('/roles', authenticate, requirePermission('users:read'), userCtrl.listRoles);
router.get('/users', authenticate, requirePermission('users:read'), userCtrl.listUsers);
router.post('/users', authenticate, requirePermission('users:write'), validateBody(schemas.userCreateSchema), userCtrl.createUser);
router.put('/users/:id', authenticate, requirePermission('users:write'), validateBody(schemas.userUpdateSchema), userCtrl.updateUser);
router.delete('/users/:id', authenticate, requirePermission('users:write'), userCtrl.deleteUser);

// Vendors
router.get('/vendors', authenticate, requirePermission('vendors:read'), vendorCtrl.listVendors);
router.get('/vendors/:id', authenticate, requirePermission('vendors:read'), vendorCtrl.getVendor);
router.post('/vendors', authenticate, requirePermission('vendors:write'), validateBody(schemas.vendorSchema), vendorCtrl.createVendor);
router.put('/vendors/:id', authenticate, requirePermission('vendors:write'), validateBody(schemas.vendorSchema), vendorCtrl.updateVendor);
router.delete('/vendors/:id', authenticate, requirePermission('vendors:write'), vendorCtrl.deleteVendor);

// Clients
router.get('/clients', authenticate, requirePermission('clients:read'), clientCtrl.listClients);
router.get('/clients/:id', authenticate, requirePermission('clients:read'), clientCtrl.getClient);
router.post('/clients', authenticate, requirePermission('clients:write'), validateBody(schemas.clientSchema), clientCtrl.createClient);
router.put('/clients/:id', authenticate, requirePermission('clients:write'), validateBody(schemas.clientSchema), clientCtrl.updateClient);
router.delete('/clients/:id', authenticate, requirePermission('clients:write'), clientCtrl.deleteClient);

// Items / Products
router.get('/items', authenticate, requirePermission('items:read'), itemCtrl.listItems);
router.get('/items/:id', authenticate, requirePermission('items:read'), itemCtrl.getItem);
router.post('/items', authenticate, requirePermission('items:write'), validateBody(schemas.itemSchema), itemCtrl.createItem);
router.put('/items/:id', authenticate, requirePermission('items:write'), validateBody(schemas.itemSchema), itemCtrl.updateItem);
router.delete('/items/:id', authenticate, requirePermission('items:write'), itemCtrl.deleteItem);

// Client POs
router.get('/client-pos', authenticate, requirePermission('client_pos:read'), clientPoCtrl.listClientPos);
router.get('/client-pos/:id', authenticate, requirePermission('client_pos:read'), clientPoCtrl.getClientPo);
router.get('/client-pos/:id/pdf', authenticate, requirePermission('client_pos:read'), pdfCtrl.downloadClientPoPdf);
router.post('/client-pos', authenticate, requirePermission('client_pos:write'), validateBody(schemas.clientPoSchema), clientPoCtrl.createClientPo);
router.post('/client-pos/:id/duplicate', authenticate, requirePermission('client_pos:write'), clientPoCtrl.duplicateClientPo);
router.put('/client-pos/:id', authenticate, requirePermission('client_pos:write'), validateBody(schemas.clientPoSchema), clientPoCtrl.updateClientPo);
router.delete('/client-pos/:id', authenticate, requirePermission('client_pos:write'), clientPoCtrl.deleteClientPo);

// Vendor POs
router.get('/vendor-pos', authenticate, requirePermission('vendor_pos:read'), vendorPoCtrl.listVendorPos);
router.get('/vendor-pos/:id', authenticate, requirePermission('vendor_pos:read'), vendorPoCtrl.getVendorPo);
router.get('/vendor-pos/:id/pdf', authenticate, requirePermission('vendor_pos:read'), pdfCtrl.downloadVendorPoPdf);
router.post('/vendor-pos', authenticate, requirePermission('vendor_pos:write'), validateBody(schemas.vendorPoSchema), vendorPoCtrl.createVendorPo);
router.post('/vendor-pos/:id/duplicate', authenticate, requirePermission('vendor_pos:write'), vendorPoCtrl.duplicateVendorPo);
router.put('/vendor-pos/:id', authenticate, requirePermission('vendor_pos:write'), validateBody(schemas.vendorPoSchema), vendorPoCtrl.updateVendorPo);
router.delete('/vendor-pos/:id', authenticate, requirePermission('vendor_pos:write'), vendorPoCtrl.deleteVendorPo);

// Invoices (Sales & Purchase)
router.get('/invoices', authenticate, requirePermission('invoices:read'), invoiceCtrl.listInvoices);
router.get('/invoices/:id', authenticate, requirePermission('invoices:read'), invoiceCtrl.getInvoice);
router.get('/invoices/:id/pdf', authenticate, requirePermission('invoices:read'), pdfCtrl.downloadInvoicePdf);
router.post('/invoices', authenticate, requirePermission('invoices:write'), validateBody(schemas.invoiceSchema), invoiceCtrl.createInvoice);
router.post('/invoices/from-client-po/:poId', authenticate, requirePermission('invoices:write'), invoiceCtrl.createInvoiceFromClientPo);
router.post('/invoices/from-vendor-po/:poId', authenticate, requirePermission('invoices:write'), invoiceCtrl.createInvoiceFromVendorPo);
router.put('/invoices/:id', authenticate, requirePermission('invoices:write'), validateBody(schemas.invoiceSchema), invoiceCtrl.updateInvoice);
router.delete('/invoices/:id', authenticate, requirePermission('invoices:write'), invoiceCtrl.deleteInvoice);

// Payments
router.get('/payments', authenticate, requirePermission('payments:read'), paymentCtrl.listPayments);
router.post('/payments', authenticate, requirePermission('payments:write'), validateBody(schemas.paymentSchema), paymentCtrl.createPayment);
router.delete('/payments/:id', authenticate, requirePermission('payments:write'), paymentCtrl.deletePayment);

// Tax / GST Settings
router.get('/tax-rates', authenticate, requirePermission('tax_rates:read'), settingsCtrl.listTaxRates);
router.post('/tax-rates', authenticate, requirePermission('tax_rates:write'), validateBody(schemas.taxRateSchema), settingsCtrl.createTaxRate);
router.put('/tax-rates/:id', authenticate, requirePermission('tax_rates:write'), validateBody(schemas.taxRateSchema), settingsCtrl.updateTaxRate);
router.delete('/tax-rates/:id', authenticate, requirePermission('tax_rates:write'), settingsCtrl.deleteTaxRate);

// Company Settings & Sequences
router.get('/settings/branding', settingsCtrl.getCompanyBranding);
router.get('/settings/company', authenticate, requirePermission('settings:read'), settingsCtrl.getCompanySettings);
router.put('/settings/company', authenticate, requirePermission('settings:write'), validateBody(schemas.companySettingsSchema), settingsCtrl.updateCompanySettings);
router.post('/settings/logo', authenticate, requirePermission('settings:write'), upload.single('logo'), settingsCtrl.uploadLogo);
router.put('/settings/sequences/:id', authenticate, requirePermission('settings:write'), settingsCtrl.updateSequence);

module.exports = router;
