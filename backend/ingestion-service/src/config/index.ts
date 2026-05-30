import dotenv from 'dotenv';

dotenv.config();

export const config = {
  // Server
  port: parseInt(process.env.PORT || '8081', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  
  // Kafka
  kafka: {
    clientId: process.env.KAFKA_CLIENT_ID || 'sidap-ingestion',
    brokers: (process.env.KAFKA_BROKERS || 'localhost:9092').split(','),
    topic: process.env.KAFKA_TOPIC || 'iot.raw-data',
    retries: parseInt(process.env.KAFKA_RETRIES || '5', 10),
    retryTime: parseInt(process.env.KAFKA_RETRY_TIME || '300', 10),
    compression: process.env.KAFKA_COMPRESSION || 'gzip', // gzip, snappy, lz4
  },
  
  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'sidap:',
    ttl: parseInt(process.env.REDIS_TTL || '3600', 10), // 1 hour
  },
  
  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10), // 1 minute
    max: parseInt(process.env.RATE_LIMIT_MAX || '1000', 10),
  },
  
  // Authentication
  auth: {
    serviceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:8082',
    apiKeyHeader: process.env.API_KEY_HEADER || 'X-API-Key',
    cacheEnabled: process.env.AUTH_CACHE_ENABLED !== 'false',
    cacheTtl: parseInt(process.env.AUTH_CACHE_TTL || '300', 10), // 5 minutes
  },
  
  // Deduplication
  deduplication: {
    enabled: process.env.DEDUP_ENABLED !== 'false',
    ttl: parseInt(process.env.DEDUP_TTL || '300', 10), // 5 minutes
  },
  
  // Batch Processing
  batch: {
    maxSize: parseInt(process.env.BATCH_MAX_SIZE || '1000', 10),
    maxPayloadSize: parseInt(process.env.BATCH_MAX_PAYLOAD_SIZE || '10485760', 10), // 10MB
  },
  
  // Monitoring
  metrics: {
    enabled: process.env.METRICS_ENABLED !== 'false',
    path: process.env.METRICS_PATH || '/metrics',
  },
  
  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'json', // json or pretty
  },
  
  // Service Info
  service: {
    name: 'sidap-ingestion-service',
    version: '1.0.0',
  },
};

export default config;
