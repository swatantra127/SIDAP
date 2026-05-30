import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';
import { redisOperationDuration } from '../utils/metrics';
import { SensorData } from '../types';
import crypto from 'crypto';

class RedisService {
  private client: Redis;
  private subscriber: Redis | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      keyPrefix: config.redis.keyPrefix,
      retryStrategy: (times) => {
        const delay = Math.min(times * 50, 2000);
        return delay;
      },
      maxRetriesPerRequest: 3,
    });

    this.client.on('connect', () => {
      this.isConnected = true;
      logger.info('✅ Redis client connected', { url: config.redis.url });
    });

    this.client.on('error', (error) => {
      this.isConnected = false;
      logger.error('❌ Redis connection error', { error });
    });

    this.client.on('close', () => {
      this.isConnected = false;
      logger.warn('Redis connection closed');
    });
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
    logger.info('Redis client disconnected');
  }

  // Store latest device reading
  async storeLatestReading(deviceId: string, data: SensorData): Promise<void> {
    const end = redisOperationDuration.startTimer({ operation: 'set' });
    
    try {
      const key = `device:${deviceId}:latest`;
      await this.client.setex(key, config.redis.ttl, JSON.stringify(data));
      
      logger.debug('Stored latest reading in Redis', { deviceId });
    } catch (error) {
      logger.error('Failed to store latest reading', { error, deviceId });
      // Don't throw - Redis is optional
    } finally {
      end();
    }
  }

  // Check for duplicate data (deduplication)
  async checkDuplicate(data: SensorData): Promise<boolean> {
    if (!config.deduplication.enabled) {
      return false;
    }

    const end = redisOperationDuration.startTimer({ operation: 'get' });
    
    try {
      // Create hash of the data
      const hash = crypto
        .createHash('sha256')
        .update(JSON.stringify({
          deviceId: data.deviceId,
          sensorType: data.sensorType,
          value: data.value,
          timestamp: data.timestamp,
        }))
        .digest('hex');

      const key = `dedup:${hash}`;
      const exists = await this.client.exists(key);

      if (exists) {
        logger.warn('Duplicate data detected', { deviceId: data.deviceId, hash });
        return true;
      }

      // Store hash for deduplication window
      await this.client.setex(key, config.deduplication.ttl, '1');
      return false;
    } catch (error) {
      logger.error('Failed to check duplicate', { error });
      // On error, allow the data through
      return false;
    } finally {
      end();
    }
  }

  // Increment device counter
  async incrementDeviceCounter(deviceId: string): Promise<number> {
    const end = redisOperationDuration.startTimer({ operation: 'incr' });
    
    try {
      const key = `device:${deviceId}:count`;
      return await this.client.incr(key);
    } catch (error) {
      logger.error('Failed to increment counter', { error, deviceId });
      return 0;
    } finally {
      end();
    }
  }

  // Get device statistics
  async getDeviceStats(deviceId: string): Promise<any> {
    const end = redisOperationDuration.startTimer({ operation: 'get' });
    
    try {
      const [latest, count] = await Promise.all([
        this.client.get(`device:${deviceId}:latest`),
        this.client.get(`device:${deviceId}:count`),
      ]);

      return {
        latestReading: latest ? JSON.parse(latest) : null,
        totalCount: count ? parseInt(count, 10) : 0,
      };
    } catch (error) {
      logger.error('Failed to get device stats', { error, deviceId });
      return null;
    } finally {
      end();
    }
  }

  getConnectionStatus(): 'connected' | 'disconnected' {
    return this.isConnected ? 'connected' : 'disconnected';
  }

  async ping(): Promise<boolean> {
    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch (error) {
      return false;
    }
  }

  // Generic get
  async get(key: string): Promise<string | null> {
    try {
      return await this.client.get(key);
    } catch (error) {
      logger.error('Failed to get key from Redis', { error, key });
      return null;
    }
  }

  // Generic setex
  async setex(key: string, ttl: number, value: string): Promise<void> {
    try {
      await this.client.setex(key, ttl, value);
    } catch (error) {
      logger.error('Failed to set key in Redis', { error, key });
    }
  }

  // Generic delete
  async del(key: string | string[]): Promise<void> {
    try {
      if (Array.isArray(key)) {
        if (key.length > 0) {
          await this.client.del(...key);
        }
      } else {
        await this.client.del(key);
      }
    } catch (error) {
      logger.error('Failed to delete key from Redis', { error, key });
    }
  }

  // Subscribe to a channel
  async subscribe(channel: string, callback: (message: string) => void): Promise<void> {
    try {
      // Create a separate connection for subscription
      if (!this.subscriber) {
        this.subscriber = new Redis(config.redis.url, {
          keyPrefix: config.redis.keyPrefix,
        });
        
        this.subscriber.on('error', (error) => {
          logger.error('Redis subscriber error', { error });
        });
      }

      this.subscriber.subscribe(channel, (err) => {
        if (err) {
          logger.error('Failed to subscribe to channel', { error: err, channel });
        } else {
          logger.info('Subscribed to Redis channel', { channel });
        }
      });

      this.subscriber.on('message', (chan, message) => {
        if (chan === channel) {
          callback(message);
        }
      });
    } catch (error) {
      logger.error('Failed to set up subscription', { error, channel });
      throw error;
    }
  }

  // Publish to a channel
  async publish(channel: string, message: string): Promise<void> {
    try {
      await this.client.publish(channel, message);
      logger.debug('Published message to Redis channel', { channel });
    } catch (error) {
      logger.error('Failed to publish to Redis', { error, channel });
      throw error;
    }
  }
}

export const redisService = new RedisService();
export default redisService;
