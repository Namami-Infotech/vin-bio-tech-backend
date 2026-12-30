const Decimal = require('decimal.js');
const { Op } = require('sequelize');
const { sequelize, Payment, Invoice, Client, Vendor } = require('../models');
const { toFixed2 } = require('../utils/gst');
const { generateNextNumber } = require('../utils/sequence');
const { logActivity } = require('../utils/logger');
const { AppError } = require('../middleware/errorHandler');

async function listPayments(req, res, next) {
  try {
    const search = (req.query.search || '').trim();
    const paymentType = req.query.payment_type || '';
    const invoiceId = req.query.invoice_id || '';
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 20));
    const offset = (page - 1) * limit;

    const where = {};
    if (paymentType) where.payment_type = paymentType;
    if (invoiceId) where.invoice_id = invoiceId;
    if (search) {
      where[Op.or] = [
        { payment_number: { [Op.like]: `%${search}%` } },
        { reference_number: { [Op.like]: `%${search}%` } },
        { '$invoice.invoice_number$': { [Op.like]: `%${search}%` } },
      ];
    }

    const { rows, count } = await Payment.findAndCountAll({
      where,
      include: [
        {
          model: Invoice,
          as: 'invoice',
          attributes: ['id', 'invoice_number', 'invoice_type', 'grand_total', 'balance_due', 'status'],
          include: [
            { model: Client, as: 'client', attributes: ['id', 'client_name'] },
            { model: Vendor, as: 'vendor', attributes: ['id', 'company_name'] },
          ],
        },
      ],
      order: [['id', 'DESC']],
      limit,
      offset,
      subQuery: false,
    });

    res.json({
      success: true,
      data: rows,
      pagination: { total: count, page, limit, totalPages: Math.ceil(count / limit) },
    });
  } catch (err) {
    next(err);
  }
}

async function createPayment(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const data = req.validatedBody;
    const invoice = await Invoice.findByPk(data.invoice_id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });
    if (!invoice) throw new AppError('Invoice not found', 404);
    if (invoice.status === 'cancelled') throw new AppError('Cannot record payment for a cancelled invoice', 400);

    const amountDec = new Decimal(data.amount).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
    const balanceDec = new Decimal(invoice.balance_due);
    const paidDec = new Decimal(invoice.paid_amount);

    if (amountDec.lte(0)) throw new AppError('Payment amount must be greater than zero', 400);
    if (amountDec.gt(balanceDec)) {
      throw new AppError(`Payment amount (${toFixed2(amountDec)}) exceeds balance due (${toFixed2(balanceDec)})`, 400);
    }

    const paymentNumber = await generateNextNumber('payment', t);
    const paymentType = invoice.invoice_type === 'sales' ? 'received' : 'paid';

    const payment = await Payment.create(
      {
        payment_number: paymentNumber,
        invoice_id: invoice.id,
        payment_type: paymentType,
        payment_date: data.payment_date,
        amount: toFixed2(amountDec),
        payment_method: data.payment_method,
        reference_number: data.reference_number,
        notes: data.notes,
        created_by: req.user.id,
      },
      { transaction: t }
    );

    const newPaid = paidDec.add(amountDec);
    const newBalance = balanceDec.sub(amountDec);
    const today = new Date().toISOString().slice(0, 10);

    let newStatus = 'partially_paid';
    if (newBalance.eq(0)) newStatus = 'paid';
    else if (invoice.due_date < today) newStatus = 'overdue';

    await invoice.update(
      {
        paid_amount: toFixed2(newPaid),
        balance_due: toFixed2(newBalance),
        status: newStatus,
      },
      { transaction: t }
    );

    await logActivity(
      {
        userId: req.user.id,
        action: 'CREATE',
        entityType: 'payment',
        entityId: payment.id,
        description: `Recorded ${paymentType} payment ${payment.payment_number} of ₹${toFixed2(amountDec)} for ${invoice.invoice_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    res.status(201).json({ success: true, data: payment });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

async function deletePayment(req, res, next) {
  const t = await sequelize.transaction();
  try {
    const payment = await Payment.findByPk(req.params.id, { transaction: t });
    if (!payment) throw new AppError('Payment not found', 404);

    const invoice = await Invoice.findByPk(payment.invoice_id, {
      transaction: t,
      lock: t.LOCK.UPDATE,
    });

    if (invoice) {
      const amountDec = new Decimal(payment.amount);
      const newPaid = Decimal.max(0, new Decimal(invoice.paid_amount).sub(amountDec));
      const newBalance = new Decimal(invoice.grand_total).sub(newPaid);
      const today = new Date().toISOString().slice(0, 10);

      let newStatus = 'unpaid';
      if (newBalance.eq(0)) newStatus = 'paid';
      else if (newPaid.gt(0)) newStatus = invoice.due_date < today ? 'overdue' : 'partially_paid';
      else newStatus = invoice.due_date < today ? 'overdue' : 'unpaid';

      await invoice.update(
        {
          paid_amount: toFixed2(newPaid),
          balance_due: toFixed2(newBalance),
          status: newStatus,
        },
        { transaction: t }
      );
    }

    await payment.destroy({ transaction: t });
    await logActivity(
      {
        userId: req.user.id,
        action: 'DELETE',
        entityType: 'payment',
        entityId: req.params.id,
        description: `Reversed payment ${payment.payment_number}`,
        ipAddress: req.ip,
      },
      t
    );

    await t.commit();
    res.json({ success: true, message: 'Payment deleted and invoice balance updated' });
  } catch (err) {
    await t.rollback();
    next(err);
  }
}

module.exports = { listPayments, createPayment, deletePayment };
