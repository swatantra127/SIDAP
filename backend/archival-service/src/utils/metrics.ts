import { Counter, Gauge, Histogram, register, Registry } from 'prom-client';
import config from '../config';

const registry = new Registry();

export const documentsArchived = new Counter({
  name: 'documents_archived_total',
  help: 'Total documents archived to S3',
  labelNames: ['collection', 'status'],
  registers: [registry],
});

export const documentsDeleted = new Counter({
  name: 'documents_deleted_total',
  help: 'Total documents deleted from MongoDB',
  labelNames: ['collection'],
  registers: [registry],
});

export const archiveJobDuration = new Histogram({
  name: 'archive_job_duration_seconds',
  help: 'Time to complete archive job',
  labelNames: ['job_type'],
  buckets: [10, 30, 60, 300, 600, 1800, 3600],
  registers: [registry],
});

export const s3UploadSize = new Histogram({
  name: 's3_upload_size_bytes',
  help: 'Size of S3 uploads',
  buckets: [1024, 10240, 102400, 1048576, 10485760, 104857600],
  registers: [registry],
});

export const storageSpaceFreed = new Counter({
  name: 'storage_space_freed_bytes',
  help: 'Total storage space freed',
  labelNames: ['collection'],
  registers: [registry],
});

export const lastArchiveTimestamp = new Gauge({
  name: 'last_archive_timestamp_seconds',
  help: 'Timestamp of last successful archive',
  registers: [registry],
});

register.setDefaultLabels({ service: config.serviceName });
registry.registerMetric(register.metrics());

export const metricsHandler = async (_req: any, res: any) => {
  res.set('Content-Type', registry.contentType);
  res.end(await registry.metrics());
};

export { registry };
