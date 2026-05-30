import { z } from 'zod';

// Supported sensor types
export const SensorTypeEnum = z.enum([
  'temperature',
  'humidity',
  'pressure',
  'motion',
  'light',
  'sound',
  'vibration',
  'gas',
  'proximity',
  'other',
]);

// Single sensor data schema
export const sensorDataSchema = z.object({
  deviceId: z
    .string()
    .min(1, 'Device ID is required')
    .max(100, 'Device ID too long')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Device ID contains invalid characters'),
  
  sensorType: SensorTypeEnum,
  
  value: z
    .number()
    .finite('Value must be a finite number'),
  
  unit: z.string().optional(),
  
  timestamp: z
    .string()
    .datetime({ message: 'Invalid timestamp format' })
    .optional(),
  
  metadata: z.record(z.any()).optional(),
}).strict();

// Batch ingestion schema
export const batchIngestionSchema = z.object({
  data: z
    .array(sensorDataSchema)
    .min(1, 'At least one data point required')
    .max(1000, 'Batch size exceeds maximum (1000)'),
}).strict();

// Validate and parse sensor data
export function validateSensorData(data: unknown) {
  return sensorDataSchema.safeParse(data);
}

// Validate and parse batch data
export function validateBatchData(data: unknown) {
  return batchIngestionSchema.safeParse(data);
}

export type SensorDataInput = z.infer<typeof sensorDataSchema>;
export type BatchIngestionInput = z.infer<typeof batchIngestionSchema>;
