import { Request, Response } from 'express';
import mongodbService from '../services/mongodb.service';
import redisService from '../services/redis.service';
import logger from '../utils/logger';
import { QueryParams, PaginatedResponse, SensorData, AggregatedData } from '../types';
import { queriesTotal, queryDuration, resultsReturned } from '../utils/metrics';
import config from '../config';

export class QueryController {
  /**
   * GET /api/v1/data - Query raw sensor data
   */
  async querySensorData(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    
    try {
      const params: QueryParams = {
        deviceId: req.query.deviceId as string,
        sensorType: req.query.sensorType as string,
        startTime: req.query.startTime as string,
        endTime: req.query.endTime as string,
        page: parseInt(req.query.page as string) || 1,
        pageSize: parseInt(req.query.pageSize as string) || config.query.defaultPageSize,
        sortBy: (req.query.sortBy as 'timestamp' | 'value') || 'timestamp',
        sortOrder: (req.query.sortOrder as 'asc' | 'desc') || 'desc',
      };

      // Generate cache key
      const cacheKey = redisService.generateCacheKey('sensor-data', params);
      
      // Check cache first
      const cachedResult = await redisService.getCachedQuery(cacheKey);
      if (cachedResult) {
        queriesTotal.inc({ endpoint: 'query_sensor_data', status: 'success', source: 'cache' });
        
        res.json({
          ...cachedResult,
          meta: {
            queryTimeMs: Date.now() - startTime,
            source: 'cache',
          },
        });
        return;
      }

      // Query MongoDB
      const { data, total } = await mongodbService.querySensorData(params);
      
      const duration = (Date.now() - startTime) / 1000;
      const totalPages = Math.ceil(total / params.pageSize!);
      
      const response: PaginatedResponse<SensorData> = {
        data,
        pagination: {
          page: params.page!,
          pageSize: params.pageSize!,
          totalRecords: total,
          totalPages,
          hasNextPage: params.page! < totalPages,
          hasPreviousPage: params.page! > 1,
        },
        meta: {
          queryTimeMs: Date.now() - startTime,
          source: 'mongodb',
        },
      };

      // Cache the result
      await redisService.cacheQuery(cacheKey, response);

      // Record metrics
      queriesTotal.inc({ endpoint: 'query_sensor_data', status: 'success', source: 'mongodb' });
      queryDuration.observe({ endpoint: 'query_sensor_data', source: 'mongodb' }, duration);
      resultsReturned.observe({ endpoint: 'query_sensor_data' }, data.length);

      res.json(response);
    } catch (error: any) {
      const duration = (Date.now() - startTime) / 1000;
      
      queriesTotal.inc({ endpoint: 'query_sensor_data', status: 'error', source: 'mongodb' });
      queryDuration.observe({ endpoint: 'query_sensor_data', source: 'mongodb' }, duration);
      
      logger.error('Failed to query sensor data', { error: error.message, query: req.query });
      
      res.status(500).json({
        status: 'error',
        error: 'Failed to query sensor data',
        message: error.message,
      });
    }
  }

  /**
   * GET /api/v1/aggregated - Query aggregated data
   */
  async queryAggregatedData(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    
    try {
      const params: QueryParams = {
        deviceId: req.query.deviceId as string,
        sensorType: req.query.sensorType as string,
        startTime: req.query.startTime as string,
        endTime: req.query.endTime as string,
        page: parseInt(req.query.page as string) || 1,
        pageSize: parseInt(req.query.pageSize as string) || config.query.defaultPageSize,
      };

      const cacheKey = redisService.generateCacheKey('aggregated-data', params);
      
      const cachedResult = await redisService.getCachedQuery(cacheKey);
      if (cachedResult) {
        queriesTotal.inc({ endpoint: 'query_aggregated', status: 'success', source: 'cache' });
        
        res.json({
          ...cachedResult,
          meta: {
            queryTimeMs: Date.now() - startTime,
            source: 'cache',
          },
        });
        return;
      }

      const { data, total } = await mongodbService.queryAggregatedData(params);
      
      const duration = (Date.now() - startTime) / 1000;
      const totalPages = Math.ceil(total / params.pageSize!);
      
      const response: PaginatedResponse<AggregatedData> = {
        data,
        pagination: {
          page: params.page!,
          pageSize: params.pageSize!,
          totalRecords: total,
          totalPages,
          hasNextPage: params.page! < totalPages,
          hasPreviousPage: params.page! > 1,
        },
        meta: {
          queryTimeMs: Date.now() - startTime,
          source: 'mongodb',
        },
      };

      await redisService.cacheQuery(cacheKey, response);

      queriesTotal.inc({ endpoint: 'query_aggregated', status: 'success', source: 'mongodb' });
      queryDuration.observe({ endpoint: 'query_aggregated', source: 'mongodb' }, duration);
      resultsReturned.observe({ endpoint: 'query_aggregated' }, data.length);

      res.json(response);
    } catch (error: any) {
      queriesTotal.inc({ endpoint: 'query_aggregated', status: 'error', source: 'mongodb' });
      logger.error('Failed to query aggregated data', { error: error.message });
      
      res.status(500).json({
        status: 'error',
        error: 'Failed to query aggregated data',
      });
    }
  }

  /**
   * GET /api/v1/devices/:deviceId/stats - Get device statistics
   */
  async getDeviceStats(req: Request, res: Response): Promise<void> {
    const startTime = Date.now();
    const { deviceId } = req.params;
    
    try {
      const cacheKey = `device-stats:${deviceId}`;
      
      const cachedResult = await redisService.getCachedQuery(cacheKey);
      if (cachedResult) {
        res.json({
          ...cachedResult,
          meta: { queryTimeMs: Date.now() - startTime, source: 'cache' },
        });
        return;
      }

      const stats = await mongodbService.getDeviceStats(deviceId);
      
      if (!stats) {
        res.status(404).json({
          status: 'error',
          error: 'Device not found',
        });
        return;
      }

      await redisService.cacheQuery(cacheKey, stats, 600); // 10 min cache

      res.json({
        ...stats,
        meta: { queryTimeMs: Date.now() - startTime, source: 'mongodb' },
      });
    } catch (error: any) {
      logger.error('Failed to get device stats', { error: error.message, deviceId });
      
      res.status(500).json({
        status: 'error',
        error: 'Failed to get device statistics',
      });
    }
  }

  /**
   * GET /api/v1/devices/:deviceId/latest - Get latest readings
   */
  async getLatestReadings(req: Request, res: Response): Promise<void> {
    const { deviceId } = req.params;
    const limit = parseInt(req.query.limit as string) || 10;
    
    try {
      const data = await mongodbService.getLatestReadings(deviceId, limit);
      
      res.json({
        deviceId,
        count: data.length,
        data,
      });
    } catch (error: any) {
      logger.error('Failed to get latest readings', { error: error.message, deviceId });
      
      res.status(500).json({
        status: 'error',
        error: 'Failed to get latest readings',
      });
    }
  }
}

export const queryController = new QueryController();
