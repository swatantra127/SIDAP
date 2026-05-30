import { Router } from 'express';
import { queryController } from '../controllers/query.controller';
import mongodbService from '../services/mongodb.service';
import redisService from '../services/redis.service';
import { metricsHandler } from '../utils/metrics';
import config from '../config';

const router = Router();

// Health endpoints
router.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    service: config.serviceName,
    timestamp: new Date().toISOString(),
    dependencies: {
      mongodb: mongodbService.isReady(),
      redis: redisService.isReady(),
    },
  });
});

router.get('/health/readiness', (req, res) => {
  const allReady = mongodbService.isReady();
  
  if (allReady) {
    res.status(200).json({ status: 'ready' });
  } else {
    res.status(503).json({
      status: 'not ready',
      dependencies: {
        mongodb: mongodbService.isReady(),
      },
    });
  }
});

router.get('/health/liveness', (req, res) => {
  res.status(200).json({ status: 'alive' });
});

// Metrics endpoint
if (config.metrics.enabled) {
  router.get(config.metrics.path, metricsHandler);
}

// Query endpoints
router.get('/api/v1/data', queryController.querySensorData.bind(queryController));
router.get('/api/v1/aggregated', queryController.queryAggregatedData.bind(queryController));
router.get('/api/v1/devices/:deviceId/stats', queryController.getDeviceStats.bind(queryController));
router.get('/api/v1/devices/:deviceId/latest', queryController.getLatestReadings.bind(queryController));

// 404 handler
router.use((req, res) => {
  res.status(404).json({
    status: 'error',
    error: 'Route not found',
    path: req.originalUrl,
  });
});

export default router;
