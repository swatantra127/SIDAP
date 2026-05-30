import dotenv from 'dotenv';

dotenv.config();

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '8089', 10),
  serviceName: process.env.SERVICE_NAME || 'archival-service',
  
  mongodb: {
    uri: process.env.MONGODB_URI || 'mongodb://localhost:27017',
    database: process.env.MONGODB_DB || 'iot_platform',
  },
  
  aws: {
    region: process.env.AWS_REGION || 'us-east-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
    s3Bucket: process.env.S3_BUCKET_NAME || 'iot-platform-archive',
    s3Prefix: process.env.S3_PREFIX || 'sensor-data',
  },
  
  archival: {
    rawDataRetentionDays: parseInt(process.env.RAW_DATA_RETENTION_DAYS || '30', 10),
    aggregatedDataRetentionDays: parseInt(process.env.AGGREGATED_DATA_RETENTION_DAYS || '90', 10),
    batchSize: parseInt(process.env.ARCHIVE_BATCH_SIZE || '10000', 10),
    compressionEnabled: process.env.COMPRESSION_ENABLED !== 'false',
  },
  
  schedule: {
    archive: process.env.ARCHIVE_SCHEDULE || '0 2 * * *', // 2 AM daily
    cleanup: process.env.CLEANUP_SCHEDULE || '0 3 * * *', // 3 AM daily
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
