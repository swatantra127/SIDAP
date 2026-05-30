import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import config from '../config';
import { JWTPayload, TokenResponse } from '../types';
import logger from '../utils/logger';

export class JWTService {
  /**
   * Generate access token
   */
  generateAccessToken(payload: Omit<JWTPayload, 'type'>): string {
    const fullPayload: JWTPayload = {
      ...payload,
      type: 'access',
    };

    return jwt.sign(fullPayload, config.jwt.secret, {
      expiresIn: config.jwt.accessTokenExpiry,
      issuer: 'sidap-auth',
      jwtid: uuidv4(),
    } as any);
  }

  /**
   * Generate refresh token
   */
  generateRefreshToken(payload: Omit<JWTPayload, 'type'>): string {
    const fullPayload: JWTPayload = {
      ...payload,
      type: 'refresh',
    };

    return jwt.sign(fullPayload, config.jwt.refreshSecret, {
      expiresIn: config.jwt.refreshTokenExpiry,
      issuer: 'sidap-auth',
      jwtid: uuidv4(),
    } as any);
  }

  /**
   * Generate both access and refresh tokens
   */
  generateTokenPair(payload: Omit<JWTPayload, 'type'>): TokenResponse {
    const accessToken = this.generateAccessToken(payload);
    const refreshToken = this.generateRefreshToken(payload);

    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_in: this.getExpirySeconds(config.jwt.accessTokenExpiry),
      token_type: 'Bearer',
    };
  }

  /**
   * Verify access token
   */
  verifyAccessToken(token: string): JWTPayload {
    try {
      const decoded = jwt.verify(token, config.jwt.secret) as JWTPayload;
      
      if (decoded.type !== 'access') {
        throw new Error('Invalid token type');
      }

      return decoded;
    } catch (error) {
      logger.warn('Access token verification failed', { error });
      throw new Error('Invalid or expired access token');
    }
  }

  /**
   * Verify refresh token
   */
  verifyRefreshToken(token: string): JWTPayload {
    try {
      const decoded = jwt.verify(token, config.jwt.refreshSecret) as JWTPayload;
      
      if (decoded.type !== 'refresh') {
        throw new Error('Invalid token type');
      }

      return {
        userId: decoded.userId,
        email: decoded.email,
        roles: decoded.roles,
        type: 'refresh',
      };
    } catch (error) {
      logger.warn('Refresh token verification failed', { error });
      throw new Error('Invalid or expired refresh token');
    }
  }

  /**
   * Decode token without verification (for debugging)
   */
  decodeToken(token: string): any {
    return jwt.decode(token);
  }

  /**
   * Convert time string to seconds
   */
  private getExpirySeconds(timeString: string): number {
    const unit = timeString.slice(-1);
    const value = parseInt(timeString.slice(0, -1));

    switch (unit) {
      case 's':
        return value;
      case 'm':
        return value * 60;
      case 'h':
        return value * 60 * 60;
      case 'd':
        return value * 24 * 60 * 60;
      default:
        return 900; // Default 15 minutes
    }
  }
}

export const jwtService = new JWTService();
