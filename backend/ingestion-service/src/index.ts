import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import config from './config';
import logger from './utils/logger';
import { kafkaService } from './services/kafka.service';
import { redisService } from './services/redis.service';
import apiKeyCache from './services/apiKeyCache.service';
import { requestLogger } from './middleware/requestLogger.middleware';
import { authMiddleware } from './middleware/auth.middleware';
import { rateLimiter } from './middleware/rateLimit.middleware';
import { errorHandler } from './middleware/error.middleware';
import routes from './routes';

class IngestionService {
  private app: Application;
  private server: any;

  constructor() {
    this.app = express();
    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security and performance
    this.app.use(helmet());
    this.app.use(cors());
    this.app.use(compression());
    
    // Body parsing
    this.app.use(express.json({ limit: '10mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '10mb' }));
    
    // Request logging
    this.app.use(requestLogger);
    
    // Rate limiting
    this.app.use(rateLimiter);
    
    // Authentication (applied before routes, but middleware skips health/metrics)
    this.app.use(authMiddleware);
  }

  private setupRoutes(): void {
    this.app.use('/', routes);
    
    // 404 handler - catch all unmatched routes
    this.app.use((req, res) => {
      res.status(404).json({
        status: 'error',
        error: 'Route not found',
        path: req.originalUrl,
      });
    });
  }

  private setupErrorHandling(): void {
    this.app.use(errorHandler);
  }

  private async connectServices(): Promise<void> {
    try {
      // Connect to Kafka
      await kafkaService.connect();
      
      // Initialize API key cache (with Pub/Sub subscription)
      await apiKeyCache.initialize();
      
      // Redis connects automatically
      logger.info('All services connected successfully');
    } catch (error) {
      logger.error('Failed to connect services', { error });
      throw error;
    }
  }

  public async start(): Promise<void> {
    try {
      // Connect to external services
      await this.connectServices();
      
      // Start HTTP server
      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.service.name} v${config.service.version} started`, {
          port: config.port,
          env: config.nodeEnv,
          endpoints: {
            health: '/health',
            metrics: config.metrics.path,
            ingestion: '/api/v1/data',
            batch: '/api/v1/data/batch',
          },
        });
      });

      // Graceful shutdown handlers
      this.setupGracefulShutdown();
    } catch (error) {
      logger.error('Failed to start service', { error });
      process.exit(1);
    }
  }

  private setupGracefulShutdown(): void {
    const shutdown = async (signal: string) => {
      logger.info(`${signal} received, starting graceful shutdown`);
      
      // Stop accepting new requests
      if (this.server) {
        this.server.close(() => {
          logger.info('HTTP server closed');
        });
      }
      
      // Close service connections
      try {
        await kafkaService.disconnect();
        await redisService.disconnect();
        logger.info('All services disconnected');
        process.exit(0);
      } catch (error) {
        logger.error('Error during shutdown', { error });
        process.exit(1);
      }
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    
    process.on('unhandledRejection', (reason, promise) => {
      logger.error('Unhandled Rejection', { reason, promise });
    });
    
    process.on('uncaughtException', (error) => {
      logger.error('Uncaught Exception', { error });
      process.exit(1);
    });
  }
}

// Start the service
const service = new IngestionService();
service.start().catch((error) => {
  logger.error('Failed to start service', { error });
  process.exit(1);
});
