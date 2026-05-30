import { Counter, Histogram, Gauge, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

// Query Metrics
export const queriesTotal = new Counter({
  name: 'queries_total',
  help: 'Total number of queries executed',
  labelNames: ['endpoint', 'status', 'source'],
  registers: [registry],
});

export const queryDuration = new Histogram({
  name: 'query_duration_seconds',
  help: 'Duration of query execution',
  labelNames: ['endpoint', 'source'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

export const cacheHits = new Counter({
  name: 'cache_hits_total',
  help: 'Total number of cache hits',
  labelNames: ['cache_type'],
  registers: [registry],
});

export const cacheMisses = new Counter({
  name: 'cache_misses_total',
  help: 'Total number of cache misses',
  labelNames: ['cache_type'],
  registers: [registry],
});

// MongoDB Metrics
export const mongoQueries = new Counter({
  name: 'mongodb_queries_total',
  help: 'Total number of MongoDB queries',
  labelNames: ['collection', 'operation', 'status'],
  registers: [registry],
});

export const mongoQueryDuration = new Histogram({
  name: 'mongodb_query_duration_seconds',
  help: 'Duration of MongoDB queries',
  labelNames: ['collection', 'operation'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

// Results Metrics
export const resultsReturned = new Histogram({
  name: 'query_results_count',
  help: 'Number of results returned per query',
  labelNames: ['endpoint'],
  buckets: [1, 10, 50, 100, 500, 1000, 5000, 10000],
  registers: [registry],
});

register.setDefaultLabels({
  service: config.serviceName,
});

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
