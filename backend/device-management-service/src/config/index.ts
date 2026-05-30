import dotenv from 'dotenv';

dotenv.config();

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8087', 10),
  serviceName: process.env.SERVICE_NAME || 'device-management-service',
  
  database: {
    url: process.env.DATABASE_URL || 'postgresql://sidap:password123@postgres:5432/sidap',
  },
  
  redis: {
    url: process.env.REDIS_URL || 'redis://redis:6379',
    cacheTtl: parseInt(process.env.CACHE_TTL_SECONDS || '300', 10),
  },
  
  auth: {
    serviceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:8082',
    serviceApiKey: process.env.SERVICE_API_KEY || '',
  },
  
  device: {
    defaultFirmwareVersion: process.env.DEFAULT_FIRMWARE_VERSION || '1.0.0',
    heartbeatTimeout: parseInt(process.env.DEVICE_HEARTBEAT_TIMEOUT_SECONDS || '300', 10),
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
