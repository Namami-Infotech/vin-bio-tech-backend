const { fn, col, literal, Op } = require('sequelize');
const {
  Client,
  Vendor,
  ClientPO,
  VendorPO,
  Invoice,
  Payment,
  ActivityLog,
} = require('../models');

async function getDashboardStats(req, res, next) {
  try {
    const [
      totalClients,
      totalVendors,
      totalClientPos,
      totalVendorPos,
      totalSalesInvoices,
      totalPurchaseInvoices,
    ] = await Promise.all([
      Client.count(),
      Vendor.count(),
      ClientPO.count(),
      VendorPO.count(),
      Invoice.count({ where: { invoice_type: 'sales' } }),
      Invoice.count({ where: { invoice_type: 'purchase' } }),
    ]);

    const salesAgg = await Invoice.findOne({
      where: { invoice_type: 'sales', status: { [Op.ne]: 'cancelled' } },
      attributes: [
        [fn('COALESCE', fn('SUM', col('grand_total')), 0), 'total_sales'],
        [fn('COALESCE', fn('SUM', col('balance_due')), 0), 'pending_receivables'],
      ],
      raw: true,
    });

    const purchaseAgg = await Invoice.findOne({
      where: { invoice_type: 'purchase', status: { [Op.ne]: 'cancelled' } },
      attributes: [
        [fn('COALESCE', fn('SUM', col('grand_total')), 0), 'total_purchases'],
        [fn('COALESCE', fn('SUM', col('balance_due')), 0), 'pending_payables'],
      ],
      raw: true,
    });

    const monthlyRaw = await Invoice.findAll({
      where: { status: { [Op.ne]: 'cancelled' } },
      attributes: [
        [fn('DATE_FORMAT', col('invoice_date'), '%Y-%m'), 'month'],
        'invoice_type',
        [fn('COALESCE', fn('SUM', col('grand_total')), 0), 'total'],
      ],
      group: [literal("DATE_FORMAT(invoice_date, '%Y-%m')"), 'invoice_type'],
      order: [[literal('month'), 'ASC']],
      raw: true,
    });

    const monthlyMap = {};
    for (const row of monthlyRaw) {
      if (!monthlyMap[row.month]) {
        monthlyMap[row.month] = { month: row.month, sales: 0, purchases: 0 };
      }
      if (row.invoice_type === 'sales') monthlyMap[row.month].sales = Number(row.total);
      else monthlyMap[row.month].purchases = Number(row.total);
    }

    const recentInvoices = await Invoice.findAll({
      include: [
        { model: Client, as: 'client', attributes: ['id', 'client_name'] },
        { model: Vendor, as: 'vendor', attributes: ['id', 'company_name'] },
      ],
      order: [['id', 'DESC']],
      limit: 6,
    });

    const recentPayments = await Payment.findAll({
      include: [
        { model: Invoice, as: 'invoice', attributes: ['id', 'invoice_number', 'invoice_type'] },
      ],
      order: [['id', 'DESC']],
      limit: 6,
    });

    const recentLogs = await ActivityLog.findAll({
      order: [['id', 'DESC']],
      limit: 8,
    });

    const pendingReceivables = Number(salesAgg?.pending_receivables || 0);
    const pendingPayables = Number(purchaseAgg?.pending_payables || 0);

    res.json({
      success: true,
      data: {
        counts: {
          totalClients,
          totalVendors,
          totalClientPos,
          totalVendorPos,
          totalSalesInvoices,
          totalPurchaseInvoices,
        },
        financials: {
          totalSalesAmount: Number(salesAgg?.total_sales || 0).toFixed(2),
          totalPurchaseAmount: Number(purchaseAgg?.total_purchases || 0).toFixed(2),
          pendingReceivables: pendingReceivables.toFixed(2),
          pendingPayables: pendingPayables.toFixed(2),
          pendingPayments: (pendingReceivables + pendingPayables).toFixed(2),
        },
        monthlyCharts: Object.values(monthlyMap).slice(-12),
        recentTransactions: {
          invoices: recentInvoices,
          payments: recentPayments,
        },
        recentLogs,
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { getDashboardStats };
