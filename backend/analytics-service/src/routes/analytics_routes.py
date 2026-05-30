from flask import Blueprint, request, jsonify
from datetime import datetime, timedelta
from src.services.mongodb_service import mongodb_service
from src.services.redis_service import redis_service
from src.analytics.anomaly_detection import anomaly_detector
from src.analytics.predictor import predictor
from src.analytics.statistical_analysis import statistical_analyzer
from src.utils.logger import logger
from src.utils.metrics import analysis_requests, analysis_duration
from src.config import config
import time

analytics_bp = Blueprint('analytics', __name__)

@analytics_bp.route('/anomalies/<device_id>/<sensor_type>', methods=['GET'])
def detect_anomalies(device_id, sensor_type):
    """
    Detect anomalies in sensor data
    """
    start_time = time.time()
    
    try:
        # Parse query parameters
        days = int(request.args.get('days', 7))
        end_time = datetime.utcnow()
        start_time_query = end_time - timedelta(days=days)
        
        # Check cache
        cache_key = f'anomalies:{device_id}:{sensor_type}:{days}'
        cached = redis_service.get(cache_key)
        if cached:
            logger.info(f'Cache hit for anomalies: {device_id}/{sensor_type}')
            analysis_requests.inc(labelnames=['anomaly_detection', 'success'])
            return jsonify(cached)
        
        # Fetch data from MongoDB
        data_points = mongodb_service.get_sensor_data(
            device_id, sensor_type, start_time_query, end_time
        )
        
        if len(data_points) < config.MIN_DATA_POINTS_FOR_ANALYSIS:
            return jsonify({
                'error': f'Insufficient data points. Need at least {config.MIN_DATA_POINTS_FOR_ANALYSIS}, got {len(data_points)}'
            }), 400
        
        # Detect anomalies
        result = anomaly_detector.detect_all(device_id, sensor_type, data_points)
        
        # Cache result
        redis_service.set(cache_key, result, config.CACHE_TTL_SECONDS)
        
        duration = time.time() - start_time
        analysis_duration.observe(duration, labelnames=['anomaly_detection'])
        analysis_requests.inc(labelnames=['anomaly_detection', 'success'])
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Anomaly detection failed: {str(e)}')
        analysis_requests.inc(labelnames=['anomaly_detection', 'error'])
        return jsonify({'error': str(e)}), 500

@analytics_bp.route('/predictions/<device_id>/<sensor_type>', methods=['GET'])
def generate_predictions(device_id, sensor_type):
    """
    Generate predictions for sensor data
    """
    start_time = time.time()
    
    try:
        # Parse query parameters
        days = int(request.args.get('history_days', 30))
        end_time = datetime.utcnow()
        start_time_query = end_time - timedelta(days=days)
        
        # Check cache
        cache_key = f'predictions:{device_id}:{sensor_type}:{days}'
        cached = redis_service.get(cache_key)
        if cached:
            logger.info(f'Cache hit for predictions: {device_id}/{sensor_type}')
            analysis_requests.inc(labelnames=['prediction', 'success'])
            return jsonify(cached)
        
        # Fetch aggregated data (faster for predictions)
        data_points = mongodb_service.get_aggregated_data(
            device_id, sensor_type, start_time_query, end_time
        )
        
        if len(data_points) < config.MIN_DATA_POINTS_FOR_ANALYSIS:
            return jsonify({
                'error': f'Insufficient data points for prediction'
            }), 400
        
        # Transform aggregated data to use avg values
        transformed_data = [
            {'timestamp': dp['window_start'], 'value': dp['avg']}
            for dp in data_points
        ]
        
        # Generate predictions
        result = predictor.generate_predictions(device_id, sensor_type, transformed_data)
        
        # Cache result for longer (predictions don't change often)
        redis_service.set(cache_key, result, config.CACHE_TTL_SECONDS * 2)
        
        duration = time.time() - start_time
        analysis_duration.observe(duration, labelnames=['prediction'])
        analysis_requests.inc(labelnames=['prediction', 'success'])
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Prediction failed: {str(e)}')
        analysis_requests.inc(labelnames=['prediction', 'error'])
        return jsonify({'error': str(e)}), 500

@analytics_bp.route('/statistics/<device_id>', methods=['GET'])
def get_statistics(device_id):
    """
    Get statistical analysis for all sensors of a device
    """
    start_time = time.time()
    
    try:
        days = int(request.args.get('days', 7))
        end_time = datetime.utcnow()
        start_time_query = end_time - timedelta(days=days)
        
        # Check cache
        cache_key = f'statistics:{device_id}:{days}'
        cached = redis_service.get(cache_key)
        if cached:
            logger.info(f'Cache hit for statistics: {device_id}')
            analysis_requests.inc(labelnames=['statistics', 'success'])
            return jsonify(cached)
        
        # Get device statistics from MongoDB
        device_stats = mongodb_service.get_device_statistics(device_id)
        
        if not device_stats:
            return jsonify({'error': 'No data found for device'}), 404
        
        # Fetch data for each sensor type
        sensor_data_dict = {}
        for stat in device_stats:
            sensor_type = stat['_id']
            data_points = mongodb_service.get_sensor_data(
                device_id, sensor_type, start_time_query, end_time, limit=10000
            )
            sensor_data_dict[sensor_type] = data_points
        
        # Generate comprehensive report
        result = statistical_analyzer.generate_report(device_id, sensor_data_dict)
        
        # Cache result
        redis_service.set(cache_key, result, config.CACHE_TTL_SECONDS)
        
        duration = time.time() - start_time
        analysis_duration.observe(duration, labelnames=['statistics'])
        analysis_requests.inc(labelnames=['statistics', 'success'])
        
        return jsonify(result)
        
    except Exception as e:
        logger.error(f'Statistical analysis failed: {str(e)}')
        analysis_requests.inc(labelnames=['statistics', 'error'])
        return jsonify({'error': str(e)}), 500

@analytics_bp.route('/report/<device_id>', methods=['GET'])
def generate_full_report(device_id):
    """
    Generate comprehensive analytics report including all analyses
    """
    try:
        days = int(request.args.get('days', 7))
        
        # Get device statistics
        device_stats = mongodb_service.get_device_statistics(device_id)
        
        if not device_stats:
            return jsonify({'error': 'No data found for device'}), 404
        
        report = {
            'device_id': device_id,
            'period_days': days,
            'generated_at': datetime.utcnow().isoformat(),
            'sensors': {}
        }
        
        # For each sensor, run all analyses
        for stat in device_stats:
            sensor_type = stat['_id']
            
            # Fetch data
            end_time = datetime.utcnow()
            start_time_query = end_time - timedelta(days=days)
            data_points = mongodb_service.get_sensor_data(
                device_id, sensor_type, start_time_query, end_time, limit=10000
            )
            
            if len(data_points) >= config.MIN_DATA_POINTS_FOR_ANALYSIS:
                report['sensors'][sensor_type] = {
                    'statistics': statistical_analyzer.calculate_statistics(data_points),
                    'patterns': statistical_analyzer.detect_patterns(data_points),
                    'anomalies': anomaly_detector.detect_all(device_id, sensor_type, data_points),
                }
        
        logger.info(f'Full report generated for {device_id}')
        return jsonify(report)
        
    except Exception as e:
        logger.error(f'Report generation failed: {str(e)}')
        return jsonify({'error': str(e)}), 500
