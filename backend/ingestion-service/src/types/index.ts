export interface SensorData {
  deviceId: string;
  sensorType: string;
  value: number;
  unit?: string;
  timestamp?: string;
  metadata?: Record<string, any>;
}

export interface EnrichedSensorData extends SensorData {
  timestamp: string;
  receivedAt: string;
  ingestionId: string;
}

export interface IngestionResponse {
  status: 'accepted' | 'rejected' | 'error';
  messageId?: string;
  errors?: string[];
}

export interface BatchIngestionRequest {
  data: SensorData[];
}

export interface BatchIngestionResponse {
  status: 'accepted' | 'partial' | 'rejected';
  accepted: number;
  rejected: number;
  errors?: Array<{ index: number; error: string }>;
}

export interface HealthCheckResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  service: string;
  timestamp: string;
  dependencies: {
    kafka: 'connected' | 'disconnected' | 'degraded';
    redis: 'connected' | 'disconnected';
  };
  uptime: number;
  version: string;
}
