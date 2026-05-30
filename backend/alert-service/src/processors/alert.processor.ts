import { ProcessedSensorData, Alert, AlertRule } from '../types';
import mongodbService from '../services/mongodb.service';
import redisService from '../services/redis.service';
import kafkaService from '../services/kafka.service';
import ruleEngine from '../engine/ruleEngine';
import logger from '../utils/logger';
import config from '../config';
import {
  dataPointsProcessed,
  alertsTriggered,
  alertsDeduplicated,
  ruleEvaluationDuration,
  activeAlerts,
} from '../utils/metrics';

class AlertProcessor {
  private rulesCache: AlertRule[] = [];
  private cacheRefreshInterval: NodeJS.Timeout | null = null;

  async initialize(): Promise<void> {
    // Load rules into cache
    await this.refreshRulesCache();
    
    // Refresh rules cache every 60 seconds
    this.cacheRefreshInterval = setInterval(async () => {
      await this.refreshRulesCache();
    }, 60000);

    logger.info('Alert processor initialized');
  }

  /**
   * Refresh alert rules cache from database
   */
  private async refreshRulesCache(): Promise<void> {
    try {
      this.rulesCache = await mongodbService.getActiveRules();
      logger.debug('Rules cache refreshed', { count: this.rulesCache.length });
    } catch (error: any) {
      logger.error('Failed to refresh rules cache', { error: error.message });
    }
  }

  /**
   * Process incoming sensor data for alerts
   */
  async processData(data: ProcessedSensorData): Promise<void> {
    const startTime = Date.now();

    try {
      // Dedup check: low-latency alerts are dual-delivered — once via Redis Pub/Sub
      // and once via Kafka backup. Both carry the same processingId. Whichever
      // arrives first marks it processed; the second is dropped here.
      if (data.processingId) {
        const alreadyProcessed = await redisService.hasProcessedMessage(data.processingId);
        if (alreadyProcessed) {
          logger.debug('Skipping duplicate alert message', { processingId: data.processingId });
          return;
        }
        await redisService.markMessageProcessed(data.processingId);
      }

      dataPointsProcessed.inc({
        sensor_type: data.sensorType,
        device_id: data.deviceId,
      });

      // Get relevant rules for this data
      const relevantRules = this.rulesCache.filter(rule => 
        (!rule.deviceId || rule.deviceId === data.deviceId) &&
        (!rule.sensorType || rule.sensorType === data.sensorType)
      );

      logger.debug('Evaluating rules', {
        deviceId: data.deviceId,
        sensorType: data.sensorType,
        rulesCount: relevantRules.length,
      });

      // Evaluate each rule
      for (const rule of relevantRules) {
        const triggered = ruleEngine.evaluateRule(rule, data);
        
        if (triggered) {
          await this.handleTriggeredAlert(rule, data);
        }
      }

      const duration = (Date.now() - startTime) / 1000;
      ruleEvaluationDuration.observe(duration);
    } catch (error: any) {
      logger.error('Error processing data for alerts', {
        deviceId: data.deviceId,
        error: error.message,
      });
    }
  }

  /**
   * Handle triggered alert
   */
  private async handleTriggeredAlert(rule: AlertRule, data: ProcessedSensorData): Promise<void> {
    try {
      // Check for duplicate (cooldown period)
      const cooldownSeconds = rule.cooldownMinutes * 60;
      const isDuplicate = await redisService.isDuplicateAlert(
        rule._id!.toString(),
        data.deviceId
      );

      if (isDuplicate) {
        alertsDeduplicated.inc({ rule_id: rule._id!.toString() });
        logger.debug('Alert deduplicated (cooldown period)', {
          ruleId: rule._id,
          ruleName: rule.name,
          deviceId: data.deviceId,
        });
        return;
      }

      // Create alert
      const alert: Alert = {
        ruleId: rule._id!.toString(),
        ruleName: rule.name,
        deviceId: data.deviceId,
        sensorType: data.sensorType,
        severity: rule.severity,
        message: ruleEngine.generateAlertMessage(rule, data),
        value: data.value,
        threshold: rule.condition.value,
        timestamp: new Date(),
        acknowledged: false,
        resolved: false,
      };

      // Save to database
      await mongodbService.saveAlert(alert);

      // Publish to Kafka for notification service
      await kafkaService.publishAlert({
        alert,
        data,
      });

      // Mark as sent (for deduplication)
      await redisService.markAlertSent(
        rule._id!.toString(),
        data.deviceId,
        cooldownSeconds
      );

      // Update metrics
      alertsTriggered.inc({
        severity: alert.severity,
        rule_name: rule.name,
        sensor_type: data.sensorType,
      });

      // Update active alerts gauge
      const activeCount = await mongodbService.getActiveAlertsCount();
      activeAlerts.set({ severity: alert.severity }, activeCount);

      logger.info('🚨 Alert triggered', {
        ruleId: rule._id,
        ruleName: rule.name,
        deviceId: data.deviceId,
        severity: alert.severity,
        message: alert.message,
      });
    } catch (error: any) {
      logger.error('Failed to handle triggered alert', {
        ruleId: rule._id,
        error: error.message,
      });
    }
  }

  async shutdown(): Promise<void> {
    if (this.cacheRefreshInterval) {
      clearInterval(this.cacheRefreshInterval);
    }
    logger.info('Alert processor shutdown complete');
  }
}

export const alertProcessor = new AlertProcessor();
export default alertProcessor;
