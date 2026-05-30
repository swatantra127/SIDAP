import { Request, Response } from 'express';
import { authService } from '../services/auth.service';
import { userService } from '../services/user.service';
import { apiKeyService } from '../services/apiKey.service';
import { twoFactorService } from '../services/twoFactor.service';
import { tokenService } from '../services/token.service';
import { passwordService } from '../services/password.service';
import { emailService } from '../services/email.service';
import { RegisterRequest, LoginRequest } from '../types';
import { asyncHandler } from '../middleware/error.middleware';
import { transaction } from '../database';
import logger from '../utils/logger';

export class AuthController {
  /**
   * Register new user
   * POST /api/v1/auth/register
   * 
   * Uses database transaction to ensure atomicity:
   * - User creation and verification token creation must both succeed or both fail
   * - Automatically logs user in by generating access and refresh tokens
   */
  register = asyncHandler(async (req: Request, res: Response) => {
    const data: RegisterRequest = req.body;
    const ipAddress = req.ip;
    const userAgent = req.get('user-agent');

    // Wrap entire registration in a transaction for atomicity
    const { user, token } = await transaction(async (client) => {
      // Create user (with role assignment)
      const newUser = await userService.createUserWithTransaction(data, client);

      // Create email verification token
      const verificationToken = await tokenService.createEmailVerificationTokenWithTransaction(
        newUser.id,
        client
      );

      return { user: newUser, token: verificationToken };
    });

    // Generate access and refresh tokens (auto-login after registration)
    const { access_token, refresh_token } = await authService.generateTokens(
      user,
      ipAddress,
      userAgent
    );

    // Send verification email (outside transaction - failure here doesn't rollback)
    const emailSent = await emailService.sendVerificationEmail(
      user.email,
      token,
      user.first_name
    );

    logger.info('User registered successfully and logged in', { 
      userId: user.id, 
      email: user.email,
      emailSent 
    });

    res.status(201).json({
      message: 'User registered successfully. Please check your email to verify your account.',
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        is_verified: user.is_verified,
      },
      access_token,
      refresh_token,
    });
  });

  /**
   * Login user
   * POST /api/v1/auth/login
   */
  login = asyncHandler(async (req: Request, res: Response) => {
    const data: LoginRequest = req.body;
    const ipAddress = req.ip;
    const userAgent = req.get('user-agent');

    const tokens = await authService.login(data, ipAddress, userAgent);

    logger.info('User logged in successfully', { email: data.email });

    res.json({
      message: 'Login successful',
      ...tokens,
    });
  });

  /**
   * Refresh access token
   * POST /api/v1/auth/refresh
   */
  refresh = asyncHandler(async (req: Request, res: Response) => {
    const { refresh_token } = req.body;

    const tokens = await authService.refreshToken(refresh_token);

    res.json({
      message: 'Token refreshed successfully',
      ...tokens,
    });
  });

  /**
   * Logout user
   * POST /api/v1/auth/logout
   */
  logout = asyncHandler(async (req: Request, res: Response) => {
    const { refresh_token } = req.body;

    if (refresh_token) {
      await authService.revokeRefreshToken(refresh_token);
    }

    res.json({
      message: 'Logged out successfully',
    });
  });

  /**
   * Get current user
   * GET /api/v1/auth/me
   */
  getCurrentUser = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await userService.getUserWithRoles(req.user.userId);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        is_active: user.is_active,
        is_verified: user.is_verified,
        roles: user.roles,
        permissions: user.permissions,
      },
    });
  });

  /**
   * Verify email
   * POST /api/v1/auth/verify-email
   */
  verifyEmail = asyncHandler(async (req: Request, res: Response) => {
    const { token } = req.body;

    if (!token) {
      return res.status(400).json({ error: 'Verification token is required' });
    }

    const userId = await tokenService.verifyEmailToken(token);

    if (!userId) {
      return res.status(400).json({ 
        error: 'Invalid or expired verification token' 
      });
    }

    await userService.verifyEmail(userId);

    // Get user details for welcome email
    const user = await userService.findById(userId);
    
    if (user) {
      // Send welcome email
      await emailService.sendWelcomeEmail(
        user.email,
        user.first_name || 'User'
      );
    }

    logger.info('Email verified successfully', { userId });

    res.json({
      message: 'Email verified successfully. Welcome to SIDAP!',
    });
  });

  /**
   * Resend email verification
   * POST /api/v1/auth/resend-verification
   */
  resendVerification = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await userService.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.is_verified) {
      return res.status(400).json({ error: 'Email already verified' });
    }

    const token = await tokenService.createEmailVerificationToken(user.id);

    // Send verification email
    const emailSent = await emailService.sendVerificationEmail(
      user.email,
      token,
      user.first_name
    );

    logger.info('Verification email sent', { 
      userId: user.id, 
      email: user.email,
      emailSent
    });

    res.json({
      message: 'Verification email sent. Please check your inbox.',
    });
  });

  /**
   * Request password reset
   * POST /api/v1/auth/forgot-password
   */
  forgotPassword = asyncHandler(async (req: Request, res: Response) => {
    const { email } = req.body;

    // Find user by email
    const user = await userService.findByEmail(email);

    // Always return success to avoid email enumeration
    if (!user) {
      logger.info('Password reset requested for non-existent email', { email });
      return res.json({
        message: 'If the email exists, a password reset link has been sent',
      });
    }

    // Generate reset token
    const token = await tokenService.createPasswordResetToken(user.id);

    // Send password reset email
    const emailSent = await emailService.sendPasswordResetEmail(
      user.email,
      token,
      user.first_name
    );

    logger.info('Password reset email sent', { 
      userId: user.id,
      email: user.email,
      emailSent
    });

    res.json({
      message: 'If the email exists, a password reset link has been sent',
    });
  });

  /**
   * Reset password with token
   * POST /api/v1/auth/reset-password
   */
  resetPassword = asyncHandler(async (req: Request, res: Response) => {
    const { token, new_password } = req.body;

    if (!token || !new_password) {
      return res.status(400).json({ 
        error: 'Token and new password are required' 
      });
    }

    // Verify token
    const userId = await tokenService.verifyPasswordResetToken(token);

    if (!userId) {
      return res.status(400).json({ 
        error: 'Invalid or expired reset token' 
      });
    }

    // Validate new password
    const passwordValidation = passwordService.validatePassword(new_password);
    if (!passwordValidation.valid) {
      return res.status(400).json({ 
        error: 'Password validation failed',
        errors: passwordValidation.errors 
      });
    }

    // Hash and update password
    const passwordHash = await passwordService.hashPassword(new_password);
    
    await userService.updatePassword(userId, passwordHash);
    
    // Mark token as used
    await tokenService.markTokenAsUsed(token);

    logger.info('Password reset successfully', { userId });

    res.json({
      message: 'Password reset successfully',
    });
  });

  /**
   * Validate API key (for service-to-service auth)
   * POST /api/v1/auth/validate-api-key
   */
  validateApiKey = asyncHandler(async (req: Request, res: Response) => {
    const { api_key } = req.body;

    if (!api_key) {
      return res.status(400).json({
        valid: false,
        error: 'API key is required',
      });
    }

    const validKey = await apiKeyService.verifyApiKey(api_key);

    if (!validKey) {
      return res.status(401).json({
        valid: false,
        error: 'Invalid or expired API key',
      });
    }

    res.json({
      valid: true,
      user_id: validKey.user_id,
      role_id: validKey.role_id,
      key_id: validKey.id,
    });
  });

  /**
   * Setup 2FA - Generate secret and QR code
   * POST /api/v1/auth/2fa/setup
   */
  setup2FA = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const user = await userService.findById(req.user.userId);
    
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (user.two_factor_enabled) {
      return res.status(400).json({ 
        error: '2FA is already enabled. Disable it first to set up again.' 
      });
    }

    // Generate secret and QR code
    const { secret, qrCode, backupCodes } = twoFactorService.generateSecret(user.email);
    const qrCodeDataUrl = await twoFactorService.generateQRCode(qrCode);

    // Store secret temporarily (user needs to verify before enabling)
    // In production, store this in a temporary session or cache
    logger.info('2FA setup initiated', { userId: user.id });

    res.json({
      message: '2FA setup initiated. Scan the QR code and verify with a code.',
      secret, // User needs this to manually enter in authenticator app
      qrCode: qrCodeDataUrl,
      backupCodes, // User should save these securely
    });
  });

  /**
   * Enable 2FA - Verify and activate
   * POST /api/v1/auth/2fa/enable
   */
  enable2FA = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { secret, token } = req.body;

    if (!secret || !token) {
      return res.status(400).json({ 
        error: 'Secret and verification token are required' 
      });
    }

    // Verify the token with the secret
    const isValid = twoFactorService.verifyToken(secret, token);

    if (!isValid) {
      return res.status(400).json({ 
        error: 'Invalid verification code. Please try again.' 
      });
    }

    // Enable 2FA for user
    await userService.enable2FA(req.user.userId, secret);

    logger.info('2FA enabled successfully', { userId: req.user.userId });

    res.json({
      message: '2FA enabled successfully',
    });
  });

  /**
   * Disable 2FA
   * POST /api/v1/auth/2fa/disable
   */
  disable2FA = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { password, token } = req.body;

    if (!password || !token) {
      return res.status(400).json({ 
        error: 'Password and 2FA token are required to disable 2FA' 
      });
    }

    const user = await userService.findById(req.user.userId);
    
    if (!user || !user.password_hash) {
      return res.status(404).json({ error: 'User not found' });
    }

    // Verify password
    const isValidPassword = await passwordService.verifyPassword(
      password,
      user.password_hash
    );

    if (!isValidPassword) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Verify 2FA token
    if (!user.two_factor_secret) {
      return res.status(400).json({ error: '2FA is not enabled' });
    }

    const isValidToken = twoFactorService.verifyToken(
      user.two_factor_secret,
      token
    );

    if (!isValidToken) {
      return res.status(400).json({ error: 'Invalid 2FA token' });
    }

    // Disable 2FA
    await userService.disable2FA(req.user.userId);

    logger.info('2FA disabled successfully', { userId: req.user.userId });

    res.json({
      message: '2FA disabled successfully',
    });
  });
}

export const authController = new AuthController();
