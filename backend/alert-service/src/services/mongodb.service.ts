import { MongoClient, Db, Collection } from 'mongodb';
import config from '../config';
import logger from '../utils/logger';
import { AlertRule, Alert } from '../types';

class MongoDBService {
  private client: MongoClient;
  private db: Db | null = null;
  private isConnected: boolean = false;

  constructor() {
    this.client = new MongoClient(config.mongodb.uri, {
      maxPoolSize: 20,
      minPoolSize: 5,
    });
  }

  async connect(): Promise<void> {
    try {
      await this.client.connect();
      this.db = this.client.db(config.mongodb.database);
      this.isConnected = true;
      logger.info('✅ MongoDB connected', { database: config.mongodb.database });
      await this.createIndexes();
    } catch (error: any) {
      logger.error('❌ MongoDB connection failed', { error: error.message });
      throw error;
    }
  }

  private async createIndexes(): Promise<void> {
    if (!this.db) return;
    
    try {
      const rulesCollection = this.db.collection(config.mongodb.collections.rules);
      await rulesCollection.createIndex({ enabled: 1, deviceId: 1, sensorType: 1 });
      await rulesCollection.createIndex({ deviceId: 1 });
      await rulesCollection.createIndex({ sensorType: 1 });

      const alertsCollection = this.db.collection(config.mongodb.collections.alerts);
      await alertsCollection.createIndex({ deviceId: 1, timestamp: -1 });
      await alertsCollection.createIndex({ ruleId: 1, timestamp: -1 });
      await alertsCollection.createIndex({ severity: 1, resolved: 1 });
      await alertsCollection.createIndex({ acknowledged: 1, resolved: 1 });
      
      logger.info('✅ MongoDB indexes created');
    } catch (error: any) {
      logger.warn('Failed to create some indexes', { error: error.message });
    }
  }

  async getActiveRules(deviceId?: string, sensorType?: string): Promise<AlertRule[]> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const collection = this.db.collection<AlertRule>(config.mongodb.collections.rules);
    const filter: any = { enabled: true };
    
    if (deviceId) filter.deviceId = deviceId;
    if (sensorType) filter.sensorType = sensorType;
    
    return await collection.find(filter).toArray();
  }

  async saveAlert(alert: Alert): Promise<void> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const collection = this.db.collection<Alert>(config.mongodb.collections.alerts);
    await collection.insertOne({ ...alert, _id: undefined });
  }

  async getActiveAlertsCount(severity?: string): Promise<number> {
    if (!this.db) throw new Error('MongoDB not connected');
    
    const collection = this.db.collection<Alert>(config.mongodb.collections.alerts);
    const filter: any = { resolved: false };
    
    if (severity) filter.severity = severity;
    
    return await collection.countDocuments(filter);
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
