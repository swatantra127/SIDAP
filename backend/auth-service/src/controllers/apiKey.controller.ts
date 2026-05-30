import { Request, Response } from 'express';
import { apiKeyService } from '../services/apiKey.service';
import { CreateApiKeyRequest } from '../types';
import { asyncHandler } from '../middleware/error.middleware';
import logger from '../utils/logger';

export class ApiKeyController {
  /**
   * Create new API key
   * POST /api/v1/api-keys
   */
  createApiKey = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const data: CreateApiKeyRequest = req.body;
    const userId = req.user.userId;

    const apiKey = await apiKeyService.createApiKey(userId, data);

    logger.info('API key created', { userId, keyId: apiKey.id });

    res.status(201).json({
      message: 'API key created successfully',
      api_key: apiKey,
      warning: 'Save this API key now. You will not be able to see the full key again!',
    });
  });

  /**
   * List user's API keys
   * GET /api/v1/api-keys
   */
  listApiKeys = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const userId = req.user.userId;
    const keys = await apiKeyService.getUserApiKeys(userId);

    res.json({
      api_keys: keys.map(key => ({
        id: key.id,
        key_prefix: key.key_prefix,
        name: key.name,
        is_active: key.is_active,
        expires_at: key.expires_at,
        last_used_at: key.last_used_at,
        created_at: key.created_at,
      })),
    });
  });

  /**
   * Revoke API key
   * POST /api/v1/api-keys/:id/revoke
   */
  revokeApiKey = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { id } = req.params;
    const userId = req.user.userId;

    await apiKeyService.revokeApiKey(id, userId);

    logger.info('API key revoked', { userId, keyId: id });

    res.json({
      message: 'API key revoked successfully',
    });
  });

  /**
   * Delete API key
   * DELETE /api/v1/api-keys/:id
   */
  deleteApiKey = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { id } = req.params;
    const userId = req.user.userId;

    await apiKeyService.deleteApiKey(id, userId);

    logger.info('API key deleted', { userId, keyId: id });

    res.json({
      message: 'API key deleted successfully',
    });
  });

  /**
   * Get API key permissions
   * GET /api/v1/api-keys/:id/permissions
   */
  getApiKeyPermissions = asyncHandler(async (req: Request, res: Response) => {
    if (!req.user) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    const { id } = req.params;

    const permissions = await apiKeyService.getApiKeyPermissions(id);

    res.json({
      permissions,
    });
  });
}

export const apiKeyController = new ApiKeyController();
