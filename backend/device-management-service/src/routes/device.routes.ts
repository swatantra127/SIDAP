import { Router } from 'express';
import * as deviceController from '../controllers/device.controller';
import { authenticate } from '../middleware/auth.middleware';
import {
  validate,
  deviceRegistrationSchema,
  deviceUpdateSchema,
  deviceHeartbeatSchema,
} from '../validation/schemas';

const router = Router();

// All routes require authentication (JWT or API key)
router.use(authenticate);

// Device CRUD
router.post('/devices', validate(deviceRegistrationSchema), deviceController.registerDevice);
router.get('/devices', deviceController.getUserDevices);
router.get('/devices/:deviceId', deviceController.getDevice);
router.put('/devices/:deviceId', validate(deviceUpdateSchema), deviceController.updateDevice);
router.delete('/devices/:deviceId', deviceController.deleteDevice);

// Device operations
router.post('/devices/:deviceId/heartbeat', validate(deviceHeartbeatSchema), deviceController.recordHeartbeat);

// Statistics
router.get('/stats', deviceController.getDeviceStats);

export default router;
