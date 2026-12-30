const { z } = require('zod');

const optionalStr = z.string().trim().optional().nullable().transform((v) => (v === '' ? null : v ?? null));
const gstRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const optionalGst = z
  .string()
  .trim()
  .toUpperCase()
  .optional()
  .nullable()
  .transform((v) => (v === '' ? null : v ?? null))
  .refine((v) => !v || gstRegex.test(v), {
    message: 'Invalid GSTIN format (expected 15-character Indian GSTIN, e.g. 27AAACV1234F1Z5)',
  });

function validateGstMatchesStateCode(data, ctx) {
  if (!data.gst_number || !data.state_code) return;
  const gstStateCode = String(data.gst_number).slice(0, 2);
  const expectedStateCode = String(data.state_code).trim().padStart(2, '0');
  if (gstStateCode !== expectedStateCode) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['gst_number'],
      message: `GSTIN state code (${gstStateCode}) does not match selected state code (${expectedStateCode})`,
    });
  }
}

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

const userCreateSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(120),
  email: z.string().trim().email('Valid email is required'),
  phone: optionalStr,
  password: z.string().min(6, 'Password must be at least 6 characters'),
  role_id: z.coerce.number().int().positive('Role is required'),
  is_active: z.boolean().optional().default(true),
});

const userUpdateSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  email: z.string().trim().email().optional(),
  phone: optionalStr,
  password: z.string().min(6).optional().or(z.literal('')),
  role_id: z.coerce.number().int().positive().optional(),
  is_active: z.boolean().optional(),
});

const vendorSchema = z.object({
  company_name: z.string().trim().min(2, 'Company name is required').max(180),
  gst_number: optionalGst,
  pan_number: optionalStr,
  msme_number: optionalStr,
  address: z.string().trim().min(3, 'Address is required'),
  city: optionalStr,
  state: z.string().trim().optional().nullable().transform((v) => v || 'Maharashtra'),
  state_code: z.string().trim().optional().nullable().transform((v) => v || '27'),
  pincode: optionalStr,
  contact_person: optionalStr,
  contact_person_name: z.string().trim().min(2, 'Contact person name is required').max(120),
  phone: z.string().trim().min(6, 'Phone is required').max(25),
  email: z.string().trim().email('Valid email is required'),
  is_active: z.boolean().optional().default(true),
  notes: optionalStr,
}).superRefine(validateGstMatchesStateCode);

const clientSchema = z.object({
  client_name: z.string().trim().min(2, 'Client name is required').max(180),
  email: z.string().trim().email('Valid email is required'),
  phone_number: z.string().trim().min(6, 'Phone number is required').max(25),
  gst_number: optionalGst,
  pan_number: optionalStr,
  billing_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  shipping_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  city: optionalStr,
  state: z.string().trim().optional().nullable().transform((v) => v || 'Maharashtra'),
  state_code: z.string().trim().optional().nullable().transform((v) => v || '27'),
  pincode: optionalStr,
  contact_person: z.string().trim().min(2, 'Contact person is required').max(120),
  is_active: z.boolean().optional().default(true),
  notes: optionalStr,
}).superRefine(validateGstMatchesStateCode);

const itemSchema = z.object({
  sku: z.string().trim().min(1, 'SKU is required').max(60),
  name: z.string().trim().min(2, 'Item name is required').max(180),
  description: optionalStr,
  item_type: z.enum(['product', 'service']).default('product'),
  hsn_sac: z.string().trim().min(2, 'HSN/SAC code is required').max(20),
  unit: z.string().trim().min(1, 'Unit is required').max(30).default('NOS'),
  sale_price: z.coerce.number().min(0, 'Sale price must be >= 0'),
  purchase_price: z.coerce.number().min(0, 'Purchase price must be >= 0'),
  tax_rate_id: z.coerce.number().int().positive().optional().nullable(),
  gst_rate: z.coerce.number().min(0).max(100).default(18),
  is_active: z.boolean().optional().default(true),
});

const taxRateSchema = z.object({
  name: z.string().trim().min(2, 'Tax name is required').max(80),
  rate: z.coerce.number().min(0).max(100),
  description: optionalStr,
  is_default: z.boolean().optional().default(false),
  is_active: z.boolean().optional().default(true),
});

const lineItemInputSchema = z.object({
  item_id: z.coerce.number().int().positive().optional().nullable(),
  item_name: z.string().trim().min(1, 'Item name is required').max(180),
  description: optionalStr,
  hsn_sac: z.string().trim().min(1, 'HSN/SAC is required').max(20),
  quantity: z.coerce.number().positive('Quantity must be > 0'),
  unit: z.string().trim().min(1).max(30).default('NOS'),
  rate: z.coerce.number().min(0, 'Rate must be >= 0'),
  discount_percent: z.coerce.number().min(0).max(100).default(0),
  gst_rate: z.coerce.number().min(0).max(100),
});

