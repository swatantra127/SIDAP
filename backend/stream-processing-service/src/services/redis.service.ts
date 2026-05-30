import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';

class RedisService {
  private client: Redis;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      keyPrefix: 'stream:',
      retryStrategy: (times: number) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('✅ Redis connected', { service: 'stream-processing' });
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
   * Get a value from Redis
   */
  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.client.get(key);
      if (!value) return null;
      return JSON.parse(value) as T;
    } catch (error: any) {
      logger.error('Redis GET error', { error: error.message, key });
      return null;
    }
  }

  /**
   * Set a value in Redis with expiration
   */
  async setex(key: string, ttl: number, value: any): Promise<void> {
    try {
      await this.client.setex(key, ttl, JSON.stringify(value));
    } catch (error: any) {
      logger.error('Redis SETEX error', { error: error.message, key });
      throw error;
    }
  }

  /**
   * Set a value in Redis
   */
  async set(key: string, value: any): Promise<void> {
    try {
      await this.client.set(key, JSON.stringify(value));
    } catch (error: any) {
      logger.error('Redis SET error', { error: error.message, key });
      throw error;
    }
  }

  /**
   * Delete a key
   */
  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error: any) {
      logger.error('Redis DEL error', { error: error.message, key });
    }
  }

  /**
   * Increment a counter
   */
  async incr(key: string): Promise<number> {
    try {
      return await this.client.incr(key);
    } catch (error: any) {
      logger.error('Redis INCR error', { error: error.message, key });
      throw error;
    }
  }

  /**
   * Store latest reading for a device (for quick lookups)
   */
  async storeLatestReading(deviceId: string, data: any): Promise<void> {
    const key = `latest:${deviceId}`;
    await this.setex(key, 3600, data); // 1 hour TTL
  }

  /**
   * Get latest reading for a device
   */
  async getLatestReading(deviceId: string): Promise<any | null> {
    const key = `latest:${deviceId}`;
    return await this.get(key);
  }

  /**
   * Check if connected
   */
  isReady(): boolean {
    return this.isConnected;
  }

  /**
   * Publish a message to a Redis Pub/Sub channel
   * Used for low-latency alert delivery (sub-millisecond)
   */
  async publish(channel: string, message: any): Promise<void> {
    try {
      await this.client.publish(channel, JSON.stringify(message));
    } catch (error: any) {
      logger.error('Redis PUBLISH error', { error: error.message, channel });
      throw error;
    }
  }

  /**
   * Disconnect from Redis
   */
  async disconnect(): Promise<void> {
    await this.client.quit();
    logger.info('Redis disconnected');
  }
}

export const redisService = new RedisService();
export default redisService;
