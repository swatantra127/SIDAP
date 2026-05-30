import { Router } from 'express';
import { asyncHandler } from '../middleware/error.middleware';
import { ingestionController } from '../controllers/ingestion.controller';
import { healthController } from '../controllers/health.controller';
import { metricsHandler } from '../utils/metrics';
import config from '../config';

const router = Router();

// Health endpoints (no auth required)
router.get('/health', asyncHandler(healthController.healthCheck.bind(healthController)));
router.get('/health/readiness', asyncHandler(healthController.readinessCheck.bind(healthController)));
router.get('/health/liveness', asyncHandler(healthController.livenessCheck.bind(healthController)));

// Metrics endpoint (no auth required)
if (config.metrics.enabled) {
  router.get(config.metrics.path, metricsHandler);
}

// Data ingestion endpoints (auth required)
router.post('/api/v1/data', asyncHandler(ingestionController.ingestData.bind(ingestionController)));
router.post('/api/v1/data/batch', asyncHandler(ingestionController.ingestBatch.bind(ingestionController)));

// Device statistics endpoint (auth required)
router.get('/api/v1/devices/:deviceId/stats', asyncHandler(ingestionController.getDeviceStats.bind(ingestionController)));

export default router;