const clientPoSchema = z.object({
  client_id: z.coerce.number().int().positive('Client is required'),
  po_number: optionalStr,
  po_date: z.string().min(10, 'PO date is required'),
  expected_delivery_date: optionalStr,
  billing_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  shipping_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  place_of_supply_state: z.string().trim().min(2).max(100).optional(),
  place_of_supply_code: z.string().trim().min(1).max(5).optional(),
  tax_type: z.enum(['CGST_SGST', 'IGST']).optional(),
  status: z.enum(['draft', 'confirmed', 'invoiced', 'cancelled']).optional(),
  notes: optionalStr,
  terms_conditions: optionalStr,
  items: z.array(lineItemInputSchema).min(1, 'At least one item is required'),
});

const vendorPoSchema = z.object({
  vendor_id: z.coerce.number().int().positive('Vendor is required'),
  po_number: optionalStr,
  po_date: z.string().min(10, 'PO date is required'),
  expected_delivery_date: optionalStr,
  billing_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  shipping_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  place_of_supply_state: z.string().trim().min(2).max(100).optional(),
  place_of_supply_code: z.string().trim().min(1).max(5).optional(),
  tax_type: z.enum(['CGST_SGST', 'IGST']).optional(),
  status: z.enum(['draft', 'issued', 'received', 'invoiced', 'cancelled']).optional(),
  notes: optionalStr,
  terms_conditions: optionalStr,
  items: z.array(lineItemInputSchema).min(1, 'At least one item is required'),
});

const invoiceSchema = z.object({
  invoice_type: z.enum(['sales', 'purchase']),
  invoice_number: optionalStr,
  vendor_invoice_number: optionalStr,
  client_id: z.coerce.number().int().positive().optional().nullable(),
  vendor_id: z.coerce.number().int().positive().optional().nullable(),
  client_po_id: z.coerce.number().int().positive().optional().nullable(),
  vendor_po_id: z.coerce.number().int().positive().optional().nullable(),
  invoice_date: z.string().min(10, 'Invoice date is required'),
  due_date: z.string().min(10, 'Due date is required'),
  billing_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  shipping_address: z.string().trim().optional().nullable().transform((v) => v ?? ''),
  place_of_supply_state: z.string().trim().min(2).max(100).optional(),
  place_of_supply_code: z.string().trim().min(1).max(5).optional(),
  tax_type: z.enum(['CGST_SGST', 'IGST']).optional(),
  notes: optionalStr,
  terms_conditions: optionalStr,
  items: z.array(lineItemInputSchema).min(1, 'At least one item is required'),
});

const paymentSchema = z.object({
  invoice_id: z.coerce.number().int().positive('Invoice is required'),
  payment_date: z.string().min(10, 'Payment date is required'),
  amount: z.coerce.number().positive('Payment amount must be > 0'),
  payment_method: z.enum(['bank_transfer', 'upi', 'cheque', 'cash', 'card', 'other']).default('bank_transfer'),
  reference_number: optionalStr,
  notes: optionalStr,
});

const companySettingsSchema = z.object({
  company_name: z.string().trim().min(2).max(180),
  logo_url: optionalStr,
  gstin: optionalGst,
  pan: optionalStr,
  msme_number: optionalStr,
  registered_address: z.string().trim().min(3),
  city: optionalStr,
  state: z.string().trim().min(2).max(100),
  state_code: z.string().trim().min(1).max(5),
  pincode: optionalStr,
  phone: optionalStr,
  email: optionalStr,
  website: optionalStr,
  bank_name: optionalStr,
  bank_account_name: optionalStr,
  bank_account_number: optionalStr,
  bank_ifsc: optionalStr,
  bank_branch: optionalStr,
  sales_invoice_prefix: z.string().trim().min(1).max(30),
  purchase_invoice_prefix: z.string().trim().min(1).max(30),
  client_po_prefix: z.string().trim().min(1).max(30),
  vendor_po_prefix: z.string().trim().min(1).max(30),
  client_prefix: z.string().trim().min(1).max(30).optional().default('VW-CL-'),
  vendor_prefix: z.string().trim().min(1).max(30).optional().default('VW-VN-'),
  user_prefix: z.string().trim().min(1).max(30).optional().default('VW-USR-'),
  default_gst_rate: z.coerce.number().min(0).max(100),
  invoice_terms: optionalStr,
  po_terms: optionalStr,
  pdf_primary_color: z.string().trim().max(20).optional().default('#0F2942'),
  pdf_accent_color: z.string().trim().max(20).optional().default('#2563EB'),
  pdf_show_bank_details: z.boolean().optional().default(true),
  pdf_show_signature: z.boolean().optional().default(true),
  pdf_footer_text: optionalStr,
});

module.exports = {
  loginSchema,
  userCreateSchema,
  userUpdateSchema,
  vendorSchema,
  clientSchema,
  itemSchema,
  taxRateSchema,
  clientPoSchema,
  vendorPoSchema,
  invoiceSchema,
  paymentSchema,
  companySettingsSchema,
};
