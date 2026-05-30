import { Counter, Histogram, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

export const notificationsSent = new Counter({
  name: 'notifications_sent_total',
  help: 'Total notifications sent',
  labelNames: ['channel', 'status', 'severity'],
  registers: [registry],
});

export const notificationDuration = new Histogram({
  name: 'notification_duration_seconds',
  help: 'Time to send notification',
  labelNames: ['channel'],
  buckets: [0.1, 0.5, 1, 2, 5, 10],
  registers: [registry],
});

export const notificationErrors = new Counter({
  name: 'notification_errors_total',
  help: 'Total notification errors',
  labelNames: ['channel', 'error_type'],
  registers: [registry],
});

register.setDefaultLabels({ service: config.serviceName });
registry.registerMetric(register.metrics());

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
