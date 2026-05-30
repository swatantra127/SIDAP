import { Router, Request, Response } from 'express';
import circuitBreaker from '../utils/circuitBreaker';
import config from '../config';

const router = Router();

/**
 * Main health check
 */
router.get('/health', (req: Request, res: Response) => {
  const circuitStatus = circuitBreaker.getStatus();
  
  res.json({
    status: 'healthy',
    service: config.serviceName,
    timestamp: new Date().toISOString(),
    version: '1.0.0',
    circuitBreakers: circuitStatus,
  });
});

/**
 * Readiness check (Kubernetes)
 */
router.get('/health/readiness', (req: Request, res: Response) => {
  // Check if all critical services are available
  const circuitStatus = circuitBreaker.getStatus();
  
  const criticalServices = ['auth', 'ingestion', 'query'];
  const allReady = criticalServices.every(
    service => !circuitStatus[service] || circuitStatus[service].state !== 'OPEN'
  );

  if (allReady) {
    res.status(200).json({ status: 'ready' });
  } else {
    res.status(503).json({
      status: 'not ready',
      circuitBreakers: circuitStatus,
    });
  }
});

/**
 * Liveness check (Kubernetes)
 */
router.get('/health/liveness', (req: Request, res: Response) => {
  res.status(200).json({ status: 'alive' });
});

export default router;
