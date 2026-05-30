import { MongoClient, Db } from 'mongodb';
import config from '../config';
import logger from '../utils/logger';

class MongoDBService {
  private client: MongoClient | null = null;
  private db: Db | null = null;
  private isConnected: boolean = false;

  async connect(): Promise<void> {
    try {
      this.client = new MongoClient(config.mongodb.uri);
      await this.client.connect();
      this.db = this.client.db(config.mongodb.database);
      this.isConnected = true;
      logger.info('✅ MongoDB connected');
    } catch (error: any) {
      logger.error('❌ Failed to connect to MongoDB', { error: error.message });
      throw error;
    }
  }

  async disconnect(): Promise<void> {
    try {
      if (this.client) {
        await this.client.close();
        this.isConnected = false;
        logger.info('MongoDB disconnected');
      }
    } catch (error: any) {
      logger.error('Error disconnecting from MongoDB', { error: error.message });
    }
  }

  getDatabase(): Db {
    if (!this.db) throw new Error('MongoDB not connected');
    return this.db;
  }

  async getOldDocuments(collectionName: string, cutoffDate: Date, limit: number): Promise<any[]> {
    const collection = this.getDatabase().collection(collectionName);
    
    const query = {
      timestamp: { $lt: cutoffDate }
    };

    return await collection.find(query).limit(limit).toArray();
  }

  async deleteOldDocuments(collectionName: string, cutoffDate: Date): Promise<number> {
    const collection = this.getDatabase().collection(collectionName);
    
    const result = await collection.deleteMany({
      timestamp: { $lt: cutoffDate }
    });

    return result.deletedCount;
  }

  async getCollectionStats(collectionName: string): Promise<any> {
    const stats = await this.getDatabase().collection(collectionName).stats();
    return {
      count: stats.count,
      size: stats.size,
      avgObjSize: stats.avgObjSize,
    };
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const mongodbService = new MongoDBService();
export default mongodbService;
