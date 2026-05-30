import { query } from '../database';
import { LoginRequest, TokenResponse, RefreshToken } from '../types';
import { userService } from './user.service';
import { passwordService } from './password.service';
import { jwtService } from './jwt.service';
import { auditService } from './audit.service';
import { twoFactorService } from './twoFactor.service';
import logger from '../utils/logger';

export class AuthService {
  /**
   * Login user with email and password
   */
  async login(
    data: LoginRequest,
    ipAddress?: string,
    userAgent?: string
  ): Promise<TokenResponse> {
    try {
      // Find user
      const user = await userService.findByEmail(data.email);
      if (!user || !user.password_hash) {
        await auditService.log({
          action: 'login',
          status: 'failure',
          metadata: { email: data.email, reason: 'user_not_found' },
          ip_address: ipAddress,
          user_agent: userAgent,
        });
        throw new Error('Invalid credentials');
      }

      // Check if user is active
      if (!user.is_active) {
        await auditService.log({
          user_id: user.id,
          action: 'login',
          status: 'failure',
          metadata: { reason: 'account_inactive' },
          ip_address: ipAddress,
          user_agent: userAgent,
        });
        throw new Error('Account is inactive');
      }

      // Verify password
      const isValidPassword = await passwordService.verifyPassword(
        data.password,
        user.password_hash
      );

      if (!isValidPassword) {
        await auditService.log({
          user_id: user.id,
          action: 'login',
          status: 'failure',
          metadata: { reason: 'invalid_password' },
          ip_address: ipAddress,
          user_agent: userAgent,
        });
        throw new Error('Invalid credentials');
      }

      // Check 2FA if enabled
      if (user.two_factor_enabled) {
        if (!data.two_factor_code) {
          await auditService.log({
            user_id: user.id,
            action: 'login',
            status: 'failure',
            metadata: { reason: '2fa_code_required' },
            ip_address: ipAddress,
            user_agent: userAgent,
          });
          throw new Error('Two-factor authentication code required');
        }
        
        // Verify 2FA code
        if (!user.two_factor_secret) {
          throw new Error('2FA is enabled but no secret found');
        }
        
        const isValidCode = twoFactorService.verifyToken(
          user.two_factor_secret,
          data.two_factor_code
        );
        
        if (!isValidCode) {
          await auditService.log({
            user_id: user.id,
            action: 'login',
            status: 'failure',
            metadata: { reason: 'invalid_2fa_code' },
            ip_address: ipAddress,
            user_agent: userAgent,
          });
          throw new Error('Invalid two-factor authentication code');
        }
        
        logger.info('2FA verification successful', { userId: user.id });
      }

      // Get user roles (permissions will be cached separately)
      const userWithRoles = await userService.getUserWithRoles(user.id);
      if (!userWithRoles) {
        throw new Error('Failed to load user data');
      }

      // Generate tokens
      const tokens = await this.generateTokens(user, ipAddress, userAgent);

      // Log success
      await auditService.log({
        user_id: user.id,
        action: 'login',
        status: 'success',
        ip_address: ipAddress,
        user_agent: userAgent,
      });

      logger.info('User logged in', { userId: user.id, email: user.email });

      return tokens;
    } catch (error) {
      logger.error('Login failed', { error, email: data.email });
      throw error;
    }
  }

  /**
   * Refresh access token using refresh token
   */
  async refreshToken(
    refreshToken: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<TokenResponse> {
    try {
      // Verify refresh token
      const decoded = jwtService.verifyRefreshToken(refreshToken);

      // Check if token exists in database and is not revoked
      const storedToken = await this.getRefreshToken(refreshToken);
      if (!storedToken || storedToken.is_revoked) {
        throw new Error('Invalid or revoked refresh token');
      }

      // Check expiry
      if (new Date() > new Date(storedToken.expires_at)) {
        throw new Error('Refresh token expired');
      }

      // Get user with roles (permissions will be cached separately)
      const userWithRoles = await userService.getUserWithRoles(decoded.userId);
      if (!userWithRoles || !userWithRoles.is_active) {
        throw new Error('User not found or inactive');
      }

      // Generate new token pair (only includes roles, not permissions)
      const tokens = jwtService.generateTokenPair({
        userId: userWithRoles.id,
        email: userWithRoles.email,
        roles: userWithRoles.roles.map(r => r.name),
      });

      // Revoke old refresh token
      await this.revokeRefreshToken(refreshToken);

      // Store new refresh token
      await this.storeRefreshToken(
        userWithRoles.id,
        tokens.refresh_token,
        ipAddress,
        userAgent
      );

      logger.info('Token refreshed', { userId: userWithRoles.id });

      return tokens;
    } catch (error) {
      logger.error('Token refresh failed', { error });
      throw error;
    }
  }

  /**
   * Generate access and refresh tokens for a user
   * Used by both login and registration
   */
  async generateTokens(
    user: { id: string; email: string },
    ipAddress?: string,
    userAgent?: string
  ): Promise<TokenResponse> {
    // Get user with roles (permissions will be cached separately)
    const userWithRoles = await userService.getUserWithRoles(user.id);
    if (!userWithRoles) {
      throw new Error('Failed to load user data');
    }

    // Generate tokens (only includes roles, not permissions)
    const tokens = jwtService.generateTokenPair({
      userId: user.id,
      email: user.email,
      roles: userWithRoles.roles.map(r => r.name),
    });

    // Store refresh token
    await this.storeRefreshToken(
      user.id,
      tokens.refresh_token,
      ipAddress,
      userAgent
    );

    // Update last login
    await userService.updateLastLogin(user.id);

    return tokens;
  }

  /**
   * Logout user (revoke refresh token)
   */
  async logout(refreshToken: string, userId: string): Promise<void> {
    await this.revokeRefreshToken(refreshToken);
    
    await auditService.log({
      user_id: userId,
      action: 'logout',
      status: 'success',
    });

    logger.info('User logged out', { userId });
  }

  /**
   * Logout from all devices (revoke all refresh tokens)
   */
  async logoutAll(userId: string): Promise<void> {
    await query('UPDATE refresh_tokens SET is_revoked = true WHERE user_id = $1', [userId]);
    
    await auditService.log({
      user_id: userId,
      action: 'logout_all',
      status: 'success',
    });

    logger.info('User logged out from all devices', { userId });
  }

  /**
   * Store refresh token in database
   */
  private async storeRefreshToken(
    userId: string,
    token: string,
    ipAddress?: string,
    userAgent?: string
  ): Promise<void> {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    await query(
      `INSERT INTO refresh_tokens (user_id, token, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, token, expiresAt, ipAddress, userAgent]
    );
  }

  /**
   * Get refresh token from database
   */
  private async getRefreshToken(token: string): Promise<RefreshToken | null> {
    const result = await query('SELECT * FROM refresh_tokens WHERE token = $1', [token]);
    return result.rows[0] || null;
  }

  /**
   * Revoke refresh token
   */
  async revokeRefreshToken(token: string): Promise<void> {
    await query('UPDATE refresh_tokens SET is_revoked = true WHERE token = $1', [token]);
  }

  /**
   * Clean up expired tokens
   */
  async cleanupExpiredTokens(): Promise<void> {
    const result = await query(
      'DELETE FROM refresh_tokens WHERE expires_at < CURRENT_TIMESTAMP',
      []
    );
    logger.info('Expired tokens cleaned up', { count: result.rowCount });
  }
}

export const authService = new AuthService();
