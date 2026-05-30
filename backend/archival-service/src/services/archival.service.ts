import mongodbService from '../services/mongodb.service';
import s3Service from '../services/s3.service';
import config from '../config';
import logger from '../utils/logger';
import {
  documentsArchived,
  documentsDeleted,
  archiveJobDuration,
  storageSpaceFreed,
  lastArchiveTimestamp,
} from '../utils/metrics';

class ArchivalService {
  async archiveCollection(collectionName: string, retentionDays: number): Promise<void> {
    const startTime = Date.now();
    
    try {
      logger.info(`Starting archival for ${collectionName}`, { retentionDays });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      let totalArchived = 0;
      let batchNumber = 1;

      // Get collection stats before
      const statsBefore = await mongodbService.getCollectionStats(collectionName);

      while (true) {
        // Fetch batch of old documents
        const documents = await mongodbService.getOldDocuments(
          collectionName,
          cutoffDate,
          config.archival.batchSize
        );

        if (documents.length === 0) {
          break;
        }

        // Generate S3 key
        const dateStr = cutoffDate.toISOString().split('T')[0];
        const s3Key = `${collectionName}/${dateStr}/batch-${batchNumber}.json`;

        // Upload to S3
        await s3Service.uploadArchive(s3Key, documents);

        // Delete from MongoDB
        const deletedCount = await mongodbService.deleteOldDocuments(collectionName, cutoffDate);

        totalArchived += documents.length;
        batchNumber++;

        documentsArchived.inc(documents.length, {
          collection: collectionName,
          status: 'success',
        });

        documentsDeleted.inc(deletedCount, { collection: collectionName });

        logger.info(`Archived batch from ${collectionName}`, {
          batch: batchNumber - 1,
          documents: documents.length,
          deleted: deletedCount,
        });

        // Break if batch was smaller than limit (last batch)
        if (documents.length < config.archival.batchSize) {
          break;
        }
      }

      // Get collection stats after
      const statsAfter = await mongodbService.getCollectionStats(collectionName);
      const spaceFreed = statsBefore.size - statsAfter.size;

      storageSpaceFreed.inc(spaceFreed, { collection: collectionName });

      const duration = (Date.now() - startTime) / 1000;
      archiveJobDuration.observe(duration, { job_type: 'archive' });
      lastArchiveTimestamp.set(Date.now() / 1000);

      logger.info(`Archival completed for ${collectionName}`, {
        totalArchived,
        duration,
        spaceFreed,
      });
    } catch (error: any) {
      logger.error(`Archival failed for ${collectionName}`, { error: error.message });
      documentsArchived.inc(0, { collection: collectionName, status: 'error' });
      throw error;
    }
  }

  async runArchivalJob(): Promise<void> {
    logger.info('🗄️  Starting scheduled archival job');

    try {
      // Archive raw sensor data (30 days retention)
      await this.archiveCollection('sensor_data', config.archival.rawDataRetentionDays);

      // Archive aggregated data (90 days retention)
      await this.archiveCollection('aggregated_data', config.archival.aggregatedDataRetentionDays);

      logger.info('✅ Archival job completed successfully');
    } catch (error: any) {
      logger.error('❌ Archival job failed', { error: error.message });
    }
  }

  async cleanupOldData(collectionName: string, retentionDays: number): Promise<void> {
    try {
      logger.info(`Cleaning up old data from ${collectionName}`, { retentionDays });

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

      const deletedCount = await mongodbService.deleteOldDocuments(collectionName, cutoffDate);

      documentsDeleted.inc(deletedCount, { collection: collectionName });

      logger.info(`Cleanup completed for ${collectionName}`, { deletedCount });
    } catch (error: any) {
      logger.error(`Cleanup failed for ${collectionName}`, { error: error.message });
      throw error;
    }
  }
}

export const archivalService = new ArchivalService();
export default archivalService;
