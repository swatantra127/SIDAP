import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import { Request, Response } from 'express';
import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';

/**
 * Initialize Redis client for rate limiting
 */
export const initializeRateLimitRedis = (redis: Redis) => {
  const sendCommand: any = async (...args: any[]) => {
    return await (redis as any).call(...(args as [any, ...any[]]));
  };
  return { sendCommand };
};

/**
 * Global rate limiter - Primary defense at gateway level
 * Applies to all requests regardless of authentication
 * Prevents DDoS and general abuse
 */
export const createGlobalLimiter = (redis: Redis) => {
  return rateLimit({
    windowMs: config.rateLimit.windowMs, // 15 minutes
    max: config.rateLimit.maxRequests, // 100 requests per window per IP
    standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    store: new RedisStore({
      sendCommand: (async (...args: any[]) => await (redis as any).call(...(args as [any, ...any[]]))) as any,
      prefix: 'rl:global:',
    }),
    keyGenerator: (req: Request) => {
      // Use IP address as key
      return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req: Request, res: Response) => {
      logger.warn('Global rate limit exceeded', {
        ip: req.ip,
        path: req.path,
        method: req.method,
      });
      res.status(429).json({
        status: 'error',
        error: 'Too Many Requests',
        message: 'You have exceeded the rate limit. Please try again later.',
        retryAfter: Math.ceil(config.rateLimit.windowMs / 1000),
      });
    },
  });
};

/**
 * Authenticated user rate limiter - More generous limits for logged-in users
 * Applied after authentication middleware
 */
export const createAuthenticatedLimiter = (redis: Redis) => {
  return rateLimit({
    windowMs: 60 * 60 * 1000, // 1 hour
    max: 1000, // 1000 requests per hour for authenticated users
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: false,
    store: new RedisStore({
      sendCommand: (async (...args: any[]) => await (redis as any).call(...(args as [any, ...any[]]))) as any,
      prefix: 'rl:auth:',
    }),
    keyGenerator: (req: Request) => {
      // Use user ID from JWT token
      const user = (req as any).user;
      if (user && user.userId) {
        return `user:${user.userId}`;
      }
      // Fallback to IP if no user (shouldn't happen after auth middleware)
      return req.ip || req.socket.remoteAddress || 'unknown';
    },
    skip: (req: Request) => {
      // Skip if no authenticated user (let global limiter handle it)
      const user = (req as any).user;
      return !user || !user.userId;
    },
    handler: (req: Request, res: Response) => {
      const user = (req as any).user;
      logger.warn('Authenticated user rate limit exceeded', {
        userId: user?.userId,
        ip: req.ip,
        path: req.path,
      });
      res.status(429).json({
        status: 'error',
        error: 'Too Many Requests',
        message: 'You have exceeded your hourly rate limit. Please try again later.',
        retryAfter: 3600,
      });
    },
  });
};

/**
 * Ingestion endpoint rate limiter - High limits for IoT device data
 * IoT devices send data frequently
 */
export const createIngestionLimiter = (redis: Redis) => {
  return rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: parseInt(process.env.INGESTION_RATE_LIMIT_MAX || process.env.RATE_LIMIT_MAX || '100'), // override via env for load testing
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      sendCommand: (async (...args: any[]) => await (redis as any).call(...(args as [any, ...any[]]))) as any,
      prefix: 'rl:ingest:',
    }),
    keyGenerator: (req: Request) => {
      // Key by API key header — body is not parsed at gateway level (stream proxy),
      // so req.body.deviceId is always undefined. In production each device has its
      // own API key, so keying by API key achieves per-device rate limiting.
      const apiKey = req.headers['x-api-key'];
      if (apiKey) {
        return `apikey:${Array.isArray(apiKey) ? apiKey[0] : apiKey}`;
      }
      return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req: Request, res: Response) => {
      logger.warn('Ingestion rate limit exceeded', {
        deviceId: req.body?.deviceId || req.query?.deviceId,
        ip: req.ip,
      });
      res.status(429).json({
        status: 'error',
        error: 'Too Many Requests',
        message: 'Device ingestion rate limit exceeded. Slow down data transmission.',
        retryAfter: 60,
      });
    },
  });
};

/**
 * Query endpoint rate limiter - Moderate limits for data queries
 * Prevents expensive query abuse
 */
export const createQueryLimiter = (redis: Redis) => {
  return rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 30, // 30 queries per minute
    standardHeaders: true,
    legacyHeaders: false,
    store: new RedisStore({
      sendCommand: (async (...args: any[]) => await (redis as any).call(...(args as [any, ...any[]]))) as any,
      prefix: 'rl:query:',
    }),
    keyGenerator: (req: Request) => {
      const user = (req as any).user;
      if (user && user.userId) {
        return `user:${user.userId}`;
      }
      return req.ip || req.socket.remoteAddress || 'unknown';
    },
    handler: (req: Request, res: Response) => {
      logger.warn('Query rate limit exceeded', {
        userId: (req as any).user?.userId,
        ip: req.ip,
      });
      res.status(429).json({
        status: 'error',
        error: 'Too Many Requests',
        message: 'Query rate limit exceeded. Please wait before making more requests.',
        retryAfter: 60,
      });
    },
  });
};
