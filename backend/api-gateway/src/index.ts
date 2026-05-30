import express, { Application, Request, Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import Redis from 'ioredis';
import config from './config';
import logger from './utils/logger';
import { metricsHandler } from './utils/metrics';
import { authMiddleware } from './middleware/auth.middleware';
import { requestLogger } from './middleware/requestLogger.middleware';
import { errorHandler } from './middleware/error.middleware';
import {
  createGlobalLimiter,
  createAuthenticatedLimiter,
  createIngestionLimiter,
  createQueryLimiter,
} from './middleware/rateLimit.middleware';
import healthRoutes from './routes/health.routes';
import proxyRoutes from './routes/proxy.routes';

class APIGateway {
  private app: Application;
  private server: any;
  private redis: Redis;

  constructor() {
    this.app = express();
    this.redis = new Redis(config.redis.url);
    
    this.redis.on('connect', () => {
      logger.info('✅ Redis connected');
    });

    this.redis.on('error', (err) => {
      logger.error('❌ Redis connection error', { error: err.message });
    });

    this.setupMiddleware();
    this.setupRoutes();
    this.setupErrorHandling();
  }

  private setupMiddleware(): void {
    // Security
    this.app.use(helmet());
    
    // CORS
    this.app.use(cors({
      origin: config.cors.origin,
      credentials: config.cors.credentials,
    }));
    
    // Compression
    this.app.use(compression());
    
    // NOTE: Body parsing is REMOVED here because it would consume the request
    // stream before proxying. The backend services handle their own body parsing.
    
    // Request logging
    this.app.use(requestLogger);
    
    // Global rate limiting (applies to all requests)
    // Primary defense: 100 requests per 15 minutes per IP
    const globalLimiter = createGlobalLimiter(this.redis);
    this.app.use(globalLimiter);
  }

  private setupRoutes(): void {
    // Health checks (no auth required, already protected by global limiter)
    this.app.use('/', healthRoutes);
    
    // Metrics (no auth required)
    if (config.metrics.enabled) {
      this.app.get(config.metrics.path, metricsHandler);
    }

    // Authentication middleware for API routes
    this.app.use('/api', authMiddleware);
    
    // Authenticated user rate limiting (more generous: 1000 req/hour)
    const authenticatedLimiter = createAuthenticatedLimiter(this.redis);
    this.app.use('/api', authenticatedLimiter);
    
    // Service-specific rate limiters
    const ingestionLimiter = createIngestionLimiter(this.redis);
    const queryLimiter = createQueryLimiter(this.redis);
    
    // Apply specific limiters to routes
    this.app.use('/api/v1/ingest', ingestionLimiter);
    this.app.use('/api/v1/data', queryLimiter);
    this.app.use('/api/v1/devices', queryLimiter);
    
    // Service proxy routes
    this.app.use('/', proxyRoutes);
    
    // 404 handler
    this.app.use((req: Request, res: Response) => {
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

  public async start(): Promise<void> {
    try {
      this.server = this.app.listen(config.port, () => {
        logger.info(`🚀 ${config.serviceName} started`, {
          port: config.port,
          env: config.nodeEnv,
          endpoints: {
            health: '/health',
            metrics: config.metrics.path,
          },
          services: config.services,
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
        await this.redis.quit();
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

const gateway = new APIGateway();
gateway.start();
