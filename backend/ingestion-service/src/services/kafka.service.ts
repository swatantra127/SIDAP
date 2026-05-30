import { Kafka, Producer, logLevel } from 'kafkajs';
import config from '../config';
import logger from '../utils/logger';
import { kafkaPublishDuration, dataIngestionErrors } from '../utils/metrics';
import { EnrichedSensorData } from '../types';

class KafkaService {
  private kafka: Kafka;
  private producer: Producer;
  private isConnected: boolean = false;

  constructor() {
    this.kafka = new Kafka({
      clientId: config.kafka.clientId,
      brokers: config.kafka.brokers,
      retry: {
        retries: config.kafka.retries,
        initialRetryTime: config.kafka.retryTime,
        maxRetryTime: 30000,
      },
      logLevel: logLevel.WARN,
    });
    
    this.producer = this.kafka.producer({
      allowAutoTopicCreation: false,
      transactionTimeout: 30000,
    });
  }

  async connect(): Promise<void> {
    try {
      await this.producer.connect();
      this.isConnected = true;
      logger.info('✅ Kafka producer connected', {
        brokers: config.kafka.brokers,
        clientId: config.kafka.clientId,
      });
    } catch (error) {
      this.isConnected = false;
      logger.error('❌ Failed to connect to Kafka', { error });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      await this.producer.disconnect();
      this.isConnected = false;
      logger.info('Kafka producer disconnected');
    } catch (error) {
      logger.error('Error disconnecting Kafka producer', { error });
    }
  }

  async publishMessage(data: EnrichedSensorData): Promise<void> {
    const end = kafkaPublishDuration.startTimer();
    
    try {
      if (!this.isConnected) {
        throw new Error('Kafka producer not connected');
      }

      await this.producer.send({
        topic: config.kafka.topic,
        messages: [
          {
            key: data.deviceId,
            value: JSON.stringify(data),
            timestamp: Date.now().toString(),
            headers: {
              'content-type': 'application/json',
              'sensor-type': data.sensorType,
            },
          },
        ],
      });

      logger.debug('Published message to Kafka', {
        deviceId: data.deviceId,
        topic: config.kafka.topic,
      });
    } catch (error) {
      dataIngestionErrors.inc({ error_type: 'kafka_publish_failed' });
      logger.error('Failed to publish to Kafka', { error, deviceId: data.deviceId });
      throw error;
    } finally {
      end();
    }
  }

  async publishBatch(dataArray: EnrichedSensorData[]): Promise<void> {
    const end = kafkaPublishDuration.startTimer();
    
    try {
      if (!this.isConnected) {
        throw new Error('Kafka producer not connected');
      }

      const messages = dataArray.map((data) => ({
        key: data.deviceId,
        value: JSON.stringify(data),
        timestamp: Date.now().toString(),
        headers: {
          'content-type': 'application/json',
          'sensor-type': data.sensorType,
        },
      }));

      await this.producer.send({
        topic: config.kafka.topic,
        messages,
      });

      logger.info('Published batch to Kafka', {
        count: dataArray.length,
        topic: config.kafka.topic,
      });
    } catch (error) {
      dataIngestionErrors.inc({ error_type: 'kafka_batch_publish_failed' });
      logger.error('Failed to publish batch to Kafka', { error, count: dataArray.length });
      throw error;
    } finally {
      end();
    }
  }

  getConnectionStatus(): 'connected' | 'disconnected' {
    return this.isConnected ? 'connected' : 'disconnected';
  }
}

export const kafkaService = new KafkaService();
export default kafkaService;
