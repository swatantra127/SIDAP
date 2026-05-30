import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requirePermission } from '../middleware/permission.middleware';
import {
  validate,
  updateUserSchema,
  updatePasswordSchema,
  assignRoleSchema,
} from '../validation/schemas';

const router = Router();

/**
 * All user routes require authentication
 */
router.use(authenticate);

/**
 * User management routes
 */

// List all users (admin only)
router.get(
  '/',
  requirePermission('read:users'),
  userController.listUsers
);

// Get user by ID
router.get('/:id', userController.getUser);

// Update user
router.patch(
  '/:id',
  validate(updateUserSchema),
  userController.updateUser
);

// Update password
router.post(
  '/:id/password',
  validate(updatePasswordSchema),
  userController.updatePassword
);

// Delete user (admin only)
router.delete(
  '/:id',
  requirePermission('delete:users'),
  userController.deleteUser
);

/**
 * Role management routes
 */

// Assign role to user (admin only)
router.post(
  '/:id/roles',
  requirePermission('manage:roles'),
  validate(assignRoleSchema),
  userController.assignRole
);

// Remove role from user (admin only)
router.delete(
  '/:id/roles/:roleName',
  requirePermission('manage:roles'),
  userController.removeRole
);

/**
 * Permission check routes
 */

// Check if user has specific permission
router.get(
  '/:id/permissions/:permission',
  userController.checkPermission
);

export default router;
