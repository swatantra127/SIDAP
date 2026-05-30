import { query } from '../database';
import { AuditLog } from '../types';

export class AuditService {
  /**
   * Log audit event
   */
  async log(data: {
    user_id?: string;
    action: string;
    resource?: string;
    resource_id?: string;
    ip_address?: string;
    user_agent?: string;
    status: 'success' | 'failure';
    metadata?: any;
  }): Promise<void> {
    await query(
      `INSERT INTO audit_logs (user_id, action, resource, resource_id, ip_address, user_agent, status, metadata)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        data.user_id,
        data.action,
        data.resource,
        data.resource_id,
        data.ip_address,
        data.user_agent,
        data.status,
        data.metadata ? JSON.stringify(data.metadata) : null,
      ]
    );
  }

  /**
   * Get audit logs for user
   */
  async getUserLogs(
    userId: string,
    limit: number = 50,
    offset: number = 0
  ): Promise<AuditLog[]> {
    const result = await query(
      `SELECT * FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
      [userId, limit, offset]
    );
    return result.rows;
  }

  /**
   * Get all audit logs (admin only)
   */
  async getAllLogs(limit: number = 100, offset: number = 0): Promise<AuditLog[]> {
    const result = await query(
      `SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT $1 OFFSET $2`,
      [limit, offset]
    );
    return result.rows;
  }

  /**
   * Search audit logs
   */
  async searchLogs(filters: {
    user_id?: string;
    action?: string;
    status?: 'success' | 'failure';
    start_date?: Date;
    end_date?: Date;
    limit?: number;
    offset?: number;
  }): Promise<AuditLog[]> {
    const conditions: string[] = [];
    const params: any[] = [];
    let paramIndex = 1;

    if (filters.user_id) {
      conditions.push(`user_id = $${paramIndex++}`);
      params.push(filters.user_id);
    }

    if (filters.action) {
      conditions.push(`action = $${paramIndex++}`);
      params.push(filters.action);
    }

    if (filters.status) {
      conditions.push(`status = $${paramIndex++}`);
      params.push(filters.status);
    }

    if (filters.start_date) {
      conditions.push(`created_at >= $${paramIndex++}`);
      params.push(filters.start_date);
    }

    if (filters.end_date) {
      conditions.push(`created_at <= $${paramIndex++}`);
      params.push(filters.end_date);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = filters.limit || 100;
    const offset = filters.offset || 0;

    params.push(limit, offset);

    const result = await query(
      `SELECT * FROM audit_logs ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex++} OFFSET $${paramIndex}`,
      params
    );

    return result.rows;
  }
}

export const auditService = new AuditService();
