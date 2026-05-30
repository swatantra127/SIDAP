export interface SensorData {
  deviceId: string;
  sensorType: string;
  value: number;
  unit: string;
  timestamp: string;
  location?: {
    latitude?: number;
    longitude?: number;
    address?: string;
  };
  metadata?: Record<string, any>;
}

export interface EnrichedSensorData extends SensorData {
  receivedAt: string;
  ingestionId: string;
  processedAt?: string;
}

export interface ProcessedSensorData extends EnrichedSensorData {
  processedAt: string;
  processingId: string;
  validationStatus: 'valid' | 'invalid' | 'suspicious';
  qualityScore?: number;
}

export interface AggregatedData {
  deviceId: string;
  sensorType: string;
  windowStart: Date;
  windowEnd: Date;
  count: number;
  sum: number;
  min: number;
  max: number;
  avg: number;
  stdDev?: number;
  median?: number;
  p95?: number;
  p99?: number;
  unit: string;
}

export interface KafkaMessage {
  topic: string;
  partition: number;
  offset: string;
  key: string | null;
  value: any;
  timestamp: string;
}

export interface ProcessingMetrics {
  messagesProcessed: number;
  messagesError: number;
  batchesProcessed: number;
  processingTimeMs: number;
  lastProcessedAt: Date;
}
