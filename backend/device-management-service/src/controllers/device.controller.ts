import { Response } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/error.middleware';
import deviceService from '../services/device.service';
import { DeviceRegistration, DeviceUpdate, DeviceHeartbeat } from '../types';

export const registerDevice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.user_id;
  const registration: DeviceRegistration = req.body;

  // Extract JWT token from Authorization header to pass to device service
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7) : undefined;

  const result = await deviceService.registerDevice(userId, registration, token);

  res.status(201).json({
    success: true,
    device: result.device,
    api_key: result.api_key,
    warning: result.api_key ? 'Save this API key now. You will not be able to see it again!' : undefined,
  });
});

export const getDevice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { deviceId } = req.params;
  const userId = req.user!.user_id;

  const device = await deviceService.getDevice(deviceId);

  if (!device) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }

  // Verify ownership
  if (device.user_id !== userId) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  res.json({ success: true, device });
});

export const getUserDevices = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.user_id;
  const { status, device_type } = req.query;

  const devices = await deviceService.getUserDevices(userId, {
    status: status as string,
    device_type: device_type as string,
  });

  res.json({
    success: true,
    count: devices.length,
    devices,
  });
});

export const updateDevice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { deviceId } = req.params;
  const userId = req.user!.user_id;
  const update: DeviceUpdate = req.body;

  // Verify ownership
  const existingDevice = await deviceService.getDevice(deviceId);
  if (!existingDevice) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }

  if (existingDevice.user_id !== userId) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  const device = await deviceService.updateDevice(deviceId, update);

  res.json({ success: true, device });
});

export const deleteDevice = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { deviceId } = req.params;
  const userId = req.user!.user_id;

  // Verify ownership
  const existingDevice = await deviceService.getDevice(deviceId);
  if (!existingDevice) {
    res.status(404).json({ error: 'Device not found' });
    return;
  }

  if (existingDevice.user_id !== userId) {
    res.status(403).json({ error: 'Access denied' });
    return;
  }

  await deviceService.deleteDevice(deviceId);

  res.json({ success: true, message: 'Device deleted' });
});

export const recordHeartbeat = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { deviceId } = req.params;
  const heartbeatData = req.body;

  const heartbeat: DeviceHeartbeat = {
    device_id: deviceId,
    timestamp: new Date(),
    firmware_version: heartbeatData.firmware_version,
    uptime_seconds: heartbeatData.uptime_seconds,
    metadata: heartbeatData.metadata,
  };

  await deviceService.recordHeartbeat(heartbeat);

  res.json({ success: true, message: 'Heartbeat recorded' });
});

export const getDeviceStats = asyncHandler(async (req: AuthRequest, res: Response) => {
  const userId = req.user!.user_id;

  const stats = await deviceService.getDeviceStats(userId);

  res.json({ success: true, stats });
});
