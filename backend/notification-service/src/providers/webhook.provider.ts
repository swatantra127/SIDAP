import axios from 'axios';
import { Alert } from '../types';
import logger from '../utils/logger';
import config from '../config';

class WebhookProvider {
  async send(alert: Alert, webhookUrl: string): Promise<void> {
    if (!config.webhook.enabled) {
      logger.debug('Webhooks disabled, skipping');
      return;
    }

    try {
      await axios.post(
        webhookUrl,
        {
          alert,
          timestamp: new Date().toISOString(),
        },
        {
          timeout: config.webhook.timeoutMs,
          headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'SIDAP-Notification-Service/1.0',
          },
        }
      );

      logger.info('🔗 Webhook sent', { url: webhookUrl, severity: alert.severity });
    } catch (error: any) {
      logger.error('Failed to send webhook', {
        url: webhookUrl,
        error: error.message,
      });
      throw error;
    }
  }
}

export const webhookProvider = new WebhookProvider();
export default webhookProvider;
