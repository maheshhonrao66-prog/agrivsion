const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const authController = require('../controllers/authController');
const { authenticateToken } = require('../middleware/auth');
const { validateRequest } = require('../middleware/validator');
const { registerSchema, loginSchema, updateProfileSchema } = require('../validation/schemas');

const router = express.Router();

// Brute-force protection for credential endpoints.
const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  limit: config.rateLimit.authMax,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { success: false, error: 'Too many attempts. Please wait a few minutes and try again.' },
});

router.post('/register', authLimiter, validateRequest(registerSchema), authController.register);
router.post('/login', authLimiter, validateRequest(loginSchema), authController.login);
router.get('/me', authenticateToken, authController.getMe);
router.put('/profile', authenticateToken, validateRequest(updateProfileSchema), authController.updateProfile);

module.exports = router;
