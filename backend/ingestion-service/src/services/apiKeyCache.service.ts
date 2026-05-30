import axios from 'axios';
import config from '../config';
import logger from '../utils/logger';
import redisService from './redis.service';

interface CachedApiKey {
  userId: string;
  roleId: string | null;
  keyId: string;
  expiresAt: number;
}

interface ValidationResponse {
  valid: boolean;
  user_id?: string;
  role_id?: string | null;
  key_id?: string;
  error?: string;
}

export class ApiKeyCache {
  private localCache: Map<string, CachedApiKey>;
  private isInitialized: boolean = false;

  constructor() {
    this.localCache = new Map();
  }

  /**
   * Initialize cache and subscribe to invalidation events
   */
  async initialize(): Promise<void> {
    if (this.isInitialized) return;

    // Subscribe to API key revocation events
    await this.subscribeToRevocationEvents();

    this.isInitialized = true;
    logger.info('API key cache initialized');
  }

  /**
   * Validate API key with multi-layer caching
   * Layer 1: Local memory cache (fastest)
   * Layer 2: Redis cache (fast)
   * Layer 3: HTTP call to auth service (slowest)
   */
  async validateApiKey(apiKey: string): Promise<{ userId: string; roleId: string | null; keyId: string } | null> {
    // Layer 1: Check local memory cache
    const localCached = this.localCache.get(apiKey);
    if (localCached && localCached.expiresAt > Date.now()) {
      logger.debug('API key validated from local cache', { keyId: localCached.keyId });
      return {
        userId: localCached.userId,
        roleId: localCached.roleId,
        keyId: localCached.keyId,
      };
    }

    // Layer 2: Check Redis cache
    try {
      const redisCached = await redisService.get(`apikey:${apiKey}`);
      if (redisCached) {
        const parsed: CachedApiKey = JSON.parse(redisCached);
        if (parsed.expiresAt > Date.now()) {
          // Update local cache
          this.localCache.set(apiKey, parsed);
          logger.debug('API key validated from Redis cache', { keyId: parsed.keyId });
          return {
            userId: parsed.userId,
            roleId: parsed.roleId,
            keyId: parsed.keyId,
          };
        }
      }
    } catch (error: any) {
      logger.warn('Redis cache lookup failed, falling back to HTTP', { error: error.message });
    }

    // Layer 3: Validate with auth service
    return await this.validateWithAuthService(apiKey);
  }

  /**
   * Validate API key with auth service and update caches
   */
  private async validateWithAuthService(apiKey: string): Promise<{ userId: string; roleId: string | null; keyId: string } | null> {
    try {
      const response = await axios.post<ValidationResponse>(
        `${config.auth.serviceUrl}/api/v1/auth/validate-api-key`,
        { api_key: apiKey },
        {
          timeout: 5000, // 5 second timeout
          headers: {
            'Content-Type': 'application/json',
          },
        }
      );

      if (response.data.valid && response.data.user_id && response.data.key_id) {
        const cached: CachedApiKey = {
          userId: response.data.user_id,
          roleId: response.data.role_id || null,
          keyId: response.data.key_id,
          expiresAt: Date.now() + config.auth.cacheTtl * 1000, // Convert to ms
        };

        // Update local cache (1-min TTL)
        this.localCache.set(apiKey, {
          ...cached,
          expiresAt: Date.now() + 60000, // 1 minute
        });

        // Update Redis cache (5-min TTL)
        try {
          // Store validation result
          await redisService.setex(`apikey:${apiKey}`, config.auth.cacheTtl, JSON.stringify(cached));
          // Store reverse mapping (keyId → apiKey) for cache invalidation
          await redisService.setex(`apikeyid:${cached.keyId}`, config.auth.cacheTtl, apiKey);
        } catch (error: any) {
          logger.warn('Failed to cache API key in Redis', { error: error.message });
        }

        logger.debug('API key validated from auth service', { keyId: cached.keyId });
        return {
          userId: cached.userId,
          roleId: cached.roleId,
          keyId: cached.keyId,
        };
      }

      return null;
    } catch (error: any) {
      if (error.response?.status === 401) {
        logger.debug('Invalid API key', { error: error.message });
        return null;
      }
      logger.error('Failed to validate API key with auth service', { error: error.message });
      throw new Error('API key validation failed');
    }
  }

  /**
   * Subscribe to API key revocation events
   */
  private async subscribeToRevocationEvents(): Promise<void> {
    try {
      await redisService.subscribe('apikey:revoked', async (keyId: string) => {
        logger.info('Received API key revocation event', { keyId });
        await this.invalidateKeyById(keyId);
      });
      logger.info('Subscribed to API key revocation events');
    } catch (error: any) {
      logger.error('Failed to subscribe to revocation events', { error: error.message });
    }
  }

  /**
   * Invalidate key by key ID (used when revocation event received)
   */
  private async invalidateKeyById(keyId: string): Promise<void> {
    // 1. Remove from local cache
    for (const [apiKey, cached] of this.localCache.entries()) {
      if (cached.keyId === keyId) {
        this.localCache.delete(apiKey);
        logger.debug('Invalidated API key from local cache', { keyId });
        break;
      }
    }

    // 2. Remove from Redis cache using reverse mapping
    try {
      const apiKey = await redisService.get(`apikeyid:${keyId}`);
      if (apiKey) {
        await redisService.del(`apikey:${apiKey}`);
        await redisService.del(`apikeyid:${keyId}`);
        logger.debug('Invalidated API key from Redis cache', { keyId });
      }
    } catch (error: any) {
      logger.warn('Failed to invalidate key from Redis', { keyId, error: error.message });
    }
  }

  /**
   * Clear all caches (for testing/debugging)
   */
  async clearCache(): Promise<void> {
    this.localCache.clear();
    logger.info('Local API key cache cleared');
  }
}

export default new ApiKeyCache();
