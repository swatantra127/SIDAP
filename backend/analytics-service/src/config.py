import os
from dotenv import load_dotenv

load_dotenv()

class Config:
    # Service
    FLASK_ENV = os.getenv('FLASK_ENV', 'development')
    PORT = int(os.getenv('PORT', 8088))
    SERVICE_NAME = os.getenv('SERVICE_NAME', 'analytics-service')
    
    # MongoDB
    MONGODB_URI = os.getenv('MONGODB_URI', 'mongodb://localhost:27017')
    MONGODB_DB = os.getenv('MONGODB_DB', 'iot_platform')
    
    # Redis
    REDIS_HOST = os.getenv('REDIS_HOST', 'localhost')
    REDIS_PORT = int(os.getenv('REDIS_PORT', 6379))
    REDIS_PASSWORD = os.getenv('REDIS_PASSWORD', None)
    REDIS_DB = int(os.getenv('REDIS_DB', 0))
    CACHE_TTL_SECONDS = int(os.getenv('CACHE_TTL_SECONDS', 600))
    
    # Analytics
    ANOMALY_DETECTION_ENABLED = os.getenv('ANOMALY_DETECTION_ENABLED', 'true').lower() == 'true'
    ANOMALY_THRESHOLD_SIGMA = float(os.getenv('ANOMALY_THRESHOLD_SIGMA', 3))
    PREDICTION_WINDOW_DAYS = int(os.getenv('PREDICTION_WINDOW_DAYS', 7))
    MIN_DATA_POINTS_FOR_ANALYSIS = int(os.getenv('MIN_DATA_POINTS_FOR_ANALYSIS', 100))
    
    # Models
    MODEL_REFRESH_INTERVAL_HOURS = int(os.getenv('MODEL_REFRESH_INTERVAL_HOURS', 24))
    MODEL_STORAGE_PATH = os.getenv('MODEL_STORAGE_PATH', './models')
    
    # Logging
    LOG_LEVEL = os.getenv('LOG_LEVEL', 'INFO')
    LOG_FORMAT = os.getenv('LOG_FORMAT', 'json')
    
    # Metrics
    METRICS_ENABLED = os.getenv('METRICS_ENABLED', 'true').lower() == 'true'
    METRICS_PORT = int(os.getenv('METRICS_PORT', 9090))

config = Config()
