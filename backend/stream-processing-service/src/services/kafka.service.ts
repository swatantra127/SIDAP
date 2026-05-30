import { Kafka, Consumer, Producer, EachMessagePayload, logLevel } from 'kafkajs';
import config from '../config';
import logger from '../utils/logger';
import { messagesConsumed, messageProcessingDuration } from '../utils/metrics';

class KafkaService {
  private kafka: Kafka;
  private consumer: Consumer | null = null;
  private producer: Producer | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: config.kafka.clientId,
      brokers: config.kafka.brokers,
      logLevel: logLevel.INFO,
      retry: {
        initialRetryTime: 100,
        retries: 8,
      },
    });
  }

  /**
   * Connect consumer and producer
   */
  async connect(): Promise<void> {
    try {
      // Initialize consumer
      this.consumer = this.kafka.consumer({
        groupId: config.kafka.groupId,
        sessionTimeout: 30000,
        heartbeatInterval: 3000,
        maxWaitTimeInMs: 1000,
      });

      await this.consumer.connect();
      logger.info('✅ Kafka consumer connected', {
        brokers: config.kafka.brokers,
        groupId: config.kafka.groupId,
      });

      // Initialize producer
      this.producer = this.kafka.producer({
        allowAutoTopicCreation: true,
        transactionTimeout: 30000,
      });

      await this.producer.connect();
      logger.info('✅ Kafka producer connected');

      this.isConnected = true;
    } catch (error: any) {
      logger.error('❌ Failed to connect to Kafka', { error: error.message });
      throw error;
    }
  }

  /**
   * Subscribe to topic and start consuming
   */
  async subscribe(
    topic: string,
    messageHandler: (payload: EachMessagePayload) => Promise<void>
  ): Promise<void> {
    if (!this.consumer) {
      throw new Error('Consumer not initialized');
    }

    try {
      await this.consumer.subscribe({
        topic,
        fromBeginning: false, // Only process new messages
      });

      logger.info(`📡 Subscribed to Kafka topic: ${topic}`);

      await this.consumer.run({
        autoCommit: true,
        autoCommitInterval: 5000,
        eachMessage: async (payload: EachMessagePayload) => {
          const startTime = Date.now();
          try {
            await messageHandler(payload);
            
            const duration = (Date.now() - startTime) / 1000;
            messageProcessingDuration.observe(
              { topic: payload.topic, status: 'success' },
              duration
            );
            messagesConsumed.inc({
              topic: payload.topic,
              partition: payload.partition.toString(),
              status: 'success',
            });
          } catch (error: any) {
            const duration = (Date.now() - startTime) / 1000;
            messageProcessingDuration.observe(
              { topic: payload.topic, status: 'error' },
              duration
            );
            messagesConsumed.inc({
              topic: payload.topic,
              partition: payload.partition.toString(),
              status: 'error',
            });
            
            logger.error('Error processing message', {
              topic: payload.topic,
              partition: payload.partition,
              offset: payload.message.offset,
              error: error.message,
            });
            
            // Don't throw - let consumer continue
          }
        },
      });
    } catch (error: any) {
      logger.error('Failed to subscribe to topic', { topic, error: error.message });
      throw error;
    }
  }

  /**
   * Publish message to topic
   */
  async publish(topic: string, messages: Array<{ key?: string; value: any }>): Promise<void> {
    if (!this.producer) {
      throw new Error('Producer not initialized');
    }

    try {
      await this.producer.send({
        topic,
        messages: messages.map((msg) => ({
          key: msg.key || null,
          value: JSON.stringify(msg.value),
          timestamp: Date.now().toString(),
        })),
        compression: 1, // GZIP
      });
    } catch (error: any) {
      logger.error('Failed to publish to Kafka', { topic, error: error.message });
      throw error;
    }
  }

  /**
   * Get Kafka instance for admin operations
   */
  getKafkaInstance(): Kafka {
    return this.kafka;
  }

  /**
   * Disconnect from Kafka
   */
  async disconnect(): Promise<void> {
    try {
      if (this.consumer) {
        await this.consumer.disconnect();
        logger.info('Kafka consumer disconnected');
      }
      if (this.producer) {
        await this.producer.disconnect();
        logger.info('Kafka producer disconnected');
      }
      this.isConnected = false;
    } catch (error: any) {
      logger.error('Error disconnecting from Kafka', { error: error.message });
    }
  }

  /**
   * Check if connected
   */
  isReady(): boolean {
    return this.isConnected;
  }
}

export const kafkaService = new KafkaService();
export default kafkaService;
