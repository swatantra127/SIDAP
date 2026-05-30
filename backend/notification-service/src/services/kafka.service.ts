import { Kafka, Consumer, logLevel } from 'kafkajs';
import config from '../config';
import logger from '../utils/logger';

class KafkaService {
  private kafka: Kafka;
  private consumer: Consumer | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: config.kafka.clientId,
      brokers: config.kafka.brokers,
      logLevel: logLevel.INFO,
      retry: { initialRetryTime: 100, retries: 8 },
    });
  }

  async connect(): Promise<void> {
    try {
      this.consumer = this.kafka.consumer({
        groupId: config.kafka.groupId,
        sessionTimeout: 30000,
        heartbeatInterval: 3000,
      });

      await this.consumer.connect();
      logger.info('✅ Kafka consumer connected');
      this.isConnected = true;
    } catch (error: any) {
      logger.error('❌ Failed to connect to Kafka', { error: error.message });
      throw error;
    }
  }

  async subscribe(topic: string, handler: (message: any) => Promise<void>): Promise<void> {
    if (!this.consumer) throw new Error('Consumer not initialized');
    
    await this.consumer.subscribe({ topic, fromBeginning: false });
    logger.info(`📡 Subscribed to Kafka topic: ${topic}`);

    await this.consumer.run({
      autoCommit: true,
      eachMessage: async ({ topic, partition, message }) => {
        try {
          if (!message.value) return;
          const data = JSON.parse(message.value.toString());
          await handler(data);
        } catch (error: any) {
          logger.error('Error processing Kafka message', {
            topic,
            partition,
            offset: message.offset,
            error: error.message,
          });
        }
      },
    });
  }

  async disconnect(): Promise<void> {
    try {
      if (this.consumer) await this.consumer.disconnect();
      this.isConnected = false;
      logger.info('Kafka disconnected');
    } catch (error: any) {
      logger.error('Error disconnecting from Kafka', { error: error.message });
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const kafkaService = new KafkaService();
export default kafkaService;
