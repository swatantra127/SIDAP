import { Request, Response } from 'express';
import { userService } from '../services/user.service';
import { asyncHandler } from '../middleware/error.middleware';
import logger from '../utils/logger';

export class UserController {
  /**
   * Get user by ID
   * GET /api/v1/users/:id
   */
  getUser = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    const user = await userService.getUserWithRoles(id);

    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        is_active: user.is_active,
        is_verified: user.is_verified,
        created_at: user.created_at,
        roles: user.roles,
        permissions: user.permissions,
      },
    });
  });

  /**
   * List all users (paginated)
   * GET /api/v1/users
   */
  listUsers = asyncHandler(async (req: Request, res: Response) => {
    const limit = parseInt(req.query.limit as string) || 50;
    const offset = parseInt(req.query.offset as string) || 0;

    const users = await userService.listUsers(limit, offset);

    res.json({
      users: users.map(user => ({
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        is_active: user.is_active,
        is_verified: user.is_verified,
        created_at: user.created_at,
      })),
      pagination: {
        limit,
        offset,
      },
    });
  });

  /**
   * Update user
   * PATCH /api/v1/users/:id
   */
  updateUser = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const updates = req.body;

    // Users can only update themselves unless they're admin
    if (req.user?.userId !== id) {
      // TODO: Check if user has admin role
      return res.status(403).json({ error: 'Forbidden' });
    }

    const user = await userService.updateUser(id, updates);

    res.json({
      message: 'User updated successfully',
      user: {
        id: user.id,
        email: user.email,
        first_name: user.first_name,
        last_name: user.last_name,
        is_active: user.is_active,
        is_verified: user.is_verified,
      },
    });
  });

  /**
   * Update user password
   * POST /api/v1/users/:id/password
   */
  updatePassword = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { current_password, new_password } = req.body;

    // Users can only update their own password
    if (req.user?.userId !== id) {
      return res.status(403).json({ error: 'Forbidden' });
    }

    // Verify current password
    const user = await userService.findById(id);
    if (!user || !user.password_hash) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { passwordService } = await import('../services/password.service');
    const isValid = await passwordService.verifyPassword(current_password, user.password_hash);

    if (!isValid) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }

    // Update password
    await userService.updatePassword(id, new_password);

    logger.info('Password updated', { userId: id });

    res.json({
      message: 'Password updated successfully',
    });
  });

  /**
   * Assign role to user
   * POST /api/v1/users/:id/roles
   */
  assignRole = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;
    const { role_name } = req.body;

    // TODO: Check if requester has admin role

    await userService.assignRole(id, role_name);

    res.json({
      message: `Role '${role_name}' assigned successfully`,
    });
  });

  /**
   * Remove role from user
   * DELETE /api/v1/users/:id/roles/:roleName
   */
  removeRole = asyncHandler(async (req: Request, res: Response) => {
    const { id, roleName } = req.params;

    // TODO: Check if requester has admin role

    await userService.removeRole(id, roleName);

    res.json({
      message: `Role '${roleName}' removed successfully`,
    });
  });

  /**
   * Delete user
   * DELETE /api/v1/users/:id
   */
  deleteUser = asyncHandler(async (req: Request, res: Response) => {
    const { id } = req.params;

    // TODO: Check if requester has admin role

    await userService.deleteUser(id);

    logger.info('User deleted', { userId: id });

    res.json({
      message: 'User deleted successfully',
    });
  });

  /**
   * Check if user has permission
   * GET /api/v1/users/:id/permissions/:permission
   */
  checkPermission = asyncHandler(async (req: Request, res: Response) => {
    const { id, permission } = req.params;

    const hasPermission = await userService.hasPermission(id, permission);

    res.json({
      has_permission: hasPermission,
    });
  });
}

export const userController = new UserController();
