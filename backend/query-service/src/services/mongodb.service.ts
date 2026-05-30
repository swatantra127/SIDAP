import { MongoClient, Db, Collection, Filter, Sort } from 'mongodb';
import config from '../config';
import logger from '../utils/logger';
import { SensorData, AggregatedData, QueryParams, DeviceStats } from '../types';
import { mongoQueries, mongoQueryDuration } from '../utils/metrics';

class MongoDBService {
  private client: MongoClient;
  private db: Db | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.client = new MongoClient(config.mongodb.uri, {
      maxPoolSize: 50,
      minPoolSize: 10,
    });
  }

  async connect(): Promise<void> {
    try {
      await this.client.connect();
      this.db = this.client.db(config.mongodb.database);
      this.isConnected = true;
      logger.info('✅ MongoDB connected', { database: config.mongodb.database });
    } catch (error: any) {
      logger.error('❌ MongoDB connection failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Query sensor data with filters and pagination
   */
  async querySensorData(params: QueryParams): Promise<{ data: SensorData[]; total: number }> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const startTime = Date.now();
    const collection = this.db.collection<SensorData>(config.mongodb.collections.raw);

    try {
      // Build filter
      const filter: Filter<SensorData> = {};
      if (params.deviceId) filter.deviceId = params.deviceId;
      if (params.sensorType) filter.sensorType = params.sensorType;
      
      if (params.startTime || params.endTime) {
        filter.timestamp = {};
        if (params.startTime) filter.timestamp.$gte = params.startTime;
        if (params.endTime) filter.timestamp.$lte = params.endTime;
      }

      // Build sort
      const sortField = params.sortBy || 'timestamp';
      const sortOrder = params.sortOrder === 'asc' ? 1 : -1;
      const sort: Sort = { [sortField]: sortOrder };

      // Pagination
      const page = params.page || 1;
      const pageSize = Math.min(params.pageSize || config.query.defaultPageSize, config.query.maxResults);
      const skip = (page - 1) * pageSize;

      // Execute query
      const [data, total] = await Promise.all([
        collection.find(filter).sort(sort).skip(skip).limit(pageSize).toArray(),
        collection.countDocuments(filter),
      ]);

      const duration = (Date.now() - startTime) / 1000;
      
      mongoQueries.inc({
        collection: config.mongodb.collections.raw,
        operation: 'find',
        status: 'success',
      });

      mongoQueryDuration.observe(
        { collection: config.mongodb.collections.raw, operation: 'find' },
        duration
      );

      logger.debug('Queried sensor data', {
        filter,
        resultCount: data.length,
        total,
        durationMs: Date.now() - startTime,
      });

      return { data, total };
    } catch (error: any) {
      mongoQueries.inc({
        collection: config.mongodb.collections.raw,
        operation: 'find',
        status: 'error',
      });
      logger.error('Failed to query sensor data', { error: error.message, params });
      throw error;
    }
  }

  /**
   * Query aggregated data
   */
  async queryAggregatedData(params: QueryParams): Promise<{ data: AggregatedData[]; total: number }> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const startTime = Date.now();
    const collection = this.db.collection<AggregatedData>(config.mongodb.collections.aggregated);

    try {
      const filter: Filter<AggregatedData> = {};
      if (params.deviceId) filter.deviceId = params.deviceId;
      if (params.sensorType) filter.sensorType = params.sensorType;
      
      if (params.startTime || params.endTime) {
        filter.windowStart = {};
        if (params.startTime) filter.windowStart.$gte = new Date(params.startTime);
        if (params.endTime) filter.windowStart.$lte = new Date(params.endTime);
      }

      const page = params.page || 1;
      const pageSize = Math.min(params.pageSize || config.query.defaultPageSize, config.query.maxResults);
      const skip = (page - 1) * pageSize;

      const [data, total] = await Promise.all([
        collection.find(filter).sort({ windowStart: -1 }).skip(skip).limit(pageSize).toArray(),
        collection.countDocuments(filter),
      ]);

      const duration = (Date.now() - startTime) / 1000;
      
      mongoQueries.inc({
        collection: config.mongodb.collections.aggregated,
        operation: 'find',
        status: 'success',
      });

      mongoQueryDuration.observe(
        { collection: config.mongodb.collections.aggregated, operation: 'find' },
        duration
      );

      return { data, total };
    } catch (error: any) {
      mongoQueries.inc({
        collection: config.mongodb.collections.aggregated,
        operation: 'find',
        status: 'error',
      });
      logger.error('Failed to query aggregated data', { error: error.message });
      throw error;
    }
  }

  /**
   * Get device statistics
   */
  async getDeviceStats(deviceId: string): Promise<DeviceStats | null> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const collection = this.db.collection<SensorData>(config.mongodb.collections.raw);

    try {
      const stats = await collection
        .aggregate([
          { $match: { deviceId } },
          {
            $group: {
              _id: '$deviceId',
              totalReadings: { $sum: 1 },
              firstReading: { $min: '$timestamp' },
              lastReading: { $max: '$timestamp' },
              sensorTypes: { $addToSet: '$sensorType' },
              averageValue: { $avg: '$value' },
              minValue: { $min: '$value' },
              maxValue: { $max: '$value' },
            },
          },
        ])
        .toArray();

      if (stats.length === 0) return null;

      const result = stats[0];
      return {
        deviceId: result._id,
        totalReadings: result.totalReadings,
        firstReading: result.firstReading,
        lastReading: result.lastReading,
        sensorTypes: result.sensorTypes,
        averageValue: result.averageValue,
        minValue: result.minValue,
        maxValue: result.maxValue,
      };
    } catch (error: any) {
      logger.error('Failed to get device stats', { error: error.message, deviceId });
      throw error;
    }
  }

  /**
   * Get latest readings for a device
   */
  async getLatestReadings(deviceId: string, limit: number = 10): Promise<SensorData[]> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const collection = this.db.collection<SensorData>(config.mongodb.collections.raw);

    return await collection
      .find({ deviceId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();
  }

  async disconnect(): Promise<void> {
    try {
      await this.client.close();
      this.isConnected = false;
      logger.info('MongoDB disconnected');
    } catch (error: any) {
      logger.error('Error disconnecting from MongoDB', { error: error.message });
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const mongodbService = new MongoDBService();
export default mongodbService;
