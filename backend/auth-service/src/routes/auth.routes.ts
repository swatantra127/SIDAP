import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  authLimiter,
  passwordResetLimiter,
  apiKeyLimiter,
} from '../middleware/rateLimit.middleware';
import {
  validate,
  registerSchema,
  loginSchema,
  refreshTokenSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  enable2FASchema,
  disable2FASchema,
} from '../validation/schemas';

const router = Router();

/**
 * Public routes (no authentication required)
 */

// Register new user (rate limited - 5 attempts per 15 minutes)
router.post('/register', authLimiter, validate(registerSchema), authController.register);

// Login (rate limited - 5 attempts per 15 minutes)
router.post('/login', authLimiter, validate(loginSchema), authController.login);

// Refresh token
router.post('/refresh', validate(refreshTokenSchema), authController.refresh);

// Logout
router.post('/logout', authController.logout);

// Forgot password (rate limited - 3 attempts per hour)
router.post('/forgot-password', passwordResetLimiter, validate(forgotPasswordSchema), authController.forgotPassword);

// Reset password (rate limited - 3 attempts per hour)
router.post('/reset-password', passwordResetLimiter, validate(resetPasswordSchema), authController.resetPassword);

// Validate API key (rate limited - 60 requests per minute)
router.post('/validate-api-key', apiKeyLimiter, authController.validateApiKey);

// Email verification (public - uses token)
router.post('/verify-email', validate(verifyEmailSchema), authController.verifyEmail);

/**
 * Protected routes (authentication required)
 */

// Get current user
router.get('/me', authenticate, authController.getCurrentUser);

// Resend email verification
router.post('/resend-verification', authenticate, authController.resendVerification);

// 2FA Management
router.post('/2fa/setup', authenticate, authController.setup2FA);
router.post('/2fa/enable', authenticate, validate(enable2FASchema), authController.enable2FA);
router.post('/2fa/disable', authenticate, validate(disable2FASchema), authController.disable2FA);

export default router;
