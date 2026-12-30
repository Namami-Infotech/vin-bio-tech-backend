const { InvoiceSequence } = require('../models');

const DEFAULT_PREFIXES = {
  client_po: 'VW-CPO-',
  vendor_po: 'VW-VPO-',
  sales_invoice: 'VW-SI-',
  purchase_invoice: 'VW-PI-',
  payment: 'VW-PAY-',
  client: 'VW-CL-',
  vendor: 'VW-VN-',
  user: 'VW-USR-',
};

/**
 * Generate the next document number atomically inside an active Sequelize transaction.
 */
async function generateNextNumber(sequenceKey, transaction, overridePrefix = null) {
  let seq = await InvoiceSequence.findOne({
    where: { sequence_key: sequenceKey },
    transaction,
    lock: transaction.LOCK.UPDATE,
  });

  if (!seq) {
    seq = await InvoiceSequence.create(
      {
        sequence_key: sequenceKey,
        prefix: overridePrefix || DEFAULT_PREFIXES[sequenceKey] || 'VW-',
        next_number: 1,
        padding: 4,
      },
      { transaction }
    );
  }

  const currentNum = seq.next_number;
  const prefix = overridePrefix || seq.prefix;
  const padded = String(currentNum).padStart(seq.padding || 4, '0');
  const formatted = `${prefix}${padded}`;

  await seq.update({ next_number: currentNum + 1 }, { transaction });
  return formatted;
}

module.exports = { generateNextNumber };
