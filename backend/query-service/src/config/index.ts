import dotenv from 'dotenv';

dotenv.config();

const config = {
  // Service
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8084', 10),
  serviceName: process.env.SERVICE_NAME || 'query-service',
  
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
    cacheTtl: parseInt(process.env.REDIS_CACHE_TTL || '300', 10),
  },
  
  // AWS S3
  s3: {
    enabled: process.env.S3_ENABLED === 'true',
    region: process.env.AWS_REGION || 'us-east-1',
    bucketName: process.env.S3_BUCKET_NAME || 'sidap-cold-storage',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  
  // AWS Athena
  athena: {
    enabled: process.env.ATHENA_ENABLED === 'true',
    database: process.env.ATHENA_DATABASE || 'sidap_archive',
    outputLocation: process.env.ATHENA_OUTPUT_LOCATION || 's3://sidap-athena-results/',
  },
  
  // Auth
  auth: {
    serviceUrl: process.env.AUTH_SERVICE_URL || 'http://localhost:8082',
  },
  
  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '60000', 10),
    maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
  },
  
  // Query Limits
  query: {
    maxRangeDays: parseInt(process.env.MAX_QUERY_RANGE_DAYS || '90', 10),
    maxResults: parseInt(process.env.MAX_RESULTS_PER_QUERY || '10000', 10),
    defaultPageSize: parseInt(process.env.DEFAULT_PAGE_SIZE || '100', 10),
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
