import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import config from '../config';
import logger from '../utils/logger';
import { authAttempts } from '../utils/metrics';

interface JwtPayload {
  userId: string;
  roleId: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

/**
 * JWT Authentication Middleware
 */
export const authMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // Skip auth for public routes
  const publicRoutes = [
    '/health',
    '/health/readiness',
    '/health/liveness',
    '/metrics',
    '/v1/auth/register',
    '/v1/auth/login',
    '/v1/auth/refresh',
    '/api/v1/auth/register',
    '/api/v1/auth/login',
    '/api/v1/auth/refresh',
    // Ingestion: uses API key auth, req.path relative to /api mount = /v1/ingest
    '/v1/ingest',
    '/api/v1/ingest',
  ];

  if (publicRoutes.some(route => req.path.startsWith(route))) {
    return next();
  }

  try {
    // Get token from Authorization header
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      authAttempts.inc({ status: 'missing_token' });
      res.status(401).json({
        status: 'error',
        error: 'No authorization token provided',
      });
      return;
    }

    const token = authHeader.substring(7); // Remove 'Bearer ' prefix

    // Verify JWT token
    const decoded = jwt.verify(token, config.jwt.secret) as JwtPayload;

    // Attach user info to request
    req.user = decoded;

    authAttempts.inc({ status: 'success' });
    logger.debug('Authentication successful', { userId: decoded.userId });

    next();
  } catch (error: any) {
    authAttempts.inc({ status: 'invalid_token' });
    
    if (error.name === 'TokenExpiredError') {
      res.status(401).json({
        status: 'error',
        error: 'Token expired',
      });
      return;
    }

    if (error.name === 'JsonWebTokenError') {
      res.status(401).json({
        status: 'error',
        error: 'Invalid token',
      });
      return;
    }

    logger.error('Authentication error', { error: error.message });
    res.status(401).json({
      status: 'error',
      error: 'Authentication failed',
    });
  }
};

/**
 * Optional auth middleware - doesn't fail if no token
 */
export const optionalAuthMiddleware = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }

  try {
    const token = authHeader.substring(7);
    const decoded = jwt.verify(token, config.jwt.secret) as JwtPayload;
    req.user = decoded;
  } catch (error) {
    // Silently fail - token is optional
  }

  next();
};
