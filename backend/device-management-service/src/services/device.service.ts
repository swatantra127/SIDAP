import { v4 as uuidv4 } from 'uuid';
import axios from 'axios';
import db from '../database';
import redisService from './redis.service';
import config from '../config';
import logger from '../utils/logger';
import { Device, DeviceRegistration, DeviceUpdate, DeviceStatus, DeviceHeartbeat } from '../types';
import { devicesRegistered, devicesActive, deviceHeartbeats } from '../utils/metrics';

class DeviceService {
  private readonly CACHE_PREFIX = 'device:';

  async registerDevice(
    userId: string,
    registration: DeviceRegistration,
    authToken?: string
  ): Promise<{ device: Device; api_key?: string }> {
    const deviceId = `device-${uuidv4()}`;
    
    const query = `
      INSERT INTO devices (
        device_id, device_name, device_type, manufacturer, model,
        firmware_version, hardware_version, user_id, location, metadata, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *
    `;

    const values = [
      deviceId,
      registration.device_name,
      registration.device_type,
      registration.manufacturer || null,
      registration.model || null,
      config.device.defaultFirmwareVersion,
      registration.hardware_version || null,
      userId,
      registration.location || null,
      registration.metadata ? JSON.stringify(registration.metadata) : null,
      DeviceStatus.PROVISIONING,
    ];

    const result = await db.query(query, values);
    const device = result.rows[0];

    // Generate API key for the device (if auth token provided)
    let apiKey: string | undefined;
    if (authToken) {
      try {
        const apiKeyResponse = await axios.post(
          `${config.auth.serviceUrl}/api/v1/api-keys`,
          {
            name: `${device.device_name} (${deviceId})`,
            expires_in_days: 365,
          },
          {
            headers: {
              Authorization: `Bearer ${authToken}`,
            },
            timeout: 5000,
          }
        );
        apiKey = apiKeyResponse.data.api_key.key;
        logger.info('API key generated for device', { device_id: deviceId });
      } catch (error: any) {
        logger.error('Failed to generate API key for device', {
          device_id: deviceId,
          error: error.message,
        });
        // Don't fail device registration if API key generation fails
      }
    }

    // Log event
    await this.logDeviceEvent(deviceId, 'device_registered', { registration });

    // Update metrics
    devicesRegistered.inc({ device_type: device.device_type });
    devicesActive.inc({ device_type: device.device_type, status: device.status });

    logger.info('Device registered', { device_id: deviceId, user_id: userId });
    return { device, api_key: apiKey };
  }

  async getDevice(deviceId: string): Promise<Device | null> {
    // Try cache first
    const cached = await redisService.get(`${this.CACHE_PREFIX}${deviceId}`);
    if (cached) {
      return JSON.parse(cached);
    }

    const result = await db.query('SELECT * FROM devices WHERE device_id = $1', [deviceId]);
    if (result.rows.length === 0) return null;

    const device = result.rows[0];
    
    // Cache for 5 minutes
    await redisService.set(
      `${this.CACHE_PREFIX}${deviceId}`,
      JSON.stringify(device),
      config.redis.cacheTtl
    );

    return device;
  }

  async getUserDevices(userId: string, filters?: { status?: string; device_type?: string }): Promise<Device[]> {
    let query = 'SELECT * FROM devices WHERE user_id = $1';
    const params: any[] = [userId];
    let paramCount = 1;

    if (filters?.status) {
      paramCount++;
      query += ` AND status = $${paramCount}`;
      params.push(filters.status);
    }

    if (filters?.device_type) {
      paramCount++;
      query += ` AND device_type = $${paramCount}`;
      params.push(filters.device_type);
    }

    query += ' ORDER BY created_at DESC';

    const result = await db.query(query, params);
    return result.rows;
  }

  async updateDevice(deviceId: string, update: DeviceUpdate): Promise<Device> {
    const fields: string[] = [];
    const values: any[] = [];
    let paramCount = 0;

    if (update.device_name !== undefined) {
      paramCount++;
      fields.push(`device_name = $${paramCount}`);
      values.push(update.device_name);
    }

    if (update.location !== undefined) {
      paramCount++;
      fields.push(`location = $${paramCount}`);
      values.push(update.location);
    }

    if (update.status !== undefined) {
      paramCount++;
      fields.push(`status = $${paramCount}`);
      values.push(update.status);
    }

    if (update.metadata !== undefined) {
      paramCount++;
      fields.push(`metadata = $${paramCount}`);
      values.push(JSON.stringify(update.metadata));
    }

    if (fields.length === 0) {
      throw new Error('No fields to update');
    }

    paramCount++;
    values.push(deviceId);

    const query = `
      UPDATE devices
      SET ${fields.join(', ')}
      WHERE device_id = $${paramCount}
      RETURNING *
    `;

    const result = await db.query(query, values);
    const device = result.rows[0];

    // Invalidate cache
    await redisService.del(`${this.CACHE_PREFIX}${deviceId}`);

    // Log event
    await this.logDeviceEvent(deviceId, 'device_updated', { update });

    logger.info('Device updated', { device_id: deviceId });
    return device;
  }

  async deleteDevice(deviceId: string): Promise<void> {
    await db.query('DELETE FROM devices WHERE device_id = $1', [deviceId]);
    await redisService.del(`${this.CACHE_PREFIX}${deviceId}`);
    
    await this.logDeviceEvent(deviceId, 'device_deleted', {});
    
    logger.info('Device deleted', { device_id: deviceId });
  }

  async recordHeartbeat(heartbeat: DeviceHeartbeat): Promise<void> {
    const query = `
      UPDATE devices
      SET last_seen_at = $1,
          firmware_version = $2,
          status = CASE WHEN status = 'provisioning' THEN 'active' ELSE status END
      WHERE device_id = $3
    `;

    await db.query(query, [
      heartbeat.timestamp,
      heartbeat.firmware_version,
      heartbeat.device_id,
    ]);

    // Invalidate cache
    await redisService.del(`${this.CACHE_PREFIX}${heartbeat.device_id}`);

    // Update metrics
    deviceHeartbeats.inc({ device_id: heartbeat.device_id });

    logger.debug('Device heartbeat recorded', {
      device_id: heartbeat.device_id,
      uptime: heartbeat.uptime_seconds,
    });
  }

  async getDeviceStats(userId: string): Promise<any> {
    const query = `
      SELECT
        COUNT(*) as total_devices,
        COUNT(CASE WHEN status = 'active' THEN 1 END) as active_devices,
        COUNT(CASE WHEN status = 'inactive' THEN 1 END) as inactive_devices,
        COUNT(CASE WHEN status = 'maintenance' THEN 1 END) as maintenance_devices,
        COUNT(CASE WHEN last_seen_at > NOW() - INTERVAL '5 minutes' THEN 1 END) as online_devices
      FROM devices
      WHERE user_id = $1
    `;

    const result = await db.query(query, [userId]);
    return result.rows[0];
  }

  private async logDeviceEvent(deviceId: string, eventType: string, eventData: any): Promise<void> {
    try {
      await db.query(
        'INSERT INTO device_events (device_id, event_type, event_data) VALUES ($1, $2, $3)',
        [deviceId, eventType, JSON.stringify(eventData)]
      );
    } catch (error: any) {
      logger.error('Failed to log device event', {
        device_id: deviceId,
        event_type: eventType,
        error: error.message,
      });
    }
  }
}

export const deviceService = new DeviceService();
export default deviceService;
