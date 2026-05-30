import { MongoClient, Db } from 'mongodb';
import config from '../config';
import logger from '../utils/logger';
import { ProcessedSensorData, AggregatedData } from '../types';
import { mongoWrites, mongoWriteDuration, mongoBatchSize } from '../utils/metrics';

class MongoDBService {
  private client: MongoClient;
  private db: Db | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.client = new MongoClient(config.mongodb.uri, {
      maxPoolSize: 50,
      minPoolSize: 10,
      retryWrites: true,
      w: 'majority',
    });
  }

  /**
   * Connect to MongoDB
   */
  async connect(): Promise<void> {
    try {
      await this.client.connect();
      this.db = this.client.db(config.mongodb.database);
      this.isConnected = true;

      logger.info('✅ MongoDB connected', {
        database: config.mongodb.database,
        uri: config.mongodb.uri.replace(/\/\/.*@/, '//<credentials>@'), // Hide credentials
      });

      // Create indexes
      await this.createIndexes();
    } catch (error: any) {
      logger.error('❌ MongoDB connection failed', { error: error.message });
      throw error;
    }
  }

  /**
   * Create indexes for collections
   */
  private async createIndexes(): Promise<void> {
    if (!this.db) return;

    try {
      const rawCollection = this.db.collection(config.mongodb.collections.raw);
      
      // Compound index for queries by deviceId and timestamp
      await rawCollection.createIndex(
        { deviceId: 1, timestamp: -1 },
        { name: 'deviceId_timestamp' }
      );

      // Index for sensor type queries
      await rawCollection.createIndex(
        { sensorType: 1, timestamp: -1 },
        { name: 'sensorType_timestamp' }
      );

      // Index for ingestionId (unique)
      await rawCollection.createIndex(
        { ingestionId: 1 },
        { name: 'ingestionId_unique', unique: true }
      );

      // TTL index - auto-delete data older than 30 days
      await rawCollection.createIndex(
        { timestamp: 1 },
        { name: 'ttl_30days', expireAfterSeconds: 30 * 24 * 60 * 60 }
      );

      // Aggregated data indexes
      const aggCollection = this.db.collection(config.mongodb.collections.aggregated);
      
      await aggCollection.createIndex(
        { deviceId: 1, windowStart: -1 },
        { name: 'deviceId_windowStart' }
      );

      await aggCollection.createIndex(
        { sensorType: 1, windowStart: -1 },
        { name: 'sensorType_windowStart' }
      );

      // TTL for aggregated data - 90 days
      await aggCollection.createIndex(
        { windowStart: 1 },
        { name: 'ttl_90days', expireAfterSeconds: 90 * 24 * 60 * 60 }
      );

      logger.info('✅ MongoDB indexes created successfully');
    } catch (error: any) {
      logger.warn('Failed to create some indexes', { error: error.message });
    }
  }

  /**
   * Insert raw sensor data (batch)
   */
  async insertRawDataBatch(data: ProcessedSensorData[]): Promise<void> {
    if (!this.db) {
      throw new Error('MongoDB not connected');
    }

    const startTime = Date.now();
    const collection = this.db.collection<ProcessedSensorData>(config.mongodb.collections.raw);

    try {
      const result = await collection.insertMany(data, {
        ordered: false, // Continue on duplicate key errors
      });

      const duration = (Date.now() - startTime) / 1000;
      
      mongoWrites.inc({
        collection: config.mongodb.collections.raw,
        status: 'success',
      }, result.insertedCount);

      mongoBatchSize.observe(
        { collection: config.mongodb.collections.raw },
        data.length
      );

      mongoWriteDuration.observe(
        { collection: config.mongodb.collections.raw, operation: 'insertMany' },
        duration
      );

      logger.debug('Inserted raw data batch', {
        count: result.insertedCount,
        durationMs: (Date.now() - startTime),
      });
    } catch (error: any) {
      const duration = (Date.now() - startTime) / 1000;
      
      mongoWrites.inc({
        collection: config.mongodb.collections.raw,
        status: 'error',
      });

      mongoWriteDuration.observe(
        { collection: config.mongodb.collections.raw, operation: 'insertMany' },
        duration
      );

      // Handle duplicate key errors gracefully
      if (error.code === 11000) {
        logger.warn('Duplicate keys in batch - some records skipped', {
          writeErrors: error.writeErrors?.length || 0,
        });
      } else {
        logger.error('Failed to insert raw data batch', { error: error.message });
        throw error;
      }
    }
  }

  /**
   * Insert aggregated data (batch)
   */
  async insertAggregatedDataBatch(data: AggregatedData[]): Promise<void> {
    if (!this.db) {
      throw new Error('MongoDB not connected');
    }

    const startTime = Date.now();
    const collection = this.db.collection<AggregatedData>(config.mongodb.collections.aggregated);

    try {
      const result = await collection.insertMany(data, {
        ordered: false,
      });

      const duration = (Date.now() - startTime) / 1000;
      
      mongoWrites.inc({
        collection: config.mongodb.collections.aggregated,
        status: 'success',
      }, result.insertedCount);

      mongoBatchSize.observe(
        { collection: config.mongodb.collections.aggregated },
        data.length
      );

      mongoWriteDuration.observe(
        { collection: config.mongodb.collections.aggregated, operation: 'insertMany' },
        duration
      );

      logger.debug('Inserted aggregated data batch', {
        count: result.insertedCount,
        durationMs: (Date.now() - startTime),
      });
    } catch (error: any) {
      const duration = (Date.now() - startTime) / 1000;
      
      mongoWrites.inc({
        collection: config.mongodb.collections.aggregated,
        status: 'error',
      });

      mongoWriteDuration.observe(
        { collection: config.mongodb.collections.aggregated, operation: 'insertMany' },
        duration
      );

      logger.error('Failed to insert aggregated data batch', { error: error.message });
      throw error;
    }
  }

  /**
   * Get latest data for a device
   */
  async getLatestDeviceData(deviceId: string, limit: number = 100): Promise<ProcessedSensorData[]> {
    if (!this.db) {
      throw new Error('MongoDB not connected');
    }

    const collection = this.db.collection<ProcessedSensorData>(config.mongodb.collections.raw);

    return await collection
      .find({ deviceId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .toArray();
  }

  /**
   * Disconnect from MongoDB
   */
  async disconnect(): Promise<void> {
    try {
      await this.client.close();
      this.isConnected = false;
      logger.info('MongoDB disconnected');
    } catch (error: any) {
      logger.error('Error disconnecting from MongoDB', { error: error.message });
    }
  }

  /**
   * Check if connected
   */
  isReady(): boolean {
    return this.isConnected;
  }

  /**
   * Get database instance
   */
  getDb(): Db {
    if (!this.db) {
      throw new Error('MongoDB not connected');
    }
    return this.db;
  }
}

export const mongodbService = new MongoDBService();
export default mongodbService;
