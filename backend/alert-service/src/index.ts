import express, { Application } from 'express';
import config from './config';
import logger from './utils/logger';
import mongodbService from './services/mongodb.service';
import kafkaService from './services/kafka.service';
import redisService from './services/redis.service';
import alertProcessor from './processors/alert.processor';
import { metricsHandler } from './utils/metrics';

class AlertService {
  private app: Application;
  private server: any;

  constructor() {
    this.app = express();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'healthy',
        service: config.serviceName,
        timestamp: new Date().toISOString(),
        dependencies: {
          kafka: kafkaService.isReady(),
          mongodb: mongodbService.isReady(),
        },
      });
    });

    this.app.get('/health/readiness', (req, res) => {
      const allReady = kafkaService.isReady() && mongodbService.isReady();
      res.status(allReady ? 200 : 503).json({
        status: allReady ? 'ready' : 'not ready',
      });
    });

    this.app.get('/health/liveness', (req, res) => {
      res.status(200).json({ status: 'alive' });
    });

    if (config.metrics.enabled) {
      this.app.get(config.metrics.path, metricsHandler);
    }
  }

  private async connectServices(): Promise<void> {
    try {
      await mongodbService.connect();
      await kafkaService.connect();
      
      // Initialize alert processor
      await alertProcessor.initialize();
      
      // Subscribe to processed data topic (standard alerts + low-latency Kafka backup)
      await kafkaService.subscribe(
        config.kafka.topics.processedData,
        async (data) => {
          await alertProcessor.processData(data);
        }
      );

      // Subscribe to Redis Pub/Sub channel for low-latency alerts (temperature/pressure/gas).
      // These arrive here <1ms after anomaly detection. The Kafka backup above ensures
      // durability; alert.processor deduplicates by processingId so no double-processing.
      await redisService.subscribeToAlerts(
        config.redis.alertChannels.lowLatency,
        async (data) => {
          await alertProcessor.processData(data);
        }
      );

      logger.info('✅ All services connected and subscribed');
    } catch (error: any) {
      logger.error('❌ Failed to connect services', { error: error.message });
      throw error;
    }
  }

  public async start(): Promise<void> {
    try {
      await this.connectServices();
      
      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.serviceName} started`, {
          port: config.port,
          env: config.nodeEnv,
          kafka: {
            topics: Object.values(config.kafka.topics),
          },
        });
      });

      this.setupGracefulShutdown();
    } catch (error: any) {
      logger.error('❌ Failed to start service', { error: error.message });
      process.exit(1);
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown...`);

      if (this.server) {
        this.server.close(() => logger.info('HTTP server closed'));
      }

      try {
        await alertProcessor.shutdown();
        await kafkaService.disconnect();
        await redisService.disconnect();
        await mongodbService.disconnect();
        logger.info('✅ Graceful shutdown complete');
        process.exit(0);
      } catch (error: any) {
        logger.error('❌ Error during shutdown', { error: error.message });
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection', { reason, promise });
    });
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', { error: error.message, stack: error.stack });
      shutdown('uncaughtException');
    });
  }
}

const service = new AlertService();
service.start();
