import { Request, Response } from 'express';
import { kafkaService } from '../services/kafka.service';
import { redisService } from '../services/redis.service';
import config from '../config';
import { HealthCheckResponse } from '../types';

export class HealthController {
  private startTime: number = Date.now();

  async healthCheck(req: Request, res: Response): Promise<void> {
    const kafkaStatus = kafkaService.getConnectionStatus();
    const redisStatus = redisService.getConnectionStatus();

    const isHealthy = kafkaStatus === 'connected' && redisStatus === 'connected';
    const isDegraded = kafkaStatus === 'connected' || redisStatus === 'connected';

    const status = isHealthy ? 'healthy' : isDegraded ? 'degraded' : 'unhealthy';
    const statusCode = isHealthy ? 200 : isDegraded ? 200 : 503;

    const response: HealthCheckResponse = {
      status,
      service: config.service.name,
      timestamp: new Date().toISOString(),
      dependencies: {
        kafka: kafkaStatus,
        redis: redisStatus,
      },
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      version: config.service.version,
    };

    res.status(statusCode).json(response);
  }

  async readinessCheck(req: Request, res: Response): Promise<void> {
    const kafkaStatus = kafkaService.getConnectionStatus();
    
    if (kafkaStatus === 'connected') {
      res.status(200).json({ status: 'ready' });
    } else {
      res.status(503).json({ status: 'not ready', reason: 'Kafka not connected' });
    }
  }

  async livenessCheck(req: Request, res: Response): Promise<void> {
    res.status(200).json({ status: 'alive' });
  }
}

export const healthController = new HealthController();
