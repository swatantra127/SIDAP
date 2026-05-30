import { Counter, Histogram, Gauge, register, Registry } from 'prom-client';
import config from '../config';

// Create a custom registry
const registry = new Registry();

// Kafka Consumer Metrics
export const messagesConsumed = new Counter({
  name: 'kafka_messages_consumed_total',
  help: 'Total number of Kafka messages consumed',
  labelNames: ['topic', 'partition', 'status'],
  registers: [registry],
});

export const messageProcessingDuration = new Histogram({
  name: 'message_processing_duration_seconds',
  help: 'Duration of message processing',
  labelNames: ['topic', 'status'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

export const consumerLag = new Gauge({
  name: 'kafka_consumer_lag',
  help: 'Current consumer lag',
  labelNames: ['topic', 'partition'],
  registers: [registry],
});

// MongoDB Metrics
export const mongoWrites = new Counter({
  name: 'mongodb_writes_total',
  help: 'Total number of MongoDB write operations',
  labelNames: ['collection', 'status'],
  registers: [registry],
});

export const mongoBatchSize = new Histogram({
  name: 'mongodb_batch_size',
  help: 'Size of MongoDB batch writes',
  labelNames: ['collection'],
  buckets: [1, 10, 50, 100, 500, 1000],
  registers: [registry],
});

export const mongoWriteDuration = new Histogram({
  name: 'mongodb_write_duration_seconds',
  help: 'Duration of MongoDB write operations',
  labelNames: ['collection', 'operation'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

// Processing Metrics
export const dataQualityScore = new Histogram({
  name: 'data_quality_score',
  help: 'Data quality score distribution',
  labelNames: ['sensor_type'],
  buckets: [0, 0.5, 0.7, 0.8, 0.9, 0.95, 1.0],
  registers: [registry],
});

export const anomaliesDetected = new Counter({
  name: 'anomalies_detected_total',
  help: 'Total number of anomalies detected',
  labelNames: ['sensor_type', 'device_id'],
  registers: [registry],
});

export const aggregationDuration = new Histogram({
  name: 'aggregation_duration_seconds',
  help: 'Duration of aggregation operations',
  labelNames: ['window_size'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

// Error Metrics
export const processingErrors = new Counter({
  name: 'processing_errors_total',
  help: 'Total number of processing errors',
  labelNames: ['error_type', 'topic'],
  registers: [registry],
});

// Add default metrics (memory, CPU, etc.)
register.setDefaultLabels({
  service: config.serviceName,
});

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
