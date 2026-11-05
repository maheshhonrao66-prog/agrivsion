const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');

// Authenticate JWT token
async function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Authentication token missing. Please log in to proceed.'
    });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    
    // Fetch user from DB to verify active status
    const result = await db.query('SELECT id, email, full_name, role, preferred_language FROM users WHERE id = $1', [decoded.id]);
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: 'User session invalid or user no longer exists.'
      });
    }

    req.user = result.rows[0];
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        error: 'Session expired. Please log in again.'
      });
    }
    return res.status(403).json({
      success: false,
      error: 'Invalid or forged authentication token.'
    });
  }
}

// Role-based authorization
function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, error: 'Unauthorized' });
    }
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: `Access denied. Role '${req.user.role}' is not authorized for this resource.`
      });
    }
    next();
  };
}

// Farm ownership check: Farmers can only access farms they own; admins can access any farm
async function requireFarmOwnership(req, res, next) {
  const farmId = req.params.farmId || req.body.farm_id || req.query.farm_id;
  if (!farmId) {
    return res.status(400).json({ success: false, error: 'Farm ID is required.' });
  }

  try {
    const result = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
    if (result.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'Farm not found.' });
    }

    const farm = result.rows[0];
    if (req.user.role !== 'admin' && farm.user_id !== req.user.id) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: You do not have permission to view or modify this farm.'
      });
    }

    req.farm = farm;
    next();
  } catch (err) {
    next(err);
  }
}

// Optional token authentication: parses JWT if provided, but does not block requests without token
async function optionalAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.split(' ')[1] : null;

  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    const result = await db.query('SELECT id, email, full_name, role, preferred_language FROM users WHERE id = $1', [decoded.id]);
    if (result.rows.length > 0) {
      req.user = result.rows[0];
    }
    next();
  } catch (err) {
    next();
  }
}

module.exports = {
  authenticateToken,
  optionalAuth,
  requireRoles,
  requireFarmOwnership,
};
