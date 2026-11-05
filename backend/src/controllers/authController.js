const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const config = require('../config');

// Register new user
async function register(req, res, next) {
  try {
    const { email, password, full_name, phone, role, preferred_language } = req.body;

    // Check if email already exists
    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(409).json({
        success: false,
        error: 'An account with this email address already exists. Please log in.'
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);
    const userId = `usr-${uuidv4()}`;

    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, phone, preferred_language)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [userId, email.toLowerCase(), passwordHash, full_name, role || 'farmer', phone || null, preferred_language || 'en']
    );

    const token = jwt.sign(
      { id: userId, email: email.toLowerCase(), role: role || 'farmer' },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    res.status(201).json({
      success: true,
      message: 'Account registered successfully',
      token,
      user: {
        id: userId,
        email: email.toLowerCase(),
        full_name,
        role: role || 'farmer',
        phone: phone || null,
        preferred_language: preferred_language || 'en',
      }
    });
  } catch (err) {
    next(err);
  }
}

// Log in existing user
async function login(req, res, next) {
  try {
    const { email, password } = req.body;

    const result = await db.query('SELECT * FROM users WHERE email = $1', [email.toLowerCase()]);
    if (result.rows.length === 0) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    const user = result.rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      config.jwtSecret,
      { expiresIn: config.jwtExpiresIn }
    );

    // Fetch user's primary farm if any
    const farmResult = await db.query('SELECT * FROM farms WHERE user_id = $1 ORDER BY is_primary DESC LIMIT 1', [user.id]);
    const farm = farmResult.rows[0] || null;

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        phone: user.phone,
        preferred_language: user.preferred_language,
      },
      farm,
    });
  } catch (err) {
    next(err);
  }
}

// Get current authenticated user profile
async function getMe(req, res, next) {
  try {
    const userResult = await db.query('SELECT id, email, full_name, role, phone, preferred_language, created_at FROM users WHERE id = $1', [req.user.id]);
    if (userResult.rows.length === 0) {
      return res.status(404).json({ success: false, error: 'User profile not found' });
    }

    const user = userResult.rows[0];
    const farmResult = await db.query('SELECT * FROM farms WHERE user_id = $1 ORDER BY is_primary DESC', [user.id]);

    res.json({
      success: true,
      user,
      farms: farmResult.rows,
    });
  } catch (err) {
    next(err);
  }
}

// Update profile details
async function updateProfile(req, res, next) {
  try {
    const { full_name, phone, preferred_language } = req.body;
    await db.query(
      `UPDATE users SET full_name = COALESCE($1, full_name), phone = COALESCE($2, phone), preferred_language = COALESCE($3, preferred_language) WHERE id = $4`,
      [full_name, phone, preferred_language, req.user.id]
    );

    const updated = await db.query('SELECT id, email, full_name, role, phone, preferred_language FROM users WHERE id = $1', [req.user.id]);
    res.json({
      success: true,
      message: 'Profile updated successfully',
      user: updated.rows[0],
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  getMe,
  updateProfile,
};
