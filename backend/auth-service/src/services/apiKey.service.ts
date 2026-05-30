import { query } from '../database';
import { ApiKey, CreateApiKeyRequest, ApiKeyResponse } from '../types';
import { passwordService } from './password.service';
import permissionService from './permission.service';
import redisService from './redis.service';
import logger from '../utils/logger';

export class ApiKeyService {
  /**
   * Create new API key
   */
  async createApiKey(
    userId: string,
    data: CreateApiKeyRequest
  ): Promise<ApiKeyResponse> {
    // Generate API key
    const apiKey = passwordService.generateApiKey();
    const keyHash = passwordService.hashApiKey(apiKey);
    const keyPrefix = passwordService.getApiKeyPrefix(apiKey);

    // Calculate expiry
    let expiresAt: Date | null = null;
    if (data.expires_in_days) {
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + data.expires_in_days);
    }

    // Get role ID if provided
    let roleId: string | null = null;
    if (data.role_name) {
      const roleResult = await query('SELECT id FROM roles WHERE name = $1', [
        data.role_name,
      ]);
      if (roleResult.rows.length > 0) {
        roleId = roleResult.rows[0].id;
      }
    }

    // Insert API key
    const result = await query(
      `INSERT INTO api_keys (key_hash, key_prefix, name, user_id, role_id, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, key_prefix, name, expires_at, created_at`,
      [keyHash, keyPrefix, data.name, userId, roleId, expiresAt]
    );

    const createdKey = result.rows[0];

    logger.info('API key created', {
      userId,
      keyId: createdKey.id,
      keyPrefix,
    });

    return {
      id: createdKey.id,
      key: apiKey, // Only returned once
      key_prefix: createdKey.key_prefix,
      name: createdKey.name,
      expires_at: createdKey.expires_at,
      created_at: createdKey.created_at,
    };
  }

  /**
   * Verify API key
   */
  async verifyApiKey(apiKey: string): Promise<ApiKey | null> {
    const keyHash = passwordService.hashApiKey(apiKey);

    const result = await query(
      `SELECT * FROM api_keys WHERE key_hash = $1 AND is_active = true`,
      [keyHash]
    );

    if (result.rows.length === 0) {
      return null;
    }

    const key = result.rows[0];

    // Check expiry
    if (key.expires_at && new Date() > new Date(key.expires_at)) {
      return null;
    }

    // Update last used
    await this.updateLastUsed(key.id);

    return key;
  }

  /**
   * Get API keys for user
   */
  async getUserApiKeys(userId: string): Promise<ApiKey[]> {
    const result = await query(
      `SELECT id, key_prefix, name, user_id, role_id, is_active, expires_at, last_used_at, created_at
       FROM api_keys
       WHERE user_id = $1
       ORDER BY created_at DESC`,
      [userId]
    );
    return result.rows;
  }

  /**
   * Revoke API key
   */
  async revokeApiKey(keyId: string, userId: string): Promise<void> {
    // Mark as inactive in database
    await query(
      'UPDATE api_keys SET is_active = false WHERE id = $1 AND user_id = $2',
      [keyId, userId]
    );
    
    // Delete cached validations from Redis (if they exist)
    // Note: The actual apiKey string is not stored, only hashed
    // So we rely on Pub/Sub to clear caches in other services
    // and TTL to expire stale Redis cache entries
    await this.invalidateCachedKey(keyId);
    
    // Publish revocation event to Redis Pub/Sub
    // This notifies other services to clear their local caches
    await this.publishRevocationEvent(keyId);
    
    logger.info('API key revoked', { keyId, userId });
  }

  /**
   * Invalidate cached API key data from Redis
   */
  private async invalidateCachedKey(keyId: string): Promise<void> {
    try {
      // Try to delete reverse mapping (keyId → apiKey)
      const cachedApiKey = await redisService.getRaw(`apikeyid:${keyId}`);
      if (cachedApiKey) {
        // Delete both the validation cache and reverse mapping
        await redisService.del(`apikey:${cachedApiKey}`);
        await redisService.del(`apikeyid:${keyId}`);
        logger.info('Deleted cached API key from Redis', { keyId });
      }
    } catch (error: any) {
      logger.warn('Failed to invalidate cached key', { keyId, error: error.message });
      // Don't throw - will expire via TTL anyway
    }
  }

  /**
   * Publish API key revocation event
   */
  private async publishRevocationEvent(keyId: string): Promise<void> {
    try {
      await redisService.publish('apikey:revoked', keyId);
      logger.info('Published API key revocation event', { keyId });
    } catch (error: any) {
      logger.warn('Failed to publish revocation event', { keyId, error: error.message });
      // Don't throw - revocation already succeeded in DB
    }
  }

  /**
   * Delete API key
   */

  /**
   * Delete API key
   */
  async deleteApiKey(keyId: string, userId: string): Promise<void> {
    await query('DELETE FROM api_keys WHERE id = $1 AND user_id = $2', [keyId, userId]);
    logger.info('API key deleted', { keyId, userId });
  }

  /**
   * Update last used timestamp
   */
  private async updateLastUsed(keyId: string): Promise<void> {
    await query(
      'UPDATE api_keys SET last_used_at = CURRENT_TIMESTAMP WHERE id = $1',
      [keyId]
    );
  }

  /**
   * Get API key permissions (with caching)
   */
  async getApiKeyPermissions(keyId: string): Promise<string[]> {
    return permissionService.getApiKeyPermissions(keyId);
  }

  /**
   * Clean up expired API keys
   */
  async cleanupExpiredKeys(): Promise<void> {
    const result = await query(
      'UPDATE api_keys SET is_active = false WHERE expires_at < CURRENT_TIMESTAMP AND is_active = true',
      []
    );
    logger.info('Expired API keys cleaned up', { count: result.rowCount });
  }
}

export const apiKeyService = new ApiKeyService();
