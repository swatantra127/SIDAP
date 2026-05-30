import { EachMessagePayload } from 'kafkajs';
import { v4 as uuidv4 } from 'uuid';
import { EnrichedSensorData, ProcessedSensorData, AggregatedData } from '../types';
import mongodbService from '../services/mongodb.service';
import redisService from '../services/redis.service';
import kafkaService from '../services/kafka.service';
import logger from '../utils/logger';
import config from '../config';
import { dataQualityScore, anomaliesDetected, processingErrors } from '../utils/metrics';

class MessageProcessor {
  private processingBuffer: ProcessedSensorData[] = [];
  private aggregationBuffer: Map<string, EnrichedSensorData[]> = new Map();
  private flushTimer: NodeJS.Timeout | null = null;
  private aggregationTimer: NodeJS.Timeout | null = null;

  constructor() {
    // Start periodic flush
    this.startPeriodicFlush();
    this.startPeriodicAggregation();
  }

  /**
   * Process incoming Kafka message
   */
  async processMessage(payload: EachMessagePayload): Promise<void> {
    const { topic, partition, message } = payload;

    try {
      if (!message.value) {
        logger.warn('Received empty message', { topic, partition, offset: message.offset });
        return;
      }

      const rawData: EnrichedSensorData = JSON.parse(message.value.toString());

      // Validate and enrich data
      const processedData = await this.validateAndEnrich(rawData);

      // Add to processing buffer
      this.processingBuffer.push(processedData);

      // Add to aggregation buffer
      this.addToAggregationBuffer(rawData);

      // Flush if buffer is full
      if (this.processingBuffer.length >= config.processing.batchSize) {
        await this.flushProcessingBuffer();
      }

      // Store latest reading in Redis (async, don't wait)
      redisService.storeLatestReading(rawData.deviceId, rawData).catch((err) => {
        logger.error('Failed to store latest reading in Redis', { error: err.message });
      });

    } catch (error: any) {
      logger.error('Error processing message', {
        topic,
        partition,
        offset: message.offset,
        error: error.message,
      });

      processingErrors.inc({
        error_type: error.name || 'unknown',
        topic,
      });
    }
  }

  /**
   * Validate and enrich sensor data
   */
  private async validateAndEnrich(data: EnrichedSensorData): Promise<ProcessedSensorData> {
    // Basic validation
    const qualityScore = this.calculateQualityScore(data);
    const validationStatus = qualityScore > 0.8 ? 'valid' : qualityScore > 0.5 ? 'suspicious' : 'invalid';

    // Record quality metrics
    dataQualityScore.observe({ sensor_type: data.sensorType }, qualityScore);

    // Detect anomalies (simple rule-based for now)
    const isAnomaly = this.detectAnomaly(data);
    if (isAnomaly) {
      anomaliesDetected.inc({
        sensor_type: data.sensorType,
        device_id: data.deviceId,
      });

      const alertCategory = this.getAlertCategory(data);
      // Generate processingId here so it's shared between the alert payload and
      // the returned ProcessedSensorData. The alert-service uses it to deduplicate
      // messages that arrive via both Redis Pub/Sub and the Kafka backup.
      const processingId = uuidv4();
      const alertPayload = {
        deviceId: data.deviceId,
        sensorType: data.sensorType,
        value: data.value,
        timestamp: data.timestamp,
        category: alertCategory,
        detectedAt: new Date().toISOString(),
        processingId,
      };

      if (alertCategory === 'low_latency') {
        // Fast path: Redis Pub/Sub — sub-millisecond delivery for safety-critical sensors.
        redisService.publish(config.redis.alertChannels.lowLatency, alertPayload).catch((err) => {
          logger.error('Failed to publish low-latency alert via Redis', { error: err.message });
        });

        // Durable backup: Kafka — at-least-once guarantee. The alert-service
        // deduplicates by processingId so double-processing cannot occur.
        kafkaService.publish(
          config.kafka.topics.processedData,
          [{ value: alertPayload }]
        ).catch((err) => {
          logger.error('Failed to publish low-latency alert backup via Kafka', { error: err.message });
        });

        logger.warn('Low-latency alert dispatched via Redis Pub/Sub + Kafka backup', {
          deviceId: data.deviceId,
          sensorType: data.sensorType,
          value: data.value,
          processingId,
          channel: config.redis.alertChannels.lowLatency,
        });
      } else {
        // Standard alerts go through Kafka only (durable, ordered, non-urgent).
        kafkaService.publish(
          config.kafka.topics.processedData,
          [{ value: alertPayload }]
        ).catch((err) => {
          logger.error('Failed to publish standard alert via Kafka', { error: err.message });
        });
        logger.warn('Standard alert dispatched via Kafka', {
          deviceId: data.deviceId,
          sensorType: data.sensorType,
          value: data.value,
          processingId,
        });
      }
    }

    // Return processed data — processingId may already be set above if an anomaly
    // was detected; otherwise generate a fresh one for this reading.
    return {
      ...data,
      processedAt: new Date().toISOString(),
      processingId: uuidv4(),
      validationStatus,
      qualityScore,
    };
  }

