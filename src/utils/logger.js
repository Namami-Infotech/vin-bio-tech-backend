const { ActivityLog } = require('../models');

async function logActivity({ userId = null, action, entityType, entityId = null, description, metadata = null, ipAddress = null }, transaction = null) {
  try {
    await ActivityLog.create(
      {
        user_id: userId,
        action,
        entity_type: entityType,
        entity_id: entityId,
        description,
        metadata,
        ip_address: ipAddress,
      },
      transaction ? { transaction } : undefined
    );
  } catch (err) {
    // Non-blocking audit log fallback
    console.error('ActivityLog error:', err.message);
  }
}

module.exports = { logActivity };
