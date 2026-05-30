import axios from 'axios';
import { Alert } from '../types';
import logger from '../utils/logger';
import config from '../config';

class SlackProvider {
  async send(alert: Alert): Promise<void> {
    if (!config.slack.enabled || !config.slack.webhookUrl) {
      logger.debug('Slack disabled or not configured, skipping');
      return;
    }

    const color = this.getSeverityColor(alert.severity);
    const message = {
      text: `🚨 Alert: ${alert.ruleName}`,
      attachments: [
        {
          color,
          fields: [
            { title: 'Severity', value: alert.severity.toUpperCase(), short: true },
            { title: 'Device', value: alert.deviceId, short: true },
            { title: 'Sensor', value: alert.sensorType, short: true },
            { title: 'Value', value: alert.value.toString(), short: true },
            { title: 'Message', value: alert.message, short: false },
          ],
          footer: 'SIDAP Alert System',
          ts: Math.floor(new Date(alert.timestamp).getTime() / 1000),
        },
      ],
    };

    try {
      await axios.post(config.slack.webhookUrl, message);
      logger.info('💬 Slack notification sent', { severity: alert.severity });
    } catch (error: any) {
      logger.error('Failed to send Slack notification', { error: error.message });
      throw error;
    }
  }

  private getSeverityColor(severity: string): string {
    switch (severity) {
      case 'critical': return 'danger';
      case 'high': return 'warning';
      case 'medium': return '#FFA500';
      case 'low': return 'good';
      default: return '#808080';
    }
  }
}

export const slackProvider = new SlackProvider();
export default slackProvider;
