import { Router } from 'express';
import { apiKeyController } from '../controllers/apiKey.controller';
import { authenticate } from '../middleware/auth.middleware';
import { validate, createApiKeySchema } from '../validation/schemas';

const router = Router();

/**
 * All API key routes require authentication
 */
router.use(authenticate);

/**
 * API key management routes
 */

// Create new API key
router.post(
  '/',
  validate(createApiKeySchema),
  apiKeyController.createApiKey
);

// List user's API keys
router.get('/', apiKeyController.listApiKeys);

// Revoke API key
router.post('/:id/revoke', apiKeyController.revokeApiKey);

// Delete API key
router.delete('/:id', apiKeyController.deleteApiKey);

// Get API key permissions
router.get('/:id/permissions', apiKeyController.getApiKeyPermissions);

export default router;
