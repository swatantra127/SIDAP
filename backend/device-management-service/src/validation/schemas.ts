import Joi from 'joi';

export const deviceRegistrationSchema = Joi.object({
  device_name: Joi.string().min(1).max(255).required(),
  device_type: Joi.string().min(1).max(100).required(),
  manufacturer: Joi.string().max(255).optional(),
  model: Joi.string().max(255).optional(),
  hardware_version: Joi.string().max(50).optional(),
  location: Joi.string().optional(),
  metadata: Joi.object().optional(),
});

export const deviceUpdateSchema = Joi.object({
  device_name: Joi.string().min(1).max(255).optional(),
  location: Joi.string().optional(),
  status: Joi.string().valid('provisioning', 'active', 'inactive', 'maintenance', 'decommissioned').optional(),
  metadata: Joi.object().optional(),
}).min(1);

export const deviceHeartbeatSchema = Joi.object({
  firmware_version: Joi.string().required(),
  uptime_seconds: Joi.number().integer().min(0).required(),
  metadata: Joi.object().optional(),
});

export const validate = (schema: Joi.Schema) => {
  return (req: any, res: any, next: any) => {
    const { error } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details[0].message });
    }
    next();
  };
};
