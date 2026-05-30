import dotenv from 'dotenv';

dotenv.config();

const config = {
  // Service
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8080', 10),
  serviceName: 'api-gateway',
  
  // Services URLs
  services: {
    auth: process.env.AUTH_SERVICE_URL || 'http://localhost:8082',
    ingestion: process.env.INGESTION_SERVICE_URL || 'http://localhost:8081',
    query: process.env.QUERY_SERVICE_URL || 'http://localhost:8083',
    device: process.env.DEVICE_SERVICE_URL || 'http://localhost:8084',
    streamProcessing: process.env.STREAM_PROCESSING_URL || 'http://localhost:8085',
  },
  
  // Redis
  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },
  
  // JWT
  jwt: {
    secret: process.env.JWT_SECRET || 'your-secret-key-change-in-production',
  },
  
  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10), // 15 minutes
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX || '100', 10),
  },
  
  // CORS
  cors: {
    origin: process.env.CORS_ORIGIN || '*',
    credentials: process.env.CORS_CREDENTIALS === 'true',
  },
  
  // Circuit Breaker
  circuitBreaker: {
    enabled: process.env.CIRCUIT_BREAKER_ENABLED !== 'false',
    threshold: parseInt(process.env.CIRCUIT_BREAKER_THRESHOLD || '5', 10),
    timeout: parseInt(process.env.CIRCUIT_BREAKER_TIMEOUT || '60000', 10),
    maxProbes: parseInt(process.env.CIRCUIT_BREAKER_MAX_PROBES || '3', 10), // Max concurrent probe requests in HALF_OPEN
    requiredSuccesses: parseInt(process.env.CIRCUIT_BREAKER_REQUIRED_SUCCESSES || '2', 10), // Successes needed to close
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