  /**
   * Calculate data quality score (0-1)
   */
  private calculateQualityScore(data: EnrichedSensorData): number {
    let score = 1.0;

    // Check for required fields
    if (!data.deviceId || !data.sensorType || data.value === undefined) {
      score -= 0.5;
    }

    // Check timestamp validity
    const timestamp = new Date(data.timestamp);
    const now = new Date();
    const timeDiff = Math.abs(now.getTime() - timestamp.getTime());
    
    // Penalize if timestamp is too old or in the future
    if (timeDiff > 60000) { // > 1 minute
      score -= 0.2;
    }

    // Check for reasonable value ranges (sensor-specific)
    if (data.sensorType === 'temperature') {
      if (data.value < -50 || data.value > 100) {
        score -= 0.3; // Suspicious temperature
      }
    }

    return Math.max(0, score);
  }

  /**
   * Determine alert delivery category based on sensor type and severity.
   * low_latency  → Redis Pub/Sub (safety-critical, must arrive <100ms)
   * standard     → Kafka (durable, ordered, non-urgent)
   */
  private getAlertCategory(data: EnrichedSensorData): 'low_latency' | 'standard' {
    const lowLatencySensorTypes = ['temperature', 'pressure', 'gas'];
    return lowLatencySensorTypes.includes(data.sensorType) ? 'low_latency' : 'standard';
  }

  /**
   * Simple anomaly detection
   */
  private detectAnomaly(data: EnrichedSensorData): boolean {
    // Simple threshold-based detection
    if (data.sensorType === 'temperature') {
      return data.value > 80 || data.value < -20;
    }
    if (data.sensorType === 'humidity') {
      return data.value > 100 || data.value < 0;
    }
    // Add more rules as needed
    return false;
  }

  /**
   * Add data to aggregation buffer
   */
  private addToAggregationBuffer(data: EnrichedSensorData): void {
    const key = `${data.deviceId}:${data.sensorType}`;
    
    if (!this.aggregationBuffer.has(key)) {
      this.aggregationBuffer.set(key, []);
    }
    
    this.aggregationBuffer.get(key)!.push(data);
  }

  /**
   * Flush processing buffer to MongoDB
   */
  private async flushProcessingBuffer(): Promise<void> {
    if (this.processingBuffer.length === 0) {
      return;
    }

    const dataToFlush = [...this.processingBuffer];
    this.processingBuffer = [];

    try {
      await mongodbService.insertRawDataBatch(dataToFlush);
      logger.debug('Flushed processing buffer', { count: dataToFlush.length });
    } catch (error: any) {
      logger.error('Failed to flush processing buffer', {
        count: dataToFlush.length,
        error: error.message,
      });

      // Put data back in buffer for retry
      this.processingBuffer.unshift(...dataToFlush);
    }
  }

  /**
   * Start periodic buffer flush
   */
  private startPeriodicFlush(): void {
    this.flushTimer = setInterval(async () => {
      await this.flushProcessingBuffer();
    }, config.processing.batchTimeoutMs);
  }

  /**
   * Perform aggregations
   */
  private async performAggregations(): Promise<void> {
    if (this.aggregationBuffer.size === 0) {
      return;
    }

    const aggregatedData: AggregatedData[] = [];
    const now = new Date();
    const windowStart = new Date(now.getTime() - config.processing.aggregationWindowMs);

    for (const [key, dataPoints] of this.aggregationBuffer.entries()) {
      if (dataPoints.length === 0) continue;

      const [deviceId, sensorType] = key.split(':');
      const values = dataPoints.map((d) => d.value);

      const aggregation: AggregatedData = {
        deviceId,
        sensorType,
        windowStart,
        windowEnd: now,
        count: values.length,
        sum: values.reduce((a, b) => a + b, 0),
        min: Math.min(...values),
        max: Math.max(...values),
        avg: values.reduce((a, b) => a + b, 0) / values.length,
        unit: dataPoints[0].unit,
      };

      // Calculate standard deviation
      const mean = aggregation.avg;
      const variance = values.reduce((sum, val) => sum + Math.pow(val - mean, 2), 0) / values.length;
      aggregation.stdDev = Math.sqrt(variance);

      // Calculate percentiles
      const sorted = [...values].sort((a, b) => a - b);
      aggregation.median = sorted[Math.floor(sorted.length / 2)];
      aggregation.p95 = sorted[Math.floor(sorted.length * 0.95)];
      aggregation.p99 = sorted[Math.floor(sorted.length * 0.99)];

      aggregatedData.push(aggregation);
    }

    // Clear aggregation buffer
    this.aggregationBuffer.clear();

    // Write to MongoDB
    if (aggregatedData.length > 0) {
      try {
        await mongodbService.insertAggregatedDataBatch(aggregatedData);
        logger.debug('Inserted aggregated data', { count: aggregatedData.length });

        // Publish to Kafka for downstream consumers
        await kafkaService.publish(
          config.kafka.topics.aggregatedData,
          aggregatedData.map((agg) => ({ value: agg }))
        );
      } catch (error: any) {
        logger.error('Failed to insert aggregated data', { error: error.message });
      }
    }
  }

  /**
   * Start periodic aggregation
   */
  private startPeriodicAggregation(): void {
    this.aggregationTimer = setInterval(async () => {
      await this.performAggregations();
    }, config.processing.aggregationWindowMs);
  }

  /**
   * Shutdown gracefully
   */
  async shutdown(): Promise<void> {
    logger.info('Shutting down message processor...');

    // Stop timers
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    if (this.aggregationTimer) {
      clearInterval(this.aggregationTimer);
    }

    // Flush remaining data
    await this.flushProcessingBuffer();
    await this.performAggregations();

    logger.info('Message processor shutdown complete');
  }
}

export const messageProcessor = new MessageProcessor();
export default messageProcessor;
