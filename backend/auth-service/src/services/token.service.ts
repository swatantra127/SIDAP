import crypto from 'crypto';
import { query } from '../database';
import { PoolClient } from 'pg';
import logger from '../utils/logger';

interface VerificationToken {
  id: string;
  user_id: string;
  token: string;
  type: 'email_verification' | 'password_reset';
  expires_at: Date;
  used: boolean;
  created_at: Date;
}

/**
 * Token Service
 * Handles email verification and password reset tokens
 */
export class TokenService {
  /**
   * Generate a secure random token
   */
  private generateToken(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Create an email verification token (non-transactional)
   */
  async createEmailVerificationToken(userId: string): Promise<string> {
    const token = this.generateToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Expires in 24 hours

    try {
      await query(
        `INSERT INTO verification_tokens (user_id, token, type, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [userId, token, 'email_verification', expiresAt]
      );

      logger.info('Email verification token created', { userId });
      return token;
    } catch (error) {
      logger.error('Failed to create email verification token', { error, userId });
      throw new Error('Failed to create verification token');
    }
  }

  /**
   * Create an email verification token with transaction support
   */
  async createEmailVerificationTokenWithTransaction(
    userId: string,
    client: PoolClient
  ): Promise<string> {
    const token = this.generateToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 24); // Expires in 24 hours

    try {
      await client.query(
        `INSERT INTO verification_tokens (user_id, token, type, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [userId, token, 'email_verification', expiresAt]
      );

      logger.info('Email verification token created', { userId });
      return token;
    } catch (error) {
      logger.error('Failed to create email verification token', { error, userId });
      throw new Error('Failed to create verification token');
    }
  }

  /**
   * Create a password reset token
   */
  async createPasswordResetToken(userId: string): Promise<string> {
    const token = this.generateToken();
    const expiresAt = new Date();
    expiresAt.setHours(expiresAt.getHours() + 1); // Expires in 1 hour

    try {
      // Invalidate any existing password reset tokens for this user
      await query(
        `UPDATE verification_tokens 
         SET used = true 
         WHERE user_id = $1 AND type = $2 AND used = false`,
        [userId, 'password_reset']
      );

      // Create new token
      await query(
        `INSERT INTO verification_tokens (user_id, token, type, expires_at)
         VALUES ($1, $2, $3, $4)`,
        [userId, token, 'password_reset', expiresAt]
      );

      logger.info('Password reset token created', { userId });
      return token;
    } catch (error) {
      logger.error('Failed to create password reset token', { error, userId });
      throw new Error('Failed to create reset token');
    }
  }

  /**
   * Verify an email verification token
   */
  async verifyEmailToken(token: string): Promise<string | null> {
    try {
      const result = await query(
        `SELECT user_id, expires_at, used 
         FROM verification_tokens 
         WHERE token = $1 AND type = $2`,
        [token, 'email_verification']
      );

      if (result.rows.length === 0) {
        logger.warn('Email verification token not found', { token });
        return null;
      }

      const tokenData: VerificationToken = result.rows[0];

      if (tokenData.used) {
        logger.warn('Email verification token already used', { token });
        return null;
      }

      if (new Date() > new Date(tokenData.expires_at)) {
        logger.warn('Email verification token expired', { token });
        return null;
      }

      // Mark token as used
      await query(
        `UPDATE verification_tokens SET used = true WHERE token = $1`,
        [token]
      );

      return tokenData.user_id;
    } catch (error) {
      logger.error('Failed to verify email token', { error });
      return null;
    }
  }

  /**
   * Verify a password reset token
   */
  async verifyPasswordResetToken(token: string): Promise<string | null> {
    try {
      const result = await query(
        `SELECT user_id, expires_at, used 
         FROM verification_tokens 
         WHERE token = $1 AND type = $2`,
        [token, 'password_reset']
      );

      if (result.rows.length === 0) {
        logger.warn('Password reset token not found', { token });
        return null;
      }

      const tokenData: VerificationToken = result.rows[0];

      if (tokenData.used) {
        logger.warn('Password reset token already used', { token });
        return null;
      }

      if (new Date() > new Date(tokenData.expires_at)) {
        logger.warn('Password reset token expired', { token });
        return null;
      }

      return tokenData.user_id;
    } catch (error) {
      logger.error('Failed to verify password reset token', { error });
      return null;
    }
  }

  /**
   * Mark a password reset token as used
   */
  async markTokenAsUsed(token: string): Promise<void> {
    try {
      await query(
        `UPDATE verification_tokens SET used = true WHERE token = $1`,
        [token]
      );
    } catch (error) {
      logger.error('Failed to mark token as used', { error });
    }
  }

  /**
   * Clean up expired tokens
   */
  async cleanupExpiredTokens(): Promise<number> {
    try {
      const result = await query(
        `DELETE FROM verification_tokens 
         WHERE expires_at < NOW() OR used = true`,
        []
      );

      const deletedCount = result.rowCount || 0;
      logger.info('Cleaned up expired tokens', { count: deletedCount });
      return deletedCount;
    } catch (error) {
      logger.error('Failed to cleanup expired tokens', { error });
      return 0;
    }
  }
}

export const tokenService = new TokenService();
export default tokenService;
