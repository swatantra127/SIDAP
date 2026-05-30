import dotenv from 'dotenv';

dotenv.config();

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8085', 10),
  serviceName: process.env.SERVICE_NAME || 'alert-service',
  
  kafka: {
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    clientId: process.env.KAFKA_CLIENT_ID || 'alert-service',
    groupId: process.env.KAFKA_GROUP_ID || 'alert-service-group',
    topics: {
      processedData: process.env.KAFKA_TOPIC_PROCESSED_DATA || 'iot.processed-data',
      alerts: process.env.KAFKA_TOPIC_ALERTS || 'iot.alerts',
    },
  },
  
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
    database: process.env.MONGODB_DATABASE || 'sidap',
    collections: {
      rules: process.env.MONGODB_COLLECTION_RULES || 'alert_rules',
      alerts: process.env.MONGODB_COLLECTION_ALERTS || 'alerts',
    },
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    alertChannels: {
      lowLatency: process.env.REDIS_ALERT_CHANNEL_LOW_LATENCY || 'alerts:low_latency',
    },
  },
  
  alert: {
    dedupWindowSeconds: parseInt(process.env.ALERT_DEDUP_WINDOW_SECONDS || '300', 10),
    defaultCooldownMinutes: parseInt(process.env.DEFAULT_COOLDOWN_MINUTES || '5', 10),
  },
  
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'json',
  },
  
  metrics: {
    enabled: process.env.METRICS_ENABLED !== 'false',
    path: process.env.METRICS_PATH || '/metrics',
  },
};

export default config;
