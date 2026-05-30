import rateLimit from 'express-rate-limit';
import RedisStore from 'rate-limit-redis';
import { redisService } from '../services/redis.service';
import config from '../config';

// Create rate limiter with Redis store
export const rateLimiter = rateLimit({
  windowMs: config.rateLimit.windowMs,
  max: config.rateLimit.max,
  message: {
    status: 'error',
    error: 'Too many requests from this IP, please try again later',
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Skip rate limiting for health and metrics
  skip: (req) => req.path === '/health' || req.path === config.metrics.path,
  
  // Use Redis for distributed rate limiting (optional)
  // Uncomment if you want Redis-backed rate limiting
  /*
  store: new RedisStore({
    // @ts-ignore - Redis client type mismatch
    client: redisService['client'],
    prefix: 'rate_limit:',
  }),
  */
});
