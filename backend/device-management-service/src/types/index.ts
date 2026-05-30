export interface Device {
  device_id: string;
  device_name: string;
  device_type: string;
  manufacturer?: string;
  model?: string;
  firmware_version: string;
  hardware_version?: string;
  status: DeviceStatus;
  user_id: string;
  location?: string;
  metadata?: any;
  last_seen_at?: Date;
  created_at: Date;
  updated_at: Date;
}

export enum DeviceStatus {
  PROVISIONING = 'provisioning',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  MAINTENANCE = 'maintenance',
  DECOMMISSIONED = 'decommissioned',
}

export interface DeviceRegistration {
  device_name: string;
  device_type: string;
  manufacturer?: string;
  model?: string;
  hardware_version?: string;
  location?: string;
  metadata?: any;
}

export interface DeviceUpdate {
  device_name?: string;
  location?: string;
  status?: DeviceStatus;
  metadata?: any;
}

export interface FirmwareUpdate {
  device_id: string;
  from_version: string;
  to_version: string;
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  initiated_at: Date;
  completed_at?: Date;
  error?: string;
}

export interface DeviceHeartbeat {
  device_id: string;
  timestamp: Date;
  firmware_version: string;
  uptime_seconds: number;
  metadata?: any;
}
