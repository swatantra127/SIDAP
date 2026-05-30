import express, { Application } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import Redis from 'ioredis';
import config from './config';
import logger from './utils/logger';
import mongodbService from './services/mongodb.service';
import routes from './routes';

class QueryService {
  private app: Application;
  private server: any;
  private redisClient: Redis;

  constructor() {
    this.app = express();
    this.redisClient = new Redis(config.redis.url);
    this.setupMiddleware();
    this.setupRoutes();
  }

  private setupMiddleware(): void {
    // Security and performance
    this.app.use(helmet());
    this.app.use(cors());
    this.app.use(compression());
    
    // Body parsing
    this.app.use(express.json({ limit: '1mb' }));
    this.app.use(express.urlencoded({ extended: true, limit: '1mb' }));
    
    // Rate limiting
    const limiter = rateLimit({
      windowMs: config.rateLimit.windowMs,
      max: config.rateLimit.maxRequests,
      message: 'Too many requests from this IP',
      standardHeaders: true,
      legacyHeaders: false,
      store: new RedisStore({
        sendCommand: (async (...args: any[]) => await (this.redisClient as any).call(...(args as [any, ...any[]]))) as any,
        prefix: 'rl:query:',
      }),
    });
    this.app.use(limiter);
  }

  private setupRoutes(): void {
    this.app.use('/', routes);
  }

  private async connectServices(): Promise<void> {
    try {
      await mongodbService.connect();
      // Redis connects automatically
      logger.info('✅ All services connected');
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
          endpoints: {
            health: '/health',
            metrics: config.metrics.path,
            sensorData: '/api/v1/data',
            aggregated: '/api/v1/aggregated',
            deviceStats: '/api/v1/devices/:deviceId/stats',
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
        this.server.close(() => {
          logger.info('HTTP server closed');
        });
      }

      try {
        await mongodbService.disconnect();
        await this.redisClient.quit();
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

const service = new QueryService();
service.start();
