import { Request, Response, NextFunction } from 'express';
import config from '../config';
import logger from '../utils/logger';
import { dataIngestionErrors } from '../utils/metrics';
import apiKeyCache from '../services/apiKeyCache.service';

export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // Skip auth for health and metrics endpoints
  if (req.path === '/health' || req.path === config.metrics.path) {
    return next();
  }

  const apiKey = req.header(config.auth.apiKeyHeader);

  if (!apiKey) {
    logger.warn('Missing API key', { ip: req.ip, path: req.path });
    dataIngestionErrors.inc({ error_type: 'missing_api_key' });
    return res.status(401).json({
      status: 'error',
      error: 'Missing API key',
      message: `Please provide ${config.auth.apiKeyHeader} header`,
    });
  }

  // Validate API key with multi-layer cache
  apiKeyCache.validateApiKey(apiKey)
    .then((result) => {
      if (!result) {
        logger.warn('Invalid API key', { ip: req.ip, path: req.path });
        dataIngestionErrors.inc({ error_type: 'invalid_api_key' });
        return res.status(401).json({
          status: 'error',
          error: 'Invalid API key',
        });
      }

      // Attach user info to request for downstream use
      (req as any).apiKey = {
        userId: result.userId,
        roleId: result.roleId,
        keyId: result.keyId,
      };

      logger.debug('API key validated', { keyId: result.keyId, ip: req.ip });
      next();
    })
    .catch((error) => {
      logger.error('API key validation error', { error: error.message, ip: req.ip });
      dataIngestionErrors.inc({ error_type: 'validation_error' });
      return res.status(500).json({
        status: 'error',
        error: 'Authentication service unavailable',
      });
    });
}
