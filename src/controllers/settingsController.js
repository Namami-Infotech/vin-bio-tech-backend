const Decimal = require('decimal.js');
const { sequelize, CompanySetting, TaxRate, InvoiceSequence } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const { logActivity } = require('../utils/logger');

async function getCompanyBranding(req, res, next) {
  try {
    const settings = await CompanySetting.findOne({
      attributes: ['company_name', 'logo_url'],
    });
    res.json({
      success: true,
      data: {
        company_name: settings?.company_name || 'Vin World',
        logo_url: settings?.logo_url || '',
      },
    });
  } catch (err) {
    next(err);
  }
}

async function getCompanySettings(req, res, next) {
  try {
    const settings = await CompanySetting.findOne();
    const sequences = await InvoiceSequence.findAll({ order: [['id', 'ASC']] });
    res.json({ success: true, data: { settings, sequences } });
  } catch (err) {
    next(err);
  }
}

async function updateCompanySettings(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    let settings = await CompanySetting.findOne({ transaction: t });
    if (!settings) {
      settings = await CompanySetting.create(data, { transaction: t });
    } else {
      await settings.update(data, { transaction: t });
    }

    // Keep invoice_sequences prefixes in sync with company settings
    const prefixMap = {
      sales_invoice: data.sales_invoice_prefix,
      purchase_invoice: data.purchase_invoice_prefix,
      client_po: data.client_po_prefix,
      vendor_po: data.vendor_po_prefix,
      client: data.client_prefix,
      vendor: data.vendor_prefix,
      user: data.user_prefix,
    };

    for (const [key, prefix] of Object.entries(prefixMap)) {
      if (prefix) {
        await InvoiceSequence.update({ prefix }, { where: { sequence_key: key }, transaction: t });
      }
    }

    await logActivity(
      {
        userId: req.user.id,
        action: 'UPDATE',
        entityType: 'company_settings',
        entityId: settings.id,
        description: 'Updated company & document settings',
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    const sequences = await InvoiceSequence.findAll({ order: [['id', 'ASC']] });
    res.json({ success: true, data: { settings, sequences } });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateSequence(req, res, next) {
  try {
    const seq = await InvoiceSequence.findByPk(req.params.id);
    if (!seq) throw new AppError('Sequence not found', 404);

    const { prefix, next_number, padding, fiscal_year } = req.body;
    await seq.update({
      prefix: prefix || seq.prefix,
      next_number: next_number ? Math.max(1, parseInt(next_number, 10)) : seq.next_number,
      padding: padding ? Math.min(8, Math.max(2, parseInt(padding, 10))) : seq.padding,
      fiscal_year: fiscal_year !== undefined ? fiscal_year : seq.fiscal_year,
    });

    res.json({ success: true, data: seq });
  } catch (err) {
    next(err);
  }
}

async function uploadLogo(req, res, next) {
  try {
    if (!req.file) throw new AppError('Logo file is required', 400);
    const logoUrl = `/uploads/${req.file.filename}`;
    const settings = await CompanySetting.findOne();
    if (settings) {
      await settings.update({ logo_url: logoUrl });
    }
    res.json({ success: true, data: { logo_url: logoUrl } });
  } catch (err) {
    next(err);
  }
}

async function listTaxRates(req, res, next) {
  try {
    const rates = await TaxRate.findAll({ order: [['rate', 'ASC']] });
    res.json({ success: true, data: rates });
  } catch (err) {
    next(err);
  }
}

async function createTaxRate(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const rateDec = new Decimal(data.rate).toDecimalPlaces(2);
    const half = rateDec.div(2).toDecimalPlaces(2);

    if (data.is_default) {
      await TaxRate.update({ is_default: false }, { where: {}, transaction: t });
    }

    const created = await TaxRate.create(
      {
        name: data.name,
        rate: rateDec.toFixed(2),
        cgst_rate: half.toFixed(2),
        sgst_rate: half.toFixed(2),
        igst_rate: rateDec.toFixed(2),
        description: data.description,
        is_default: data.is_default,
        is_active: data.is_active,
      },
      { transaction: t }
    );

    await t.commit();
    res.status(201).json({ success: true, data: created });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function updateTaxRate(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const taxRate = await TaxRate.findByPk(req.params.id, { transaction: t });
    if (!taxRate) throw new AppError('Tax rate not found', 404);

    const data = req.validatedBody;
    const rateDec = new Decimal(data.rate).toDecimalPlaces(2);
    const half = rateDec.div(2).toDecimalPlaces(2);

    if (data.is_default) {
      await TaxRate.update({ is_default: false }, { where: {}, transaction: t });
    }

    await taxRate.update(
      {
        name: data.name,
        rate: rateDec.toFixed(2),
        cgst_rate: half.toFixed(2),
        sgst_rate: half.toFixed(2),
        igst_rate: rateDec.toFixed(2),
        description: data.description,
        is_default: data.is_default,
        is_active: data.is_active,
      },
      { transaction: t }
    );

    await t.commit();
    res.json({ success: true, data: taxRate });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function deleteTaxRate(req, res, next) {
  try {
    const taxRate = await TaxRate.findByPk(req.params.id);
    if (!taxRate) throw new AppError('Tax rate not found', 404);
    await taxRate.destroy();
    res.json({ success: true, message: 'Tax rate deleted successfully' });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  getCompanyBranding,
  getCompanySettings,
  updateCompanySettings,
  updateSequence,
  uploadLogo,
  listTaxRates,
  createTaxRate,
  updateTaxRate,
  deleteTaxRate,
};
