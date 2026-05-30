import { S3Client, PutObjectCommand, HeadBucketCommand } from '@aws-sdk/client-s3';
import { gzip } from 'zlib';
import { promisify } from 'util';
import config from '../config';
import logger from '../utils/logger';
import { s3UploadSize } from '../utils/metrics';

const gzipAsync = promisify(gzip);

class S3Service {
  private client: S3Client;
  private isConnected: boolean = false;

  constructor() {
    this.client = new S3Client({
      region: config.aws.region,
      credentials: {
        accessKeyId: config.aws.accessKeyId,
        secretAccessKey: config.aws.secretAccessKey,
      },
    });
  }

  async connect(): Promise<void> {
    try {
      // Test connection by checking if bucket exists
      await this.client.send(new HeadBucketCommand({ Bucket: config.aws.s3Bucket }));
      this.isConnected = true;
      logger.info('✅ S3 connected', { bucket: config.aws.s3Bucket });
    } catch (error: any) {
      logger.error('❌ S3 connection failed', { error: error.message });
      throw error;
    }
  }

  async uploadArchive(key: string, data: any[]): Promise<string> {
    try {
      const jsonData = JSON.stringify(data);
      let body: Buffer = Buffer.from(jsonData);
      let contentType = 'application/json';

      // Compress if enabled
      if (config.archival.compressionEnabled) {
        body = await gzipAsync(body) as Buffer;
        contentType = 'application/gzip';
        key += '.gz';
      }

      const command = new PutObjectCommand({
        Bucket: config.aws.s3Bucket,
        Key: `${config.aws.s3Prefix}/${key}`,
        Body: body,
        ContentType: contentType,
      });

      await this.client.send(command);

      // Track upload size
      s3UploadSize.observe(body.length);

      const s3Path = `s3://${config.aws.s3Bucket}/${config.aws.s3Prefix}/${key}`;
      logger.info('Uploaded to S3', {
        path: s3Path,
        size: body.length,
        documents: data.length,
      });

      return s3Path;
    } catch (error: any) {
      logger.error('S3 upload failed', { key, error: error.message });
      throw error;
    }
  }

  isReady(): boolean {
    return this.isConnected;
  }
}

export const s3Service = new S3Service();
export default s3Service;
