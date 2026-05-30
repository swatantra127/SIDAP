import { query } from '../database';
import { Permission } from '../types';
import redisService from './redis.service';
import logger from '../utils/logger';

/**
 * Permission Service with Redis Caching
 * 
 * This service implements a production-ready permission lookup system with caching.
 * Permissions are derived from user roles and cached in Redis for performance.
 */
export class PermissionService {
  // Cache TTL: 15 minutes
  private readonly CACHE_TTL = 900;

  /**
   * Get user permissions with caching
   * 
   * This is the primary method for checking user permissions.
   * It first checks Redis cache, then falls back to database if needed.
   */
  async getUserPermissions(userId: string): Promise<Permission[]> {
    const cacheKey = `user:${userId}:permissions`;

    try {
      // Try to get from cache first
      const cached = await redisService.get<Permission[]>(cacheKey);
      if (cached) {
        logger.debug('Permission cache hit', { userId });
        return cached;
      }

      // Cache miss - fetch from database
      logger.debug('Permission cache miss', { userId });
      const permissions = await this.fetchUserPermissionsFromDB(userId);

      // Store in cache for next time
      await redisService.set(cacheKey, permissions, this.CACHE_TTL);

      return permissions;
    } catch (error) {
      logger.error('Failed to get user permissions', { error, userId });
      // On error, try direct DB lookup
      return this.fetchUserPermissionsFromDB(userId);
    }
  }

  /**
   * Get permissions as string array (commonly used format)
   */
  async getUserPermissionNames(userId: string): Promise<string[]> {
    const permissions = await this.getUserPermissions(userId);
    return permissions.map(p => p.name);
  }

  /**
   * Check if user has a specific permission
   */
  async hasPermission(userId: string, permissionName: string): Promise<boolean> {
    const permissions = await this.getUserPermissionNames(userId);
    return permissions.includes(permissionName);
  }

  /**
   * Check if user has any of the specified permissions
   */
  async hasAnyPermission(userId: string, permissionNames: string[]): Promise<boolean> {
    const permissions = await this.getUserPermissionNames(userId);
    return permissionNames.some(perm => permissions.includes(perm));
  }

  /**
   * Check if user has all of the specified permissions
   */
  async hasAllPermissions(userId: string, permissionNames: string[]): Promise<boolean> {
    const permissions = await this.getUserPermissionNames(userId);
    return permissionNames.every(perm => permissions.includes(perm));
  }

  /**
   * Invalidate user permission cache
   * Call this when user roles change
   */
  async invalidateUserPermissionCache(userId: string): Promise<void> {
    const cacheKey = `user:${userId}:permissions`;
    await redisService.del(cacheKey);
    logger.info('Permission cache invalidated', { userId });
  }

  /**
   * Invalidate all permission caches
   * Call this when permissions or role-permission mappings change
   */
  async invalidateAllPermissionCaches(): Promise<void> {
    await redisService.delPattern('user:*:permissions');
    logger.info('All permission caches invalidated');
  }

  /**
   * Fetch permissions directly from database
   * Private method - always use getUserPermissions() instead
   */
  private async fetchUserPermissionsFromDB(userId: string): Promise<Permission[]> {
    const result = await query(
      `SELECT DISTINCT p.* FROM permissions p
       INNER JOIN role_permissions rp ON p.id = rp.permission_id
       INNER JOIN user_roles ur ON rp.role_id = ur.role_id
       WHERE ur.user_id = $1
       ORDER BY p.resource, p.action`,
      [userId]
    );
    return result.rows;
  }

  /**
   * Get API key permissions with caching
   */
  async getApiKeyPermissions(keyId: string): Promise<string[]> {
    const cacheKey = `apikey:${keyId}:permissions`;

    try {
      const cached = await redisService.get<string[]>(cacheKey);
      if (cached) {
        return cached;
      }

      const result = await query(
        `SELECT p.name FROM permissions p
         INNER JOIN role_permissions rp ON p.id = rp.permission_id
         INNER JOIN api_keys ak ON rp.role_id = ak.role_id
         WHERE ak.id = $1`,
        [keyId]
      );

      const permissions = result.rows.map((row: any) => row.name);
      await redisService.set(cacheKey, permissions, this.CACHE_TTL);

      return permissions;
    } catch (error) {
      logger.error('Failed to get API key permissions', { error, keyId });
      return [];
    }
  }

  /**
   * Invalidate API key permission cache
   */
  async invalidateApiKeyPermissionCache(keyId: string): Promise<void> {
    const cacheKey = `apikey:${keyId}:permissions`;
    await redisService.del(cacheKey);
    logger.info('API key permission cache invalidated', { keyId });
  }
}

export const permissionService = new PermissionService();
export default permissionService;
