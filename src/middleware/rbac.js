function requirePermission(requiredPermission) {
  return (req, res, next) => {
    if (!req.user || !req.user.role) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }
    const permissions = Array.isArray(req.user.role.permissions) ? req.user.role.permissions : [];
    if (permissions.includes('*') || permissions.includes(requiredPermission)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: `Insufficient permissions: requires ${requiredPermission}`,
    });
  };
}

module.exports = { requirePermission };
