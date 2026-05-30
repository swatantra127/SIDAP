import { query } from '../database';
import { PoolClient } from 'pg';
import { User, UserWithRoles, RegisterRequest, Role, Permission } from '../types';
import { passwordService } from './password.service';
import permissionService from './permission.service';
import { AppError } from '../middleware/error.middleware';
import logger from '../utils/logger';

export class UserService {
  /**
   * Create new user (non-transactional - for backward compatibility)
   */
  async createUser(data: RegisterRequest): Promise<User> {
    // Validate password
    const passwordValidation = passwordService.validatePassword(data.password);
    if (!passwordValidation.valid) {
      throw new AppError(passwordValidation.errors.join(', '), 400);
    }

    // Check if user already exists
    const existing = await this.findByEmail(data.email);
    if (existing) {
      throw new AppError('User with this email already exists', 409);
    }

    // Hash password
    const passwordHash = await passwordService.hashPassword(data.password);

    // Insert user
    const result = await query(
      `INSERT INTO users (email, password_hash, first_name, last_name)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [data.email, passwordHash, data.first_name, data.last_name]
    );

    const user = result.rows[0];

    // Assign default 'user' role
    await this.assignRole(user.id, 'user');

    logger.info('User created', { userId: user.id, email: user.email });

    return user;
  }

  /**
   * Create new user with transaction support (for atomic operations)
   */
  async createUserWithTransaction(data: RegisterRequest, client: PoolClient): Promise<User> {
    // Validate password
    const passwordValidation = passwordService.validatePassword(data.password);
    if (!passwordValidation.valid) {
      throw new AppError(passwordValidation.errors.join(', '), 400);
    }

    // Check if user already exists
    const existingResult = await client.query(
      'SELECT * FROM users WHERE email = $1',
      [data.email]
    );
    
    if (existingResult.rows.length > 0) {
      throw new AppError('User with this email already exists', 409);
    }

    // Hash password
    const passwordHash = await passwordService.hashPassword(data.password);

    // Insert user
    const result = await client.query(
      `INSERT INTO users (email, password_hash, first_name, last_name)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [data.email, passwordHash, data.first_name, data.last_name]
    );

    const user = result.rows[0];

    // Assign default 'user' role (within same transaction)
    await client.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = $2
       ON CONFLICT DO NOTHING`,
      [user.id, 'user']
    );
    
    // Invalidate permission cache when roles change
    await permissionService.invalidateUserPermissionCache(user.id);
    
    logger.info('User created', { userId: user.id, email: user.email });
    logger.info('Role assigned to user', { userId: user.id, roleName: 'user' });

    return user;
  }

  /**
   * Find user by ID
   */
  async findById(userId: string): Promise<User | null> {
    const result = await query('SELECT * FROM users WHERE id = $1', [userId]);
    return result.rows[0] || null;
  }

  /**
   * Find user by email
   */
  async findByEmail(email: string): Promise<User | null> {
    const result = await query('SELECT * FROM users WHERE email = $1', [email]);
    return result.rows[0] || null;
  }

  /**
   * Get user with roles and permissions
   */
  async getUserWithRoles(userId: string): Promise<UserWithRoles | null> {
    const user = await this.findById(userId);
    if (!user) return null;

    const roles = await this.getUserRoles(userId);
    // Use cached permission service instead of direct DB query
    const permissions = await permissionService.getUserPermissions(userId);

    return {
      ...user,
      roles,
      permissions,
    };
  }

  /**
   * Get user roles
   */
  async getUserRoles(userId: string): Promise<Role[]> {
    const result = await query(
      `SELECT r.* FROM roles r
       INNER JOIN user_roles ur ON r.id = ur.role_id
       WHERE ur.user_id = $1`,
      [userId]
    );
    return result.rows;
  }

  /**
   * Get user permissions (direct DB query, no caching)
   * NOTE: For permission checks, use permissionService.getUserPermissions() instead (cached)
   * This method is kept for backward compatibility or when fresh data is explicitly needed
   */
  async getUserPermissions(userId: string): Promise<Permission[]> {
    const result = await query(
      `SELECT DISTINCT p.* FROM permissions p
       INNER JOIN role_permissions rp ON p.id = rp.permission_id
       INNER JOIN user_roles ur ON rp.role_id = ur.role_id
       WHERE ur.user_id = $1`,
      [userId]
    );
    return result.rows;
  }

  /**
   * Assign role to user
   */
  async assignRole(userId: string, roleName: string): Promise<void> {
    await query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = $2
       ON CONFLICT DO NOTHING`,
      [userId, roleName]
    );
    
    // Invalidate permission cache when roles change
    await permissionService.invalidateUserPermissionCache(userId);
    
