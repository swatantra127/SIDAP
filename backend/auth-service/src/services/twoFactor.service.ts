import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { config } from '../config';
import logger from '../utils/logger';

/**
 * Two-Factor Authentication Service
 * Handles TOTP generation, verification, and backup codes
 */
export class TwoFactorService {
  /**
   * Generate a new 2FA secret for a user
   */
  generateSecret(email: string): { secret: string; qrCode: string; backupCodes: string[] } {
    const secret = speakeasy.generateSecret({
      name: `${config.twoFactor.issuer} (${email})`,
      issuer: config.twoFactor.issuer,
      length: 32,
    });

    if (!secret.base32) {
      throw new Error('Failed to generate 2FA secret');
    }

    // Generate backup codes
    const backupCodes = this.generateBackupCodes();

    return {
      secret: secret.base32,
      qrCode: secret.otpauth_url || '',
      backupCodes,
    };
  }

  /**
   * Generate QR code as data URL
   */
  async generateQRCode(otpauthUrl: string): Promise<string> {
    try {
      const qrCodeDataUrl = await qrcode.toDataURL(otpauthUrl);
      return qrCodeDataUrl;
    } catch (error) {
      logger.error('Failed to generate QR code', { error });
      throw new Error('Failed to generate QR code');
    }
  }

  /**
   * Verify a TOTP code
   */
  verifyToken(secret: string, token: string): boolean {
    try {
      const verified = speakeasy.totp.verify({
        secret,
        encoding: 'base32',
        token,
        window: 2, // Allow 2 steps before/after for clock skew
      });

      return verified;
    } catch (error) {
      logger.error('2FA verification error', { error });
      return false;
    }
  }

  /**
   * Generate backup codes for account recovery
   */
  generateBackupCodes(count: number = 10): string[] {
    const codes: string[] = [];
    
    for (let i = 0; i < count; i++) {
      // Generate 8-digit backup code
      const code = Math.random().toString(36).substring(2, 10).toUpperCase();
      codes.push(code);
    }

    return codes;
  }

  /**
   * Verify a backup code (should be hashed in database)
   */
  verifyBackupCode(hashedCode: string, providedCode: string): boolean {
    // In practice, you'd hash the provided code and compare
    // For now, direct comparison (backup codes should be hashed in DB)
    return hashedCode === providedCode.toUpperCase();
  }

  /**
   * Generate current TOTP for testing purposes
   */
  generateToken(secret: string): string {
    return speakeasy.totp({
      secret,
      encoding: 'base32',
    });
  }
}

export const twoFactorService = new TwoFactorService();
export default twoFactorService;
