import { Counter, Histogram, Gauge, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

// Request Metrics
export const requestsTotal = new Counter({
  name: 'gateway_requests_total',
  help: 'Total number of gateway requests',
  labelNames: ['method', 'route', 'status', 'service'],
  registers: [registry],
});

export const requestDuration = new Histogram({
  name: 'gateway_request_duration_seconds',
  help: 'Duration of gateway requests',
  labelNames: ['method', 'route', 'service'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

// Proxy Metrics
export const proxyRequestsTotal = new Counter({
  name: 'proxy_requests_total',
  help: 'Total number of proxied requests',
  labelNames: ['service', 'status'],
  registers: [registry],
});

export const proxyDuration = new Histogram({
  name: 'proxy_duration_seconds',
  help: 'Duration of proxied requests',
  labelNames: ['service'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

// Circuit Breaker Metrics
export const circuitBreakerState = new Gauge({
  name: 'circuit_breaker_state',
  help: 'Circuit breaker state (0=closed, 1=open, 2=half-open)',
  labelNames: ['service'],
  registers: [registry],
});

export const circuitBreakerFailures = new Counter({
  name: 'circuit_breaker_failures_total',
  help: 'Total number of circuit breaker failures',
  labelNames: ['service'],
  registers: [registry],
});

// Authentication Metrics
export const authAttempts = new Counter({
  name: 'auth_attempts_total',
  help: 'Total authentication attempts',
  labelNames: ['status'],
  registers: [registry],
});

registry.setDefaultLabels({
  service: config.serviceName,
});

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
