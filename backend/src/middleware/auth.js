const jwt = require('jsonwebtoken');
const config = require('../config');
const db = require('../db');
const { HttpError } = require('./errorHandler');

function extractToken(req) {
  const authHeader = req.headers.authorization;
  return authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
}

async function loadUser(token) {
  const decoded = jwt.verify(token, config.jwtSecret);
  const result = await db.query(
    'SELECT id, email, full_name, role, preferred_language FROM users WHERE id = $1',
    [decoded.id]
  );
  return result.rows[0] || null;
}

async function authenticateToken(req, res, next) {
  const token = extractToken(req);
  if (!token) {
    return res.status(401).json({ success: false, error: 'Authentication token missing. Please log in to proceed.' });
  }
  try {
    const user = await loadUser(token);
    if (!user) {
      return res.status(401).json({ success: false, error: 'User session invalid or user no longer exists.' });
    }
    req.user = user;
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, error: 'Session expired. Please log in again.' });
    }
    if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
      return res.status(401).json({ success: false, error: 'Invalid authentication token.' });
    }
    next(err);
  }
}

function requireRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ success: false, error: 'Unauthorized' });
    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({ success: false, error: 'You are not authorized for this resource.' });
    }
    next();
  };
}

/**
 * Returns the farm if the user may access it, otherwise throws 404/403.
 * Admins may access any farm.
 */
async function assertFarmAccess(user, farmId) {
  if (!farmId) throw new HttpError(400, 'Farm ID is required.');
  const result = await db.query('SELECT * FROM farms WHERE id = $1', [farmId]);
  const farm = result.rows[0];
  if (!farm) throw new HttpError(404, 'Farm not found.');
  if (!user || (user.role !== 'admin' && farm.user_id !== user.id)) {
    throw new HttpError(403, 'You do not have permission to access this farm.');
  }
  return farm;
}

/** Throws unless the crop cycle exists and belongs to farmId. */
async function assertCropCycleInFarm(cropCycleId, farmId) {
  if (!cropCycleId) return null;
  const result = await db.query('SELECT * FROM crop_cycles WHERE id = $1 AND farm_id = $2', [cropCycleId, farmId]);
  if (!result.rows[0]) throw new HttpError(404, 'Crop cycle not found on this farm.');
  return result.rows[0];
}

/**
 * Express middleware: enforces ownership of the farm named by :farmId, body.farm_id or query.farm_id.
 * Must run after body parsing (including multer for multipart routes).
 * With { optional: true }, requests without any farm id pass through.
 */
function requireFarmOwnership(options = {}) {
  return async (req, res, next) => {
    try {
      const farmId = req.params.farmId || (req.body && req.body.farm_id) || req.query.farm_id;
      if (!farmId && options.optional) return next();
      req.farm = await assertFarmAccess(req.user, farmId);
      const cropCycleId = req.body && req.body.crop_cycle_id;
      if (cropCycleId) req.cropCycle = await assertCropCycleInFarm(cropCycleId, req.farm.id);
      next();
    } catch (err) {
      next(err);
    }
  };
}

async function optionalAuth(req, res, next) {
  const token = extractToken(req);
  if (!token) return next();
  try {
    const user = await loadUser(token);
    if (user) req.user = user;
  } catch {
    // ignore invalid tokens on optional routes
  }
  next();
}

module.exports = {
  authenticateToken,
  optionalAuth,
  requireRoles,
  requireFarmOwnership,
  assertFarmAccess,
  assertCropCycleInFarm,
};
