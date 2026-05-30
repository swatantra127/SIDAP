import { AlertEvent } from '../types';
import emailProvider from '../providers/email.provider';
import webhookProvider from '../providers/webhook.provider';
import slackProvider from '../providers/slack.provider';
import logger from '../utils/logger';
import { notificationsSent, notificationDuration, notificationErrors } from '../utils/metrics';

class NotificationProcessor {
  async processAlert(alertEvent: AlertEvent): Promise<void> {
    const { alert } = alertEvent;

    logger.info('Processing alert for notifications', {
      ruleId: alert.ruleId,
      severity: alert.severity,
      deviceId: alert.deviceId,
    });

    // Send via multiple channels (could be configured per rule)
    await Promise.allSettled([
      this.sendEmail(alert),
      this.sendSlack(alert),
      // Webhook URLs would come from rule configuration
    ]);
  }

  private async sendEmail(alert: any): Promise<void> {
    const startTime = Date.now();
    try {
      // In production, get recipients from rule configuration or user preferences
      const recipients = ['admin@sidap.io'];
      await emailProvider.send(alert, recipients);
      
      const duration = (Date.now() - startTime) / 1000;
      notificationsSent.inc({ channel: 'email', status: 'success', severity: alert.severity });
      notificationDuration.observe({ channel: 'email' }, duration);
    } catch (error: any) {
      notificationsSent.inc({ channel: 'email', status: 'error', severity: alert.severity });
      notificationErrors.inc({ channel: 'email', error_type: error.name || 'unknown' });
      logger.error('Failed to send email notification', { error: error.message });
    }
  }

  private async sendSlack(alert: any): Promise<void> {
    const startTime = Date.now();
    try {
      await slackProvider.send(alert);
      
      const duration = (Date.now() - startTime) / 1000;
      notificationsSent.inc({ channel: 'slack', status: 'success', severity: alert.severity });
      notificationDuration.observe({ channel: 'slack' }, duration);
    } catch (error: any) {
      notificationsSent.inc({ channel: 'slack', status: 'error', severity: alert.severity });
      notificationErrors.inc({ channel: 'slack', error_type: error.name || 'unknown' });
      logger.error('Failed to send Slack notification', { error: error.message });
    }
  }
}

export const notificationProcessor = new NotificationProcessor();
export default notificationProcessor;
