export interface ProcessedSensorData {
  deviceId: string;
  sensorType: string;
  value: number;
  unit: string;
  timestamp: string;
  processedAt: string;
  processingId: string;
  validationStatus: 'valid' | 'invalid' | 'suspicious';
  qualityScore?: number;
}

export interface AlertRule {
  _id?: string;
  name: string;
  description?: string;
  enabled: boolean;
  deviceId?: string;
  sensorType?: string;
  condition: AlertCondition;
  severity: 'low' | 'medium' | 'high' | 'critical';
  cooldownMinutes: number;
  createdAt: Date;
  updatedAt: Date;
  createdBy?: string;
}

export interface AlertCondition {
  type: 'threshold' | 'range' | 'change' | 'missing';
  operator?: '>' | '<' | '>=' | '<=' | '==' | '!=';
  value?: number;
  minValue?: number;
  maxValue?: number;
  changePercent?: number;
  timeWindowMinutes?: number;
}

export interface Alert {
  _id?: string;
  ruleId: string;
  ruleName: string;
  deviceId: string;
  sensorType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  value: number;
  threshold?: number;
  timestamp: Date;
  acknowledged: boolean;
  acknowledgedAt?: Date;
  acknowledgedBy?: string;
  resolved: boolean;
  resolvedAt?: Date;
}

export interface AlertEvent {
  alert: Alert;
  data: ProcessedSensorData;
}
