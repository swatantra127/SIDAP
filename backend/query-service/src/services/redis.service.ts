import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';
import { cacheHits, cacheMisses } from '../utils/metrics';

class RedisService {
  private client: Redis;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      keyPrefix: 'query:',
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('✅ Redis connected');
    });

    this.client.on('error', (error: Error) => {
      this.isConnected = false;
      logger.error('❌ Redis connection error', { error: error.message });
    });

    this.client.on('close', () => {
      this.isConnected = false;
      logger.warn('Redis connection closed');
    });
  }

  /**
   * Get cached query result
   */
  async getCachedQuery(cacheKey: string): Promise<any | null> {
    try {
      const value = await this.client.get(cacheKey);
      
      if (value) {
        cacheHits.inc({ cache_type: 'redis' });
        logger.debug('Cache hit', { cacheKey });
        return JSON.parse(value);
      }
      
      cacheMisses.inc({ cache_type: 'redis' });
      logger.debug('Cache miss', { cacheKey });
      return null;
    } catch (error: any) {
      logger.error('Redis GET error', { error: error.message, cacheKey });
      return null;
    }
  }

  /**
   * Cache query result
   */
  async cacheQuery(cacheKey: string, data: any, ttl?: number): Promise<void> {
    try {
      const cacheTtl = ttl || config.redis.cacheTtl;
      await this.client.setex(cacheKey, cacheTtl, JSON.stringify(data));
      logger.debug('Cached query result', { cacheKey, ttl: cacheTtl });
    } catch (error: any) {
      logger.error('Redis SETEX error', { error: error.message, cacheKey });
    }
  }

  /**
   * Generate cache key from query parameters
   */
  generateCacheKey(prefix: string, params: Record<string, any>): string {
    const sortedParams = Object.keys(params)
      .sort()
      .reduce((acc, key) => {
        acc[key] = params[key];
        return acc;
      }, {} as Record<string, any>);
    
    return `${prefix}:${JSON.stringify(sortedParams)}`;
  }

  /**
   * Invalidate cache by pattern
   */
  async invalidatePattern(pattern: string): Promise<number> {
    try {
      const keys = await this.client.keys(`query:${pattern}`);
      if (keys.length > 0) {
        const deleted = await this.client.del(...keys);
        logger.info('Invalidated cache keys', { pattern, count: deleted });
        return deleted;
      }
      return 0;
    } catch (error: any) {
      logger.error('Failed to invalidate cache', { error: error.message, pattern });
      return 0;
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
    logger.info('Redis disconnected');
  }
}

export const redisService = new RedisService();
export default redisService;
