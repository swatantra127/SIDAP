import { Counter, Gauge, Histogram, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

export const devicesRegistered = new Counter({
  name: 'devices_registered_total',
  help: 'Total devices registered',
  labelNames: ['device_type'],
  registers: [registry],
});

export const devicesActive = new Gauge({
  name: 'devices_active',
  help: 'Number of active devices',
  labelNames: ['device_type', 'status'],
  registers: [registry],
});

export const deviceHeartbeats = new Counter({
  name: 'device_heartbeats_total',
  help: 'Total device heartbeats received',
  labelNames: ['device_id'],
  registers: [registry],
});

export const firmwareUpdates = new Counter({
  name: 'firmware_updates_total',
  help: 'Total firmware updates',
  labelNames: ['status'],
  registers: [registry],
});

export const apiRequestDuration = new Histogram({
  name: 'api_request_duration_seconds',
  help: 'Duration of API requests',
  labelNames: ['method', 'route', 'status'],
  buckets: [0.01, 0.05, 0.1, 0.5, 1, 2, 5],
  registers: [registry],
});

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
