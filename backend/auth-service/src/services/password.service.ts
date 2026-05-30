import crypto from 'crypto';
import config from '../config';
import { getBcryptWorkerPool } from '../workers/bcrypt-pool';

const SALT_ROUNDS = parseInt(process.env.BCRYPT_SALT_ROUNDS || '12', 10);

export class PasswordService {
  /**
   * Hash password using bcrypt (via worker pool for better performance)
   */
  async hashPassword(password: string): Promise<string> {
    const workerPool = getBcryptWorkerPool();
    return await workerPool.hash(password, SALT_ROUNDS);
  }

  /**
   * Verify password against hash (via worker pool for better performance)
   */
  async verifyPassword(password: string, hash: string): Promise<boolean> {
    const workerPool = getBcryptWorkerPool();
    return await workerPool.compare(password, hash);
  }

  /**
   * Validate password against policy
   */
  validatePassword(password: string): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (password.length < config.password.minLength) {
      errors.push(`Password must be at least ${config.password.minLength} characters long`);
    }

    if (config.password.requireUppercase && !/[A-Z]/.test(password)) {
      errors.push('Password must contain at least one uppercase letter');
    }

    if (config.password.requireLowercase && !/[a-z]/.test(password)) {
      errors.push('Password must contain at least one lowercase letter');
    }

    if (config.password.requireNumber && !/\d/.test(password)) {
      errors.push('Password must contain at least one number');
    }

    if (config.password.requireSpecial && !/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
      errors.push('Password must contain at least one special character');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  /**
   * Generate random token for password reset, email verification, etc.
   */
  generateToken(length: number = 32): string {
    return crypto.randomBytes(length).toString('hex');
  }

  /**
   * Hash token for storage (prevents token leakage from DB)
   */
  hashToken(token: string): string {
    return crypto.createHash('sha256').update(token).digest('hex');
  }

  /**
   * Generate API key
   */
  generateApiKey(): string {
    // Format: sidap_live_xxxxxxxxxxxxxxxxxxxx
    const prefix = 'sidap_live_';
    const randomPart = crypto.randomBytes(24).toString('hex');
    return prefix + randomPart;
  }

  /**
   * Hash API key for storage
   */
  hashApiKey(apiKey: string): string {
    return crypto.createHash('sha256').update(apiKey).digest('hex');
  }

  /**
   * Get API key prefix for display
   */
  getApiKeyPrefix(apiKey: string): string {
    return apiKey.substring(0, 15) + '...';
  }
}

export const passwordService = new PasswordService();
