import Redis from 'ioredis';
import { config } from '../config';
import logger from '../utils/logger';

class RedisService {
  private client: Redis;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      keyPrefix: 'auth:',
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
      enableOfflineQueue: true, // Allow queueing commands while connecting
      lazyConnect: false, // Connect immediately
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('✅ Redis client connected', { service: 'auth-service' });
    });

    this.client.on('error', (error: Error) => {
      this.isConnected = false;
      logger.error('❌ Redis connection error', { error });
    });

    this.client.on('close', () => {
      this.isConnected = false;
      logger.warn('Redis connection closed');
    });
  }

  /**
   * Get a value from Redis
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error) {
      logger.error('Redis GET error', { error, key });
      return null;
    }
  }

  /**
   * Get a raw string value from Redis (no JSON parsing)
   */
  async getRaw(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error('Redis GET error', { error, key });
      return null;
    }
  }

  /**
   * Set a value in Redis with TTL
   */
  async set(key: string, value: any, ttlSeconds: number = 900): Promise<void> {
    try {
      await this.client.setex(key, ttlSeconds, JSON.stringify(value));
    } catch (error) {
      logger.error('Redis SET error', { error, key });
      // Don't throw - Redis is optional cache layer
    }
  }

  /**
   * Delete a key from Redis
   */
  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error) {
      logger.error('Redis DEL error', { error, key });
    }
  }

  /**
   * Delete keys by pattern
   */
  async delPattern(pattern: string): Promise<void> {
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length > 0) {
        await this.client.del(...keys);
      }
    } catch (error) {
      logger.error('Redis DEL pattern error', { error, pattern });
    }
  }

  /**
   * Check if a key exists
   */
  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      logger.error('Redis EXISTS error', { error, key });
      return false;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    await this.client.quit();
    logger.info('Redis client disconnected');
  }

  /**
   * Publish a message to a Redis channel
   */
  async publish(channel: string, message: string): Promise<void> {
    try {
      await this.client.publish(channel, message);
      logger.debug('Published message to Redis channel', { channel });
    } catch (error) {
      logger.error('Failed to publish to Redis', { error, channel });
      throw error;
    }
  }

  /**
   * Get the underlying Redis client
   * Used by rate limiting and other advanced features
   */
  getClient(): Redis {
    return this.client;
  }

  /**
   * Check if Redis is connected
   */
  isReady(): boolean {
    return this.isConnected;
  }
}

export const redisService = new RedisService();
export default redisService;
