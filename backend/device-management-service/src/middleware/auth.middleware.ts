import { Request, Response, NextFunction } from 'express';
import axios from 'axios';
import jwt from 'jsonwebtoken';
import config from '../config';
import logger from '../utils/logger';

interface AuthRequest extends Request {
  user?: {
    user_id: string;
    role_id?: string;
  };
}

/**
 * Authenticate with JWT token (for user requests from frontend)
 */
export const authenticateJWT = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : null;

    if (!token) {
      res.status(401).json({ error: 'Access token required' });
      return;
    }

    // Verify JWT token
    const jwtSecret = process.env.JWT_SECRET || 'change-me-in-production';
    const decoded = jwt.verify(token, jwtSecret) as {
      userId: string;
      email: string;
      roles: string[];
    };

    // Attach user info to request
    req.user = {
      user_id: decoded.userId,
    };

    next();
  } catch (error: any) {
    logger.error('JWT auth error', { error: error.message });
    res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Authenticate with API key (for IoT device requests)
 */
export const authenticateApiKey = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
      res.status(401).json({ error: 'API key required' });
      return;
    }

    // Validate API key with auth service
    const response = await axios.post(
      `${config.auth.serviceUrl}/api/v1/auth/validate-api-key`,
      { api_key: apiKey },
      { timeout: 5000 }
    );

    if (!response.data.valid) {
      res.status(401).json({ error: 'Invalid API key' });
      return;
    }

    // Attach user info to request
    req.user = {
      user_id: response.data.user_id,
      role_id: response.data.role_id,
    };

    next();
  } catch (error: any) {
    logger.error('Auth middleware error', { error: error.message });
    res.status(401).json({ error: 'Authentication failed' });
  }
};

/**
 * Authenticate with either JWT or API key
 * Try JWT first, fall back to API key
 */
export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers['authorization'];
  const apiKey = req.headers['x-api-key'];

  // Try JWT first (for user requests)
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authenticateJWT(req, res, next);
  }

  // Fall back to API key (for device requests)
  if (apiKey) {
    return authenticateApiKey(req, res, next);
  }

  res.status(401).json({ error: 'Authentication required (JWT token or API key)' });
};

export { AuthRequest };
