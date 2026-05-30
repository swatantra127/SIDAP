import dotenv from 'dotenv';

dotenv.config();

const config = {
  // Service
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8083', 10),
  serviceName: process.env.SERVICE_NAME || 'stream-processing-service',
  
  // Kafka
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    clientId: process.env.KAFKA_CLIENT_ID || 'stream-processor',
    groupId: process.env.KAFKA_GROUP_ID || 'stream-processing-group',
    topics: {
      rawData: process.env.KAFKA_TOPIC_RAW_DATA || 'iot.raw-data',
      processedData: process.env.KAFKA_TOPIC_PROCESSED_DATA || 'iot.processed-data',
      aggregatedData: process.env.KAFKA_TOPIC_AGGREGATED_DATA || 'iot.aggregated-data',
    },
  },
  
  // MongoDB
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
    database: process.env.MONGODB_DATABASE || 'sidap',
    collections: {
      raw: process.env.MONGODB_COLLECTION_RAW || 'sensor_data_raw',
      aggregated: process.env.MONGODB_COLLECTION_AGGREGATED || 'sensor_data_aggregated',
    },
  },
  
  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    alertChannels: {
      lowLatency: process.env.REDIS_ALERT_CHANNEL_LOW_LATENCY || 'alerts:low_latency',
    },
  },
  
  // Processing
  processing: {
    batchSize: parseInt(process.env.BATCH_SIZE || '100', 10),
    batchTimeoutMs: parseInt(process.env.BATCH_TIMEOUT_MS || '5000', 10),
    aggregationWindowMs: parseInt(process.env.AGGREGATION_WINDOW_MS || '60000', 10),
    maxRetries: parseInt(process.env.MAX_RETRIES || '3', 10),
  },
  
  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'json',
  },
  
  // Metrics
  metrics: {
    enabled: process.env.METRICS_ENABLED !== 'false',
    path: process.env.METRICS_PATH || '/metrics',
  },
};

export default config;
