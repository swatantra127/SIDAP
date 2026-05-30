import { Alert } from '../types';
import logger from '../utils/logger';
import config from '../config';

class EmailProvider {
  async send(alert: Alert, recipients: string[]): Promise<void> {
    if (!config.email.enabled) {
      logger.debug('Email disabled, skipping');
      return;
    }

    const subject = `[${alert.severity.toUpperCase()}] ${alert.ruleName}`;
    const body = this.generateEmailBody(alert);

    if (config.email.provider === 'console') {
      logger.info('📧 Email notification (console)', {
        to: recipients,
        subject,
        body,
      });
      return;
    }

    // In production, integrate with SendGrid, AWS SES, etc.
    logger.warn('Email provider not configured');
  }

  private generateEmailBody(alert: Alert): string {
    return `
Alert: ${alert.ruleName}
Severity: ${alert.severity}
Device: ${alert.deviceId}
Sensor: ${alert.sensorType}
Message: ${alert.message}
Timestamp: ${alert.timestamp}

Please investigate this alert immediately.
    `.trim();
  }
}

export const emailProvider = new EmailProvider();
export default emailProvider;
