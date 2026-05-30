import { Kafka, Admin, ITopicConfig } from 'kafkajs';
import logger from './logger';
import { KAFKA_TOPICS } from '../config/kafka.topics';

/**
 * Kafka Admin Utility
 * Creates topics with proper partition configuration if they don't exist
 */
class KafkaAdminService {
  private kafka: Kafka;
  private admin: Admin | null = null;

  constructor(kafka: Kafka) {
    this.kafka = kafka;
  }

  async connect(): Promise<void> {
    try {
      this.admin = this.kafka.admin();
      await this.admin.connect();
      logger.info('✅ Kafka admin connected');
    } catch (error) {
      logger.error('❌ Failed to connect Kafka admin', { error });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    if (this.admin) {
      await this.admin.disconnect();
      logger.info('Kafka admin disconnected');
    }
  }

  /**
   * Create all required topics with partition configuration
   */
  async createTopics(): Promise<void> {
    if (!this.admin) {
      throw new Error('Admin not connected');
    }

    try {
      // Get list of existing topics
      const existingTopics = await this.admin.listTopics();
      
      logger.info('📋 Checking Kafka topics...', {
        existing: existingTopics.length,
      });

      // Prepare topics to create
      const topicsToCreate: ITopicConfig[] = [];
      const topicsToCheck: string[] = [];

      for (const [_key, config] of Object.entries(KAFKA_TOPICS)) {
        if (existingTopics.includes(config.name)) {
          topicsToCheck.push(config.name);
        } else {
          topicsToCreate.push({
            topic: config.name,
            numPartitions: config.numPartitions,
            replicationFactor: config.replicationFactor,
            configEntries: config.configEntries,
          });
          logger.info(`  → ${config.name} will be created (${config.numPartitions} partitions)`);
        }
      }

      // Create missing topics
      if (topicsToCreate.length > 0) {
        const result = await this.admin.createTopics({
          topics: topicsToCreate,
          waitForLeaders: true,
          timeout: 10000,
        });

        if (result) {
          logger.info(`✅ Created ${topicsToCreate.length} Kafka topics`, {
            topics: topicsToCreate.map(t => t.topic),
          });
        } else {
          logger.warn('⚠️  Topics may already exist or creation failed');
        }
      }

      // Verify existing topics have correct partition count
      if (topicsToCheck.length > 0) {
        await this.verifyTopicPartitions(topicsToCheck);
      }

      // Log final state
      await this.logTopicSummary();

    } catch (error: any) {
      logger.error('❌ Failed to create Kafka topics', { error: error.message });
      throw error;
    }
  }

  /**
   * Verify that existing topics have the expected partition count
   */
  private async verifyTopicPartitions(topics: string[]): Promise<void> {
    if (!this.admin) return;

    try {
      const metadata = await this.admin.fetchTopicMetadata({ topics });
      
      for (const topicMeta of metadata.topics) {
        const expectedConfig = Object.values(KAFKA_TOPICS).find(
          t => t.name === topicMeta.name
        );

        if (expectedConfig) {
          const actualPartitions = topicMeta.partitions.length;
          const expectedPartitions = expectedConfig.numPartitions;

          if (actualPartitions !== expectedPartitions) {
            logger.warn(`⚠️  Topic partition mismatch: ${topicMeta.name}`, {
              actual: actualPartitions,
              expected: expectedPartitions,
              message: 'Consider recreating the topic with correct partition count',
            });
          } else {
            logger.info(`  ✓ ${topicMeta.name}: ${actualPartitions} partitions (correct)`);
          }
        }
      }
    } catch (error) {
      logger.error('Failed to verify topic partitions', { error });
    }
  }

  /**
   * Log summary of all topics
   */
  private async logTopicSummary(): Promise<void> {
    if (!this.admin) return;

    try {
      const topics = Object.values(KAFKA_TOPICS).map(t => t.name);
      const metadata = await this.admin.fetchTopicMetadata({ topics });

      logger.info('');
      logger.info('════════════════════════════════════════════════════');
      logger.info('  Kafka Topic Configuration Summary');
      logger.info('════════════════════════════════════════════════════');
      
      for (const topicMeta of metadata.topics) {
        logger.info(`  ${topicMeta.name}:`);
        logger.info(`    Partitions: ${topicMeta.partitions.length}`);
        logger.info(`    Purpose: ${this.getTopicPurpose(topicMeta.name)}`);
      }
      
      logger.info('');
      logger.info('  Partitioning Strategy:');
      logger.info('    Key: deviceId');
      logger.info('    Routing: hash(deviceId) % partitions');
      logger.info('    Ordering: Guaranteed per device');
      logger.info('    Parallelism: Up to N partitions');
      logger.info('════════════════════════════════════════════════════');
      logger.info('');
    } catch (error) {
      // Non-critical, just skip logging
    }
  }

  private getTopicPurpose(topicName: string): string {
    const purposes: Record<string, string> = {
      'sensor.data.raw': 'Raw sensor data from IoT devices',
      'sensor.data.processed': 'Validated and enriched sensor data',
      'alerts.triggered': 'Alert events when thresholds exceeded',
      'system.events': 'System-wide events and notifications',
    };
    return purposes[topicName] || 'Unknown';
  }
}

/**
 * Initialize Kafka topics before starting services
 */
export async function initializeKafkaTopics(kafka: Kafka): Promise<void> {
  const adminService = new KafkaAdminService(kafka);
  
  try {
    await adminService.connect();
    await adminService.createTopics();
  } catch (error) {
    logger.error('Failed to initialize Kafka topics', { error });
    throw error;
  } finally {
    await adminService.disconnect();
  }
}

export default KafkaAdminService;