    logger.info('Role assigned to user', { userId, roleName });
  }

  /**
   * Remove role from user
   */
  async removeRole(userId: string, roleName: string): Promise<void> {
    await query(
      `DELETE FROM user_roles
       WHERE user_id = $1 AND role_id = (SELECT id FROM roles WHERE name = $2)`,
      [userId, roleName]
    );
    
    // Invalidate permission cache when roles change
    await permissionService.invalidateUserPermissionCache(userId);
    
    logger.info('Role removed from user', { userId, roleName });
  }

  /**
   * Update user
   */
  async updateUser(
    userId: string,
    data: Partial<Pick<User, 'first_name' | 'last_name' | 'is_active' | 'is_verified'>>
  ): Promise<User> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramIndex = 1;

    if (data.first_name !== undefined) {
      fields.push(`first_name = $${paramIndex++}`);
      values.push(data.first_name);
    }
    if (data.last_name !== undefined) {
      fields.push(`last_name = $${paramIndex++}`);
      values.push(data.last_name);
    }
    if (data.is_active !== undefined) {
      fields.push(`is_active = $${paramIndex++}`);
      values.push(data.is_active);
    }
    if (data.is_verified !== undefined) {
      fields.push(`is_verified = $${paramIndex++}`);
      values.push(data.is_verified);
    }

    fields.push(`updated_at = CURRENT_TIMESTAMP`);
    values.push(userId);

    const result = await query(
      `UPDATE users SET ${fields.join(', ')} WHERE id = $${paramIndex} RETURNING *`,
      values
    );

    logger.info('User updated', { userId });

    return result.rows[0];
  }

  /**
   * Update password
   */
  async updatePassword(userId: string, newPassword: string): Promise<void> {
    // Validate password
    const passwordValidation = passwordService.validatePassword(newPassword);
    if (!passwordValidation.valid) {
      throw new Error(passwordValidation.errors.join(', '));
    }

    const passwordHash = await passwordService.hashPassword(newPassword);

    await query(
      'UPDATE users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2',
      [passwordHash, userId]
    );

    logger.info('Password updated', { userId });
  }

  /**
   * Update last login timestamp
   */
  async updateLastLogin(userId: string): Promise<void> {
    await query('UPDATE users SET last_login_at = CURRENT_TIMESTAMP WHERE id = $1', [userId]);
  }

  /**
   * Verify user email
   */
  async verifyEmail(userId: string): Promise<void> {
    await query(
      `UPDATE users SET is_verified = true, email_verified_at = CURRENT_TIMESTAMP WHERE id = $1`,
      [userId]
    );
    logger.info('Email verified', { userId });
  }

  /**
   * Enable 2FA
   */
  async enable2FA(userId: string, secret: string): Promise<void> {
    await query(
      'UPDATE users SET two_factor_enabled = true, two_factor_secret = $1 WHERE id = $2',
      [secret, userId]
    );
    logger.info('2FA enabled', { userId });
  }

  /**
   * Disable 2FA
   */
  async disable2FA(userId: string): Promise<void> {
    await query(
      'UPDATE users SET two_factor_enabled = false, two_factor_secret = NULL WHERE id = $1',
      [userId]
    );
    logger.info('2FA disabled', { userId });
  }

  /**
   * Delete user
   */
  async deleteUser(userId: string): Promise<void> {
    await query('DELETE FROM users WHERE id = $1', [userId]);
    logger.info('User deleted', { userId });
  }

  /**
   * List all users (with pagination)
   */
  async listUsers(limit: number = 50, offset: number = 0): Promise<User[]> {
    const result = await query(
      'SELECT * FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2',
      [limit, offset]
    );
    return result.rows;
  }

  /**
   * Check if user has permission
   */
  async hasPermission(userId: string, permissionName: string): Promise<boolean> {
    const result = await query(
      `SELECT EXISTS(
        SELECT 1 FROM permissions p
        INNER JOIN role_permissions rp ON p.id = rp.permission_id
        INNER JOIN user_roles ur ON rp.role_id = ur.role_id
        WHERE ur.user_id = $1 AND p.name = $2
      ) as has_permission`,
      [userId, permissionName]
    );
    return result.rows[0].has_permission;
  }

  /**
   * Check if user has role
   */
  async hasRole(userId: string, roleName: string): Promise<boolean> {
    const result = await query(
      `SELECT EXISTS(
        SELECT 1 FROM user_roles ur
        INNER JOIN roles r ON ur.role_id = r.id
        WHERE ur.user_id = $1 AND r.name = $2
      ) as has_role`,
      [userId, roleName]
    );
    return result.rows[0].has_role;
  }
}

export const userService = new UserService();
