import { Counter, Histogram, Gauge, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

export const dataPointsProcessed = new Counter({
  name: 'alert_data_points_processed_total',
  help: 'Total data points evaluated for alerts',
  labelNames: ['sensor_type', 'device_id'],
  registers: [registry],
});

export const alertsTriggered = new Counter({
  name: 'alerts_triggered_total',
  help: 'Total alerts triggered',
  labelNames: ['severity', 'rule_name', 'sensor_type'],
  registers: [registry],
});

export const alertsDeduplicated = new Counter({
  name: 'alerts_deduplicated_total',
  help: 'Total alerts deduplicated',
  labelNames: ['rule_id'],
  registers: [registry],
});

export const ruleEvaluationDuration = new Histogram({
  name: 'rule_evaluation_duration_seconds',
  help: 'Time to evaluate alert rules',
  buckets: [0.001, 0.005, 0.01, 0.05, 0.1, 0.5],
  registers: [registry],
});

export const activeAlerts = new Gauge({
  name: 'active_alerts_count',
  help: 'Number of active unresolved alerts',
  labelNames: ['severity'],
  registers: [registry],
});

register.setDefaultLabels({ service: config.serviceName });
registry.registerMetric(register.metrics());

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
