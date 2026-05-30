export interface Alert {
  ruleId: string;
  ruleName: string;
  deviceId: string;
  sensorType: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  message: string;
  value: number;
  threshold?: number;
  timestamp: Date;
}

export interface AlertEvent {
  alert: Alert;
  data: any;
}

export interface NotificationChannel {
  type: 'email' | 'sms' | 'webhook' | 'slack';
  config: any;
}

export interface NotificationResult {
  success: boolean;
  channel: string;
  error?: string;
}
