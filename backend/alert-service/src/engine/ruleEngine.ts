import { AlertRule, AlertCondition, ProcessedSensorData } from '../types';
import logger from '../utils/logger';

class RuleEngine {
  /**
   * Evaluate if sensor data triggers an alert rule
   */
  evaluateRule(rule: AlertRule, data: ProcessedSensorData): boolean {
    try {
      // Check if rule applies to this data
      if (rule.deviceId && rule.deviceId !== data.deviceId) {
        return false;
      }

      if (rule.sensorType && rule.sensorType !== data.sensorType) {
        return false;
      }

      // Evaluate condition
      return this.evaluateCondition(rule.condition, data);
    } catch (error: any) {
      logger.error('Error evaluating rule', {
        ruleId: rule._id,
        ruleName: rule.name,
        error: error.message,
      });
      return false;
    }
  }

  /**
   * Evaluate specific alert condition
   */
  private evaluateCondition(condition: AlertCondition, data: ProcessedSensorData): boolean {
    switch (condition.type) {
      case 'threshold':
        return this.evaluateThreshold(condition, data.value);
      
      case 'range':
        return this.evaluateRange(condition, data.value);
      
      case 'change':
        // Would need historical data - simplified for now
        return false;
      
      case 'missing':
        // Would need to track last seen timestamp - simplified
        return false;
      
      default:
        logger.warn('Unknown condition type', { type: condition.type });
        return false;
    }
  }

  /**
   * Evaluate threshold condition
   */
  private evaluateThreshold(condition: AlertCondition, value: number): boolean {
    if (!condition.operator || condition.value === undefined) {
      return false;
    }

    switch (condition.operator) {
      case '>':
        return value > condition.value;
      case '<':
        return value < condition.value;
      case '>=':
        return value >= condition.value;
      case '<=':
        return value <= condition.value;
      case '==':
        return value === condition.value;
      case '!=':
        return value !== condition.value;
      default:
        return false;
    }
  }

  /**
   * Evaluate range condition
   */
  private evaluateRange(condition: AlertCondition, value: number): boolean {
    if (condition.minValue === undefined || condition.maxValue === undefined) {
      return false;
    }

    // Alert if value is OUTSIDE the range
    return value < condition.minValue || value > condition.maxValue;
  }

  /**
   * Generate alert message
   */
  generateAlertMessage(rule: AlertRule, data: ProcessedSensorData): string {
    const { condition } = rule;
    const { deviceId, sensorType, value, unit } = data;

    switch (condition.type) {
      case 'threshold':
        return `${sensorType} on ${deviceId} is ${value}${unit} (${condition.operator} ${condition.value}${unit})`;
      
      case 'range':
        return `${sensorType} on ${deviceId} is ${value}${unit} (outside range ${condition.minValue}-${condition.maxValue}${unit})`;
      
      default:
        return `Alert triggered: ${rule.name} for ${deviceId}`;
    }
  }
}

export const ruleEngine = new RuleEngine();
export default ruleEngine;
