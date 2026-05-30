import { Request, Response, NextFunction } from 'express';
import { jwtService } from '../services/jwt.service';
import { apiKeyService } from '../services/apiKey.service';
import { JWTPayload } from '../types';
import logger from '../utils/logger';

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: JWTPayload;
      apiKey?: {
        id: string;
        userId: string;
        roleId: string | null;
      };
    }
  }
}

/**
 * Middleware to authenticate JWT token
 * Usage: router.get('/protected', authenticate, handler)
 */
export function authenticate(req: Request, res: Response, next: NextFunction) {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'No authorization header provided',
      });
    }

    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid authorization header format. Expected: Bearer <token>',
      });
    }

    const token = parts[1];

    // Verify and decode token
    const decoded = jwtService.verifyAccessToken(token);

    // Attach user to request
    req.user = decoded;

    next();
  } catch (error: any) {
    logger.warn('Authentication failed', { error: error.message });
    return res.status(401).json({
      error: 'Unauthorized',
      message: error.message || 'Invalid or expired token',
    });
  }
}

/**
 * Middleware to authenticate API key
 * Usage: router.post('/data', authenticateApiKey, handler)
 */
export async function authenticateApiKey(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'No API key provided',
      });
    }

    // Verify API key
    const validKey = await apiKeyService.verifyApiKey(apiKey);

    if (!validKey) {
      return res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid or expired API key',
      });
    }

    // Attach API key info to request
    req.apiKey = {
      id: validKey.id,
      userId: validKey.user_id as string,
      roleId: validKey.role_id as string,
    };

    next();
  } catch (error: any) {
    logger.warn('API key authentication failed', { error: error.message });
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid API key',
    });
  }
}

/**
 * Middleware to allow either JWT or API key authentication
 * Usage: router.get('/data', authenticateEither, handler)
 */
export async function authenticateEither(
  req: Request,
  res: Response,
  next: NextFunction
) {
  const authHeader = req.headers.authorization;
  const apiKey = req.headers['x-api-key'] as string;

  // Try JWT first
  if (authHeader) {
    authenticate(req, res, next);
  }
  // Try API key
  else if (apiKey) {
    await authenticateApiKey(req, res, next);
  }
  // Neither provided
  else {
    return res.status(401).json({
      error: 'Unauthorized',
      message: 'No authentication credentials provided',
    });
  }
}

/**
 * Optional authentication - doesn't fail if no auth provided
 * Usage: router.get('/public', optionalAuthenticate, handler)
 */
export function optionalAuthenticate(
  req: Request,
  res: Response,
  next: NextFunction
) {
  try {
    const authHeader = req.headers.authorization;

    if (authHeader) {
      const parts = authHeader.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        const token = parts[1];
        const decoded = jwtService.verifyAccessToken(token);
        req.user = decoded;
      }
    }

    next();
  } catch (error) {
    // Ignore errors for optional auth
    next();
  }
}
