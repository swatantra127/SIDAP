import { Request, Response, NextFunction } from 'express';
import getRawBody from 'raw-body';
import logger from '../utils/logger';

/**
 * Mask sensitive header values for logging
 */
const maskSensitiveHeaders = (headers: any): any => {
  const masked = { ...headers };
  const sensitiveHeaders = ['authorization', 'cookie', 'x-api-key'];
  
  sensitiveHeaders.forEach(header => {
    if (masked[header]) {
      const value = masked[header];
      // Show first 10 chars + masked rest
      masked[header] = value.substring(0, 10) + '***MASKED***';
    }
  });
  
  return masked;
};

/**
 * Mask sensitive data in request body
 */
const maskSensitiveBody = (body: any): any => {
  if (!body || typeof body !== 'object') {
    return body;
  }
  
  const masked = { ...body };
  const sensitiveFields = ['password', 'confirmPassword', 'currentPassword', 'newPassword'];
  
  sensitiveFields.forEach(field => {
    if (masked[field]) {
      masked[field] = '***MASKED***';
    }
  });
  
  return masked;
};

/**
 * Request logging middleware with body capture
 */
export const requestLogger = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const startTime = Date.now();

  // Prepare detailed request info
  const requestInfo: any = {
    method: req.method,
    url: req.url,
    path: req.path,
    query: req.query,
    params: req.params,
    ip: req.ip,
    userAgent: req.get('user-agent'),
    contentType: req.get('content-type'),
    contentLength: req.get('content-length'),
    headers: maskSensitiveHeaders(req.headers),
  };

  // Capture body for non-GET requests
  if (req.method !== 'GET' && req.method !== 'HEAD' && !req.body) {
    try {
      const rawBody = await getRawBody(req, {
        length: req.headers['content-length'],
        limit: '1mb',
        encoding: 'utf8',
      });

      // Save raw body for proxy to use later
      (req as any).rawBody = rawBody;

      // Try to parse as JSON for logging
      if (rawBody) {
        try {
          const parsedBody = JSON.parse(rawBody);
          requestInfo.body = maskSensitiveBody(parsedBody);
        } catch (e) {
          // Not JSON, log as string (truncate if too long)
          requestInfo.bodyRaw = rawBody.length > 500 
            ? rawBody.substring(0, 500) + '... (truncated)'
            : rawBody;
        }
      }
    } catch (err) {
      // Body already consumed or error reading
      requestInfo.bodyError = 'Could not capture body';
    }
  } else if (req.body) {
    // Body already parsed by middleware
    requestInfo.body = maskSensitiveBody(req.body);
  }

  // Log request
  logger.info('📥 Incoming request', requestInfo);

  // Log response when finished
  res.on('finish', () => {
    const duration = Date.now() - startTime;
    
    logger.info('📤 Request completed', {
      method: req.method,
      path: req.path,
      status: res.statusCode,
      statusText: res.statusMessage,
      durationMs: duration,
      contentLength: res.get('content-length'),
    });
  });

  next();
};
