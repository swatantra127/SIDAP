import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';

class RedisService {
  private client: Redis;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('✅ Redis connected');
    });

    this.client.on('error', (err) => {
      logger.error('Redis error', { error: err.message });
    });
  }

  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error: any) {
      logger.error('Redis GET error', { key, error: error.message });
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    try {
      if (ttlSeconds) {
        await this.client.setex(key, ttlSeconds, value);
      } else {
        await this.client.set(key, value);
      }
    } catch (error: any) {
      logger.error('Redis SET error', { key, error: error.message });
    }
  }

  async del(key: string): Promise<void> {
    try {
      await this.client.del(key);
    } catch (error: any) {
      logger.error('Redis DEL error', { key, error: error.message });
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.quit();
      this.isConnected = false;
      logger.info('Redis disconnected');
    } catch (error: any) {
      logger.error('Error disconnecting from Redis', { error: error.message });
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const redisService = new RedisService();
export default redisService;
