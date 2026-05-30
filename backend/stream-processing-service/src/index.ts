import express, { Application } from 'express';
import config from './config';
import logger from './utils/logger';
import kafkaService from './services/kafka.service';
import mongodbService from './services/mongodb.service';
import redisService from './services/redis.service';
import messageProcessor from './processors/message.processor';
import { metricsHandler } from './utils/metrics';
import { initializeKafkaTopics } from './utils/kafka-admin';

class StreamProcessingService {
  private app: Application;
  private server: any;

  constructor() {
    this.app = express();
    this.setupRoutes();
  }

  private setupRoutes(): void {
    // Health check
    this.app.get('/health', (_req, res) => {
      const kafkaReady = kafkaService.isReady();
      const mongoReady = mongodbService.isReady();
      const redisReady = redisService.isReady();
      const healthy = kafkaReady && mongoReady;
      res.status(healthy ? 200 : 503).json({
        status: healthy ? 'healthy' : 'unhealthy',
        service: config.serviceName,
        timestamp: new Date().toISOString(),
        dependencies: {
          kafka: kafkaReady,
          mongodb: mongoReady,
          redis: redisReady,
        },
      });
    });

    // Readiness check
    this.app.get('/health/readiness', (_req, res) => {
      const allReady = kafkaService.isReady() && mongodbService.isReady();
      
      if (allReady) {
        res.status(200).json({ status: 'ready' });
      } else {
        res.status(503).json({
          status: 'not ready',
          dependencies: {
            kafka: kafkaService.isReady(),
            mongodb: mongodbService.isReady(),
          },
        });
      }
    });

    // Liveness check
    this.app.get('/health/liveness', (_req, res) => {
      res.status(200).json({ status: 'alive' });
    });

    // Metrics endpoint
    if (config.metrics.enabled) {
      this.app.get(config.metrics.path, metricsHandler);
    }
  }

  private async connectServices(): Promise<void> {
    try {
      // Connect to MongoDB
      await mongodbService.connect();
      
      // Connect to Kafka
      await kafkaService.connect();
      
      // Initialize Kafka topics with proper partition configuration
      logger.info('🔧 Initializing Kafka topics with partition configuration...');
      await initializeKafkaTopics(kafkaService.getKafkaInstance());
      
      // Redis connects automatically
      
      // Subscribe to Kafka topics
      await kafkaService.subscribe(
        config.kafka.topics.rawData,
        async (payload) => {
          await messageProcessor.processMessage(payload);
        }
      );

      logger.info('✅ All services connected and subscribed to topics');
    } catch (error: any) {
      logger.error('❌ Failed to connect services', { error: error.message });
      throw error;
    }
  }

  public async start(): Promise<void> {
    try {
      // Connect to external services
      await this.connectServices();
      
      // Start HTTP server for health checks
      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.serviceName} started`, {
          port: config.port,
          env: config.nodeEnv,
          endpoints: {
            health: '/health',
            metrics: config.metrics.path,
          },
          kafka: {
            brokers: config.kafka.brokers,
            topics: Object.values(config.kafka.topics),
          },
        });
      });

      // Graceful shutdown handlers
      this.setupGracefulShutdown();
    } catch (error: any) {
      logger.error('❌ Failed to start service', { error: error.message, stack: error.stack });
      process.exit(1);
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown...`);

      // Stop accepting new requests
      if (this.server) {
        this.server.close(() => {
          logger.info('HTTP server closed');
        });
      }

      try {
        // Shutdown message processor (flush buffers)
        await messageProcessor.shutdown();

        // Disconnect from services
        await kafkaService.disconnect();
        await mongodbService.disconnect();
        await redisService.disconnect();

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

// Start the service
const service = new StreamProcessingService();
service.start();
