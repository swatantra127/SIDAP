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
  receivedAt?: string;
  ingestionId?: string;
  processedAt?: string;
  processingId?: string;
  validationStatus?: 'valid' | 'invalid' | 'suspicious';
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

export interface QueryParams {
  deviceId?: string;
  sensorType?: string;
  startTime?: string;
  endTime?: string;
  page?: number;
  pageSize?: number;
  sortBy?: 'timestamp' | 'value';
  sortOrder?: 'asc' | 'desc';
}

export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    totalRecords: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
  meta?: {
    queryTimeMs: number;
    source: 'cache' | 'mongodb' | 's3';
  };
}

export interface DeviceStats {
  deviceId: string;
  totalReadings: number;
  firstReading: string;
  lastReading: string;
  sensorTypes: string[];
  averageValue?: number;
  minValue?: number;
  maxValue?: number;
}

export interface TimeSeriesDataPoint {
  timestamp: string;
  value: number;
  deviceId: string;
  sensorType: string;
}

export interface AggregationQuery {
  deviceId?: string;
  sensorType?: string;
  startTime: string;
  endTime: string;
  interval?: '1m' | '5m' | '15m' | '1h' | '1d';
}
