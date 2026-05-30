import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import redisService from '../services/redis.service';
import logger from '../utils/logger';
import config from '../config';

/**
 * Auth Service Rate Limiting - Defense in Depth Layer
 * 
 * NOTE: Primary rate limiting is handled at API Gateway level.
 * These are secondary, auth-specific rate limiters that protect
 * against targeted attacks on authentication endpoints.
 * 
 * Architecture:
 * - API Gateway: General rate limiting (100 req/15min per IP)
 * - Auth Service: Specific auth protections (brute force, etc.)
 */

/**
 * Create Redis store for rate limiting with error handling
 */
function createRedisStore(prefix: string) {
  try {
    return new RedisStore({
      // @ts-expect-error - Redis client from ioredis
      sendCommand: (...args: string[]) => redisService.getClient().call(...args),
      prefix,
    });
  } catch (error) {
    logger.warn('Failed to create Redis rate limit store, using memory store', { error });
    return undefined; // Falls back to memory store
  }
}

/**
 * Strict rate limiter for authentication endpoints (login, register)
 * Prevents brute force attacks on authentication
 */
export const authLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: parseInt(process.env.AUTH_RATE_LIMIT_MAX || '5', 10), // 5 attempts in production, configurable for testing
  skipSuccessfulRequests: true, // Don't count successful logins against limit
  standardHeaders: true,
  legacyHeaders: false,
  store: createRedisStore('rl:auth:'),
  handler: (req, res) => {
    logger.warn('Auth rate limit exceeded', {
      ip: req.ip,
      path: req.path,
      email: req.body?.email,
    });
    res.status(429).json({
      error: 'Too Many Attempts',
      message: 'Too many authentication attempts. Please try again after 15 minutes.',
      retryAfter: Math.floor(config.rateLimit.windowMs / 1000),
    });
  },
});

/**
 * Moderate rate limiter for password reset endpoints
 * Prevents abuse of password reset functionality
 */
export const passwordResetLimiter = rateLimit({
  windowMs: parseInt(process.env.PASSWORD_RESET_WINDOW_MS || '3600000', 10), // 1 hour
  max: parseInt(process.env.PASSWORD_RESET_RATE_LIMIT_MAX || '3', 10), // 3 attempts in production
  standardHeaders: true,
  legacyHeaders: false,
  store: createRedisStore('rl:password:'),
  handler: (req, res) => {
    logger.warn('Password reset rate limit exceeded', {
      ip: req.ip,
      email: req.body?.email,
    });
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'Too many password reset attempts. Please try again after 1 hour.',
      retryAfter: parseInt(process.env.PASSWORD_RESET_WINDOW_MS || '3600000', 10) / 1000,
    });
  },
});

/**
 * API key validation rate limiter
 * For service-to-service authentication validation
 */
export const apiKeyLimiter = rateLimit({
  windowMs: parseInt(process.env.API_KEY_RATE_LIMIT_WINDOW_MS || '60000', 10), // 1 minute
  max: parseInt(process.env.API_KEY_RATE_LIMIT_MAX || '60', 10), // 60 requests per minute
  standardHeaders: true,
  legacyHeaders: false,
  store: createRedisStore('rl:apikey:'),
  handler: (req, res) => {
    logger.warn('API key validation rate limit exceeded', {
      ip: req.ip,
    });
    res.status(429).json({
      error: 'Too Many Requests',
      message: 'API key validation rate limit exceeded.',
      retryAfter: parseInt(process.env.API_KEY_RATE_LIMIT_WINDOW_MS || '60000', 10) / 1000,
    });
  },
});
