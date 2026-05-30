import { Request, Response, NextFunction } from 'express';
import logger from '../utils/logger';
import { dataIngestionErrors } from '../utils/metrics';

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public isOperational = true
  ) {
    super(message);
    Object.setPrototypeOf(this, AppError.prototype);
  }
}

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
) {
  if (err instanceof AppError) {
    logger.error('Application error', {
      statusCode: err.statusCode,
      message: err.message,
      path: req.path,
      method: req.method,
    });

    dataIngestionErrors.inc({ error_type: 'application_error' });

    return res.status(err.statusCode).json({
      status: 'error',
      error: err.message,
    });
  }

  // Unhandled errors
  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
  });

  dataIngestionErrors.inc({ error_type: 'unhandled_error' });

  return res.status(500).json({
    status: 'error',
    error: 'Internal server error',
  });
}

// Async handler wrapper
export const asyncHandler = (fn: Function) => {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
};
