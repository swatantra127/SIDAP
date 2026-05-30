import { Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { validateSensorData, validateBatchData } from '../validation/schemas';
import { kafkaService } from '../services/kafka.service';
import { redisService } from '../services/redis.service';
import logger from '../utils/logger';
import { dataIngestionTotal, dataIngestionErrors } from '../utils/metrics';
import { AppError } from '../middleware/error.middleware';
import {
  SensorData,
  EnrichedSensorData,
  IngestionResponse,
  BatchIngestionResponse,
} from '../types';
import config from '../config';

export class IngestionController {
  // Single data point ingestion
  async ingestData(req: Request, res: Response): Promise<void> {
    const validationResult = validateSensorData(req.body);

    if (!validationResult.success) {
      const errors = validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`);
      
      logger.warn('Validation failed', { errors, body: req.body });
      dataIngestionErrors.inc({ error_type: 'validation_failed' });

      res.status(400).json({
        status: 'rejected',
        errors,
      } as IngestionResponse);
      return;
    }

    const data: SensorData = validationResult.data;

    try {
      // Check for duplicates
      const isDuplicate = await redisService.checkDuplicate(data);
      if (isDuplicate) {
        logger.warn('Duplicate data rejected', { deviceId: data.deviceId });
        dataIngestionTotal.inc({
          device_id: data.deviceId,
          sensor_type: data.sensorType,
          status: 'duplicate',
        });

        res.status(409).json({
          status: 'rejected',
          errors: ['Duplicate data detected'],
        } as IngestionResponse);
        return;
      }

      // Enrich data
      const enrichedData: EnrichedSensorData = {
        ...data,
        timestamp: data.timestamp || new Date().toISOString(),
        receivedAt: new Date().toISOString(),
        ingestionId: uuidv4(),
      };

      // Publish to Kafka
      await kafkaService.publishMessage(enrichedData);

      // Store in Redis (fire and forget)
      redisService.storeLatestReading(data.deviceId, data).catch((err) => {
        logger.error('Failed to store in Redis', { error: err });
      });

      // Increment counter
      redisService.incrementDeviceCounter(data.deviceId).catch((err) => {
        logger.error('Failed to increment counter', { error: err });
      });

      // Record metrics
      dataIngestionTotal.inc({
        device_id: data.deviceId,
        sensor_type: data.sensorType,
        status: 'success',
      });

      logger.info('Data ingested successfully', {
        deviceId: data.deviceId,
        sensorType: data.sensorType,
        ingestionId: enrichedData.ingestionId,
      });

      res.status(202).json({
        status: 'accepted',
        messageId: enrichedData.ingestionId,
      } as IngestionResponse);
    } catch (error) {
      logger.error('Ingestion failed', { error, deviceId: data.deviceId });
      dataIngestionErrors.inc({ error_type: 'ingestion_failed' });
      dataIngestionTotal.inc({
        device_id: data.deviceId,
        sensor_type: data.sensorType,
        status: 'error',
      });

      res.status(500).json({
        status: 'error',
        errors: ['Failed to ingest data'],
      } as IngestionResponse);
    }
  }

  // Batch data ingestion
  async ingestBatch(req: Request, res: Response): Promise<void> {
    const validationResult = validateBatchData(req.body);

    if (!validationResult.success) {
      const errors = validationResult.error.errors.map((err) => `${err.path.join('.')}: ${err.message}`);
      
      logger.warn('Batch validation failed', { errors });
      dataIngestionErrors.inc({ error_type: 'batch_validation_failed' });

      res.status(400).json({
        status: 'rejected',
        accepted: 0,
        rejected: 0,
        errors: errors.map((e, i) => ({ index: i, error: e })),
      } as BatchIngestionResponse);
      return;
    }

    const { data } = validationResult.data;

    if (data.length > config.batch.maxSize) {
      res.status(400).json({
        status: 'rejected',
        accepted: 0,
        rejected: data.length,
        errors: [{ index: -1, error: `Batch size exceeds maximum (${config.batch.maxSize})` }],
      } as BatchIngestionResponse);
      return;
    }

    const enrichedDataArray: EnrichedSensorData[] = [];
    const errors: Array<{ index: number; error: string }> = [];
    let acceptedCount = 0;

    // Process each item
    for (let i = 0; i < data.length; i++) {
      const item = data[i];

      try {
        // Check for duplicates
        const isDuplicate = await redisService.checkDuplicate(item);
        if (isDuplicate) {
          errors.push({ index: i, error: 'Duplicate data' });
          dataIngestionTotal.inc({
            device_id: item.deviceId,
            sensor_type: item.sensorType,
            status: 'duplicate',
          });
          continue;
        }

        // Enrich
        const enrichedData: EnrichedSensorData = {
          ...item,
          timestamp: item.timestamp || new Date().toISOString(),
          receivedAt: new Date().toISOString(),
          ingestionId: uuidv4(),
        };

        enrichedDataArray.push(enrichedData);
        acceptedCount++;
      } catch (error) {
        logger.error('Batch item processing failed', { error, index: i });
        errors.push({ index: i, error: 'Processing failed' });
      }
    }

    // Publish batch to Kafka if we have any valid data
    if (enrichedDataArray.length > 0) {
      try {
        await kafkaService.publishBatch(enrichedDataArray);

        // Store in Redis (fire and forget)
        enrichedDataArray.forEach((item) => {
          redisService.storeLatestReading(item.deviceId, item).catch((err) => {
            logger.error('Failed to store in Redis', { error: err });
          });
          redisService.incrementDeviceCounter(item.deviceId).catch((err) => {
            logger.error('Failed to increment counter', { error: err });
          });
        });

        // Record metrics
        enrichedDataArray.forEach((item) => {
          dataIngestionTotal.inc({
            device_id: item.deviceId,
            sensor_type: item.sensorType,
            status: 'success',
          });
        });

        logger.info('Batch ingested successfully', {
          total: data.length,
          accepted: acceptedCount,
          rejected: data.length - acceptedCount,
        });

        const responseStatus =
          acceptedCount === data.length
            ? 'accepted'
            : acceptedCount > 0
            ? 'partial'
            : 'rejected';

        res.status(acceptedCount > 0 ? 202 : 400).json({
          status: responseStatus,
          accepted: acceptedCount,
          rejected: data.length - acceptedCount,
          errors: errors.length > 0 ? errors : undefined,
        } as BatchIngestionResponse);
      } catch (error) {
        logger.error('Batch ingestion failed', { error });
        dataIngestionErrors.inc({ error_type: 'batch_ingestion_failed' });

        res.status(500).json({
          status: 'rejected',
          accepted: 0,
          rejected: data.length,
          errors: [{ index: -1, error: 'Failed to ingest batch' }],
        } as BatchIngestionResponse);
      }
    } else {
      res.status(400).json({
        status: 'rejected',
        accepted: 0,
        rejected: data.length,
        errors,
      } as BatchIngestionResponse);
    }
  }

  // Get device statistics
  async getDeviceStats(req: Request, res: Response): Promise<void> {
    const deviceId = req.params.deviceId as string;

    if (!deviceId) {
      res.status(400).json({ error: 'Device ID is required' });
      return;
    }

    try {
      const stats = await redisService.getDeviceStats(deviceId);
      
      res.json({
        deviceId,
        ...stats,
      });
    } catch (error) {
      logger.error('Failed to get device stats', { error, deviceId });
      res.status(500).json({ error: 'Failed to retrieve device statistics' });
    }
  }
}

export const ingestionController = new IngestionController();
