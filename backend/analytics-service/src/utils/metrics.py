from prometheus_client import Counter, Histogram, Gauge, generate_latest, CONTENT_TYPE_LATEST
from flask import Response
from src.config import config

# Metrics
analysis_requests = Counter(
    'analysis_requests_total',
    'Total analysis requests',
    ['analysis_type', 'status']
)

analysis_duration = Histogram(
    'analysis_duration_seconds',
    'Time to complete analysis',
    ['analysis_type'],
    buckets=[0.1, 0.5, 1, 2, 5, 10, 30, 60]
)

anomalies_detected = Counter(
    'anomalies_detected_total',
    'Total anomalies detected',
    ['device_id', 'sensor_type']
)

predictions_generated = Counter(
    'predictions_generated_total',
    'Total predictions generated',
    ['device_id', 'sensor_type']
)

model_accuracy = Gauge(
    'model_accuracy',
    'Current model accuracy',
    ['model_type']
)

data_points_analyzed = Counter(
    'data_points_analyzed_total',
    'Total data points analyzed',
    ['sensor_type']
)

def metrics_endpoint():
    """Prometheus metrics endpoint"""
    return Response(generate_latest(), mimetype=CONTENT_TYPE_LATEST)
