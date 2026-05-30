from flask import Flask, jsonify
from src.config import config
from src.utils.logger import logger
from src.utils.metrics import metrics_endpoint
from src.services.mongodb_service import mongodb_service
from src.services.redis_service import redis_service
from src.routes.analytics_routes import analytics_bp
import signal
import sys

app = Flask(__name__)

# Register blueprints
app.register_blueprint(analytics_bp, url_prefix='/api/v1/analytics')

# Health endpoints
@app.route('/health', methods=['GET'])
def health():
    return jsonify({
        'status': 'healthy',
        'service': config.SERVICE_NAME,
        'dependencies': {
            'mongodb': mongodb_service.is_ready(),
            'redis': redis_service.is_ready()
        }
    })

@app.route('/health/readiness', methods=['GET'])
def readiness():
    ready = mongodb_service.is_ready() and redis_service.is_ready()
    return jsonify({
        'status': 'ready' if ready else 'not ready'
    }), 200 if ready else 503

@app.route('/health/liveness', methods=['GET'])
def liveness():
    return jsonify({'status': 'alive'}), 200

# Metrics endpoint
if config.METRICS_ENABLED:
    app.route('/metrics', methods=['GET'])(metrics_endpoint)

def connect_services():
    """Connect to external services"""
    try:
        mongodb_service.connect()
        redis_service.connect()
        logger.info('✅ All services connected')
    except Exception as e:
        logger.error(f'❌ Failed to connect services: {str(e)}')
        sys.exit(1)

def shutdown_handler(signum, frame):
    """Graceful shutdown"""
    logger.info('Shutting down gracefully...')
    mongodb_service.disconnect()
    redis_service.disconnect()
    logger.info('✅ Shutdown complete')
    sys.exit(0)

if __name__ == '__main__':
    # Setup signal handlers
    signal.signal(signal.SIGTERM, shutdown_handler)
    signal.signal(signal.SIGINT, shutdown_handler)
    
    # Connect to services
    connect_services()
    
    # Start Flask app
    logger.info(f'🚀 {config.SERVICE_NAME} starting on port {config.PORT}')
    app.run(
        host='0.0.0.0',
        port=config.PORT,
        debug=(config.FLASK_ENV == 'development')
    )
