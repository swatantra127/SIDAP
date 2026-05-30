import { Request, Response } from 'express';
import promClient from 'prom-client';
import config from '../config';

// Create a Registry
export const register = new promClient.Registry();

// Add default metrics
promClient.collectDefaultMetrics({ register });

// Custom Metrics
export const httpRequestDuration = new promClient.Histogram({
  name: 'http_request_duration_seconds',
  help: 'Duration of HTTP requests in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.001, 0.01, 0.1, 0.5, 1, 2, 5],
  registers: [register],
});

export const httpRequestTotal = new promClient.Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [register],
});

export const dataIngestionTotal = new promClient.Counter({
  name: 'data_ingestion_total',
  help: 'Total number of data points ingested',
  labelNames: ['device_id', 'sensor_type', 'status'],
  registers: [register],
});

export const dataIngestionErrors = new promClient.Counter({
  name: 'data_ingestion_errors_total',
  help: 'Total number of ingestion errors',
  labelNames: ['error_type'],
  registers: [register],
});

export const kafkaPublishDuration = new promClient.Histogram({
  name: 'kafka_publish_duration_seconds',
  help: 'Duration of Kafka publish operations',
  buckets: [0.001, 0.01, 0.1, 0.5, 1],
  registers: [register],
});

export const redisOperationDuration = new promClient.Histogram({
  name: 'redis_operation_duration_seconds',
  help: 'Duration of Redis operations',
  labelNames: ['operation'],
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1],
  registers: [register],
});

export const activeSessions = new promClient.Gauge({
  name: 'active_sessions',
  help: 'Number of active sessions',
  registers: [register],
});

// Metrics endpoint handler
export const metricsHandler = async (req: Request, res: Response) => {
  try {
    res.set('Content-Type', register.contentType);
    const metrics = await register.metrics();
    res.end(metrics);
  } catch (error) {
    res.status(500).end(error);
  }
};
