/**
 * Kafka Topic Configuration for SIDAP
 * 
 * This module defines the topic structure with partition configuration.
 * Partitioning Strategy:
 * - Messages are keyed by deviceId
 * - Same device always goes to same partition (maintains ordering)
 * - Multiple devices can be processed in parallel across partitions
 */

export interface TopicConfig {
  name: string;
  numPartitions: number;
  replicationFactor: number;
  configEntries?: Array<{ name: string; value: string }>;
}

export const KAFKA_TOPICS: Record<string, TopicConfig> = {
  // High-volume sensor data topics (6 partitions for parallel processing)
  SENSOR_DATA_RAW: {
    name: 'sensor.data.raw',
    numPartitions: 6,
    replicationFactor: 1,
    configEntries: [
      { name: 'retention.ms', value: '604800000' }, // 7 days
      { name: 'compression.type', value: 'snappy' },
      { name: 'min.insync.replicas', value: '1' },
      { name: 'cleanup.policy', value: 'delete' },
    ],
  },
  
  SENSOR_DATA_PROCESSED: {
    name: 'sensor.data.processed',
    numPartitions: 6,
    replicationFactor: 1,
    configEntries: [
      { name: 'retention.ms', value: '604800000' }, // 7 days
      { name: 'compression.type', value: 'snappy' },
      { name: 'min.insync.replicas', value: '1' },
      { name: 'cleanup.policy', value: 'delete' },
    ],
  },
  
  // Medium-volume alert topics (2 partitions)
  ALERTS_TRIGGERED: {
    name: 'alerts.triggered',
    numPartitions: 2,
    replicationFactor: 1,
    configEntries: [
      { name: 'retention.ms', value: '2592000000' }, // 30 days (compliance)
      { name: 'compression.type', value: 'snappy' },
      { name: 'min.insync.replicas', value: '1' },
    ],
  },
  
  // Low-volume system events (1 partition)
  SYSTEM_EVENTS: {
    name: 'system.events',
    numPartitions: 1,
    replicationFactor: 1,
    configEntries: [
      { name: 'retention.ms', value: '2592000000' }, // 30 days
      { name: 'compression.type', value: 'snappy' },
    ],
  },
};

/**
 * Partition Assignment Strategy
 * 
 * For sensor data topics:
 * - Key: deviceId
 * - Partitioner: hash(deviceId) % numPartitions
 * - Result: Consistent routing per device
 * 
 * Example with 6 partitions:
 * - device-123 → partition 0 (always)
 * - device-456 → partition 3 (always)
 * - device-789 → partition 5 (always)
 * 
 * Benefits:
 * 1. Message ordering preserved per device
 * 2. Parallel processing across devices
 * 3. Consumer group can scale up to N partitions
 * 4. Load balancing across partitions
 * 
 * Consumer Scaling:
 * - 1 consumer: handles all 6 partitions
 * - 2 consumers: 3 partitions each
 * - 6 consumers: 1 partition each (max efficiency)
 * - >6 consumers: some idle (wasted resources)
 */

export const PARTITION_STRATEGY = {
  description: 'Hash-based partitioning by deviceId',
  keyField: 'deviceId',
  algorithm: 'murmur2',
  maxConsumersPerTopic: {
    [KAFKA_TOPICS.SENSOR_DATA_RAW.name]: 6,
    [KAFKA_TOPICS.SENSOR_DATA_PROCESSED.name]: 6,
    [KAFKA_TOPICS.ALERTS_TRIGGERED.name]: 2,
    [KAFKA_TOPICS.SYSTEM_EVENTS.name]: 1,
  },
} as const;
