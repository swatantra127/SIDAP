import { Request, Response, NextFunction } from 'express';
import { jwtService } from '../services/jwt.service';
import permissionService from '../services/permission.service';
import logger from '../utils/logger';

/**
 * Example Permission Middleware
 * 
 * This middleware demonstrates how to check permissions using the cached permissionService.
 * Use this as a template for creating authorization middleware in your routes.
 */

/**
 * Middleware to verify JWT and attach user to request
 */
export const authenticate = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.substring(7);
    const decoded = jwtService.verifyAccessToken(token);

    // Attach user info to request
    (req as any).user = decoded;

    next();
  } catch (error) {
    logger.warn('Authentication failed', { error });
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
};

/**
 * Middleware factory to require specific permission
 * 
 * Example usage:
 *   router.get('/users', authenticate, requirePermission('read:users'), getUsers);
 */
export const requirePermission = (permissionName: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      // Check permission using cached service
      const hasPermission = await permissionService.hasPermission(
        user.userId,
        permissionName
      );

      if (!hasPermission) {
        logger.warn('Permission denied', {
          userId: user.userId,
          permission: permissionName,
        });
        return res.status(403).json({
          error: 'Forbidden',
          message: `Permission '${permissionName}' required`,
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check failed', { error });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
};

/**
 * Middleware factory to require any of the specified permissions
 * 
 * Example usage:
 *   router.get('/admin', authenticate, requireAnyPermission(['admin:read', 'admin:write']), adminPanel);
 */
export const requireAnyPermission = (permissionNames: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const hasAnyPermission = await permissionService.hasAnyPermission(
        user.userId,
        permissionNames
      );

      if (!hasAnyPermission) {
        logger.warn('Permission denied', {
          userId: user.userId,
          permissions: permissionNames,
        });
        return res.status(403).json({
          error: 'Forbidden',
          message: 'Insufficient permissions',
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check failed', { error });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
};

/**
 * Middleware factory to require all of the specified permissions
 * 
 * Example usage:
 *   router.delete('/users/:id', authenticate, requireAllPermissions(['read:users', 'delete:users']), deleteUser);
 */
export const requireAllPermissions = (permissionNames: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      const hasAllPermissions = await permissionService.hasAllPermissions(
        user.userId,
        permissionNames
      );

      if (!hasAllPermissions) {
        logger.warn('Permission denied', {
          userId: user.userId,
          permissions: permissionNames,
        });
        return res.status(403).json({
          error: 'Forbidden',
          message: 'All required permissions must be granted',
        });
      }

      next();
    } catch (error) {
      logger.error('Permission check failed', { error });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
};

/**
 * Middleware factory to require specific role
 * 
 * Example usage:
 *   router.get('/admin', authenticate, requireRole('admin'), adminPanel);
 */
export const requireRole = (roleName: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = (req as any).user;
      if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
      }

      // Roles are in JWT, so we can check directly
      const hasRole = user.roles && user.roles.includes(roleName);

      if (!hasRole) {
        logger.warn('Role check failed', {
          userId: user.userId,
          requiredRole: roleName,
          userRoles: user.roles,
        });
        return res.status(403).json({
          error: 'Forbidden',
          message: `Role '${roleName}' required`,
        });
      }

      next();
    } catch (error) {
      logger.error('Role check failed', { error });
      return res.status(500).json({ error: 'Internal server error' });
    }
  };
};

/**
 * Helper to get user permissions for the current request
 * Useful for conditional UI logic or returning permissions in API response
 */
export const getUserPermissions = async (req: Request): Promise<string[]> => {
  const user = (req as any).user;
  if (!user) {
    return [];
  }

  return permissionService.getUserPermissionNames(user.userId);
};
