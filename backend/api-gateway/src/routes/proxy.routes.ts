import { Router } from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import config from '../config';
import logger from '../utils/logger';
import circuitBreaker from '../utils/circuitBreaker';
import { proxyRequestsTotal, proxyDuration } from '../utils/metrics';

const router = Router();

/**
 * Proxy request handler with circuit breaker
 */
const createServiceProxy = (serviceName: string, target: string, pathRewrite?: Record<string, string>) => {
  return createProxyMiddleware({
    target,
    changeOrigin: true,
    pathRewrite,
    timeout: 30000,
    
    // Before sending request - check circuit breaker
    onProxyReq: (proxyReq, req, res) => {
      const startTime = Date.now();
      (req as any).proxyStartTime = startTime;
      
      if (!circuitBreaker.canRequest(serviceName)) {
        logger.warn('Circuit breaker OPEN - rejecting request', { service: serviceName });
        res.status(503).json({
          status: 'error',
          error: 'Service temporarily unavailable',
          service: serviceName,
        });
        return;
      }

      // If we captured the raw body in requestLogger, re-write it to the proxy request
      if ((req as any).rawBody) {
        const rawBody = (req as any).rawBody;
        proxyReq.setHeader('Content-Length', Buffer.byteLength(rawBody));
        proxyReq.write(rawBody);
        proxyReq.end();
      }

      logger.debug('Proxying request', {
        service: serviceName,
        path: req.path,
        method: req.method,
      });
    },

    // On successful response
    onProxyRes: (proxyRes, req, res) => {
      const duration = (Date.now() - (req as any).proxyStartTime) / 1000;

      proxyRequestsTotal.inc({
        service: serviceName,
        status: proxyRes.statusCode?.toString() || 'unknown',
      });

      proxyDuration.observe({ service: serviceName }, duration);

      if (proxyRes.statusCode && proxyRes.statusCode < 500) {
        circuitBreaker.onSuccess(serviceName);
      } else {
        circuitBreaker.onFailure(serviceName);
      }
    },

    // On error
    onError: (err, req, res) => {
      logger.error('Proxy error', {
        service: serviceName,
        error: err.message,
        path: req.path,
      });

      circuitBreaker.onFailure(serviceName);

      proxyRequestsTotal.inc({
        service: serviceName,
        status: 'error',
      });

      res.status(503).json({
        status: 'error',
        error: 'Service unavailable',
        service: serviceName,
      });
    },
  });
};

// Auth Service Routes
router.use(
  '/api/v1/auth',
  createServiceProxy('auth', config.services.auth, {
    '^/api/v1/auth': '/api/v1/auth',
  })
);

router.use(
  '/api/v1/api-keys',
  createServiceProxy('auth', config.services.auth, {
    '^/api/v1/api-keys': '/api/v1/api-keys',
  })
);

router.use(
  '/api/v1/users',
  createServiceProxy('auth', config.services.auth, {
    '^/api/v1/users': '/api/v1/users',
  })
);

// Ingestion Service Routes
router.use(
  '/api/v1/ingest',
  createServiceProxy('ingestion', config.services.ingestion, {
    '^/api/v1/ingest': '/api/v1/data',
  })
);

// Query Service Routes
router.use(
  '/api/v1/data',
  createServiceProxy('query', config.services.query, {
    '^/api/v1/data': '/api/v1/data',
  })
);

router.use(
  '/api/v1/aggregated',
  createServiceProxy('query', config.services.query, {
    '^/api/v1/aggregated': '/api/v1/aggregated',
  })
);

// Device Management Service Routes
router.use(
  '/api/v1/devices',
  createServiceProxy('device', config.services.device, {
    '^/api/v1/devices': '/api/v1/devices',
  })
);

export default router;
