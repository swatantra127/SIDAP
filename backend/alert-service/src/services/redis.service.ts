import Redis from 'ioredis';
import config from '../config';
import logger from '../utils/logger';

// TTL for processingId dedup keys. Must be long enough to cover the worst-case
// gap between a Redis Pub/Sub delivery and the same message arriving via Kafka
// backup (Kafka consumer lag can be several seconds under load).
const MESSAGE_DEDUP_TTL_SECONDS = 60;

class RedisService {
  private client: Redis;
  // A dedicated connection is required for pub/sub because ioredis puts a client
  // into "subscriber mode" on the first SUBSCRIBE call, after which it can only
  // use subscriber commands (SUBSCRIBE, UNSUBSCRIBE, PING). Regular GET/SET must
  // use a separate connection.
  private subscriberClient: Redis;
  private isConnected: boolean = false;

  constructor() {
    this.client = new Redis(config.redis.url, {
      keyPrefix: 'alert:',
      retryStrategy: (times: number) => Math.min(times * 50, 2000),
      maxRetriesPerRequest: 3,
      enableOfflineQueue: false,
    });

    // Subscriber client must NOT have keyPrefix — pub/sub channels are not keys
    // and the prefix would silently corrupt channel names.
    this.subscriberClient = new Redis(config.redis.url, {
      retryStrategy: (times: number) => Math.min(times * 50, 2000),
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

    this.subscriberClient.on('error', (error: Error) => {
      logger.error('❌ Redis subscriber connection error', { error: error.message });
    });
  }

  async isDuplicateAlert(ruleId: string, deviceId: string): Promise<boolean> {
    try {
      const key = `dedup:${ruleId}:${deviceId}`;
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch (error: any) {
      logger.error('Redis isDuplicate error', { error: error.message });
      return false;
    }
  }

  async markAlertSent(ruleId: string, deviceId: string, ttlSeconds: number): Promise<void> {
    try {
      const key = `dedup:${ruleId}:${deviceId}`;
      await this.client.setex(key, ttlSeconds, '1');
    } catch (error: any) {
      logger.error('Redis markAlertSent error', { error: error.message });
    }
  }

  async disconnect(): Promise<void> {
    await this.client.quit();
    await this.subscriberClient.quit();
    logger.info('Redis disconnected');
  }

  /**
   * Subscribe to a Redis Pub/Sub channel.
   * Calls handler for every message received on that channel.
   * Uses the dedicated subscriberClient — the main client is unaffected.
   */
  async subscribeToAlerts(
    channel: string,
    handler: (data: any) => Promise<void>
  ): Promise<void> {
    await this.subscriberClient.subscribe(channel);

    this.subscriberClient.on('message', async (receivedChannel: string, message: string) => {
      if (receivedChannel !== channel) return;
      try {
        const data = JSON.parse(message);
        await handler(data);
      } catch (error: any) {
        logger.error('Error handling Redis Pub/Sub message', {
          error: error.message,
          channel,
        });
      }
    });

    logger.info(`📡 Subscribed to Redis channel: ${channel}`);
  }

  /**
   * Check whether a message with this processingId has already been processed.
   * Used to deduplicate alerts that arrive via both Redis Pub/Sub and Kafka backup.
   */
  async hasProcessedMessage(processingId: string): Promise<boolean> {
    try {
      const key = `msg_dedup:${processingId}`;
      const exists = await this.client.exists(key);
      return exists === 1;
    } catch (error: any) {
      logger.error('Redis hasProcessedMessage error', { error: error.message, processingId });
      // Fail open: let the message through rather than silently dropping it.
      return false;
    }
  }

  /**
   * Mark a processingId as processed. Expires after MESSAGE_DEDUP_TTL_SECONDS,
   * which is long enough to cover worst-case Kafka consumer lag.
   */
  async markMessageProcessed(processingId: string): Promise<void> {
    try {
      const key = `msg_dedup:${processingId}`;
      await this.client.setex(key, MESSAGE_DEDUP_TTL_SECONDS, '1');
    } catch (error: any) {
      // Non-fatal: worst case the alert is processed twice, which the
      // rule-level cooldown dedup in handleTriggeredAlert will catch.
      logger.error('Redis markMessageProcessed error', { error: error.message, processingId });
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const redisService = new RedisService();
export default redisService;
