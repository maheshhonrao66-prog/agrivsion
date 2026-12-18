const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');
const config = require('../config');

// Used so that logins for unknown emails take as long as real ones.
const DUMMY_HASH = bcrypt.hashSync('agrivision-timing-equaliser', 10);

const roleFor = (email) => (config.adminEmails.includes(email) ? 'admin' : 'farmer');

function signToken(user) {
  return jwt.sign({ id: user.id }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function publicUser(u) {
  return {
    id: u.id,
    email: u.email,
    full_name: u.full_name,
    role: u.role,
    phone: u.phone || null,
    preferred_language: u.preferred_language || 'en',
  };
}

async function register(req, res, next) {
  try {
    const { password, full_name, phone, preferred_language } = req.body;
    const email = req.body.email.toLowerCase();

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      return res.status(409).json({ success: false, error: 'An account with this email already exists. Please log in.' });
    }

    const user = {
      id: `usr-${uuidv4()}`,
      email,
      full_name,
      role: roleFor(email),
      phone: phone || null,
      preferred_language: preferred_language || 'en',
    };
    const passwordHash = await bcrypt.hash(password, 12);
    await db.query(
      `INSERT INTO users (id, email, password_hash, full_name, role, phone, preferred_language)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [user.id, email, passwordHash, full_name, user.role, user.phone, user.preferred_language]
    );

    res.status(201).json({ success: true, message: 'Account registered successfully', token: signToken(user), user: publicUser(user) });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ success: false, error: 'An account with this email already exists. Please log in.' });
    }
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = req.body.email.toLowerCase();
    const result = await db.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    const ok = await bcrypt.compare(req.body.password, user ? user.password_hash : DUMMY_HASH);
    if (!user || !ok) {
      return res.status(401).json({ success: false, error: 'Invalid email or password' });
    }

    // Keep the admin role in sync with ADMIN_EMAILS.
    const desiredRole = config.adminEmails.includes(email) ? 'admin' : (user.role === 'admin' ? 'farmer' : user.role);
    if (desiredRole !== user.role) {
      await db.query('UPDATE users SET role = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2', [desiredRole, user.id]);
      user.role = desiredRole;
    }

    const farmResult = await db.query('SELECT * FROM farms WHERE user_id = $1 ORDER BY is_primary DESC, created_at ASC LIMIT 1', [user.id]);
    res.json({
      success: true,
      message: 'Login successful',
      token: signToken(user),
      user: publicUser(user),
      farm: farmResult.rows[0] || null,
    });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const userResult = await db.query(
      'SELECT id, email, full_name, role, phone, preferred_language, created_at FROM users WHERE id = $1',
      [req.user.id]
    );
    if (!userResult.rows.length) return res.status(404).json({ success: false, error: 'User profile not found' });
    const farmResult = await db.query('SELECT * FROM farms WHERE user_id = $1 ORDER BY is_primary DESC, created_at ASC', [req.user.id]);
    res.json({ success: true, user: userResult.rows[0], farms: farmResult.rows });
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const { full_name, phone, preferred_language } = req.body;
    await db.query(
      `UPDATE users SET full_name = COALESCE($1, full_name), phone = COALESCE($2, phone),
         preferred_language = COALESCE($3, preferred_language), updated_at = CURRENT_TIMESTAMP
       WHERE id = $4`,
      [full_name ?? null, phone ?? null, preferred_language ?? null, req.user.id]
    );
    const updated = await db.query('SELECT id, email, full_name, role, phone, preferred_language FROM users WHERE id = $1', [req.user.id]);
    res.json({ success: true, message: 'Profile updated successfully', user: updated.rows[0] });
  } catch (err) {
    next(err);
  }
}

module.exports = { register, login, getMe, updateProfile };
