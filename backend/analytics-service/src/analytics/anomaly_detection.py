import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from scipy import stats
from sklearn.ensemble import IsolationForest
from src.config import config
from src.utils.logger import logger
from src.utils.metrics import anomalies_detected, data_points_analyzed

class AnomalyDetector:
    """
    Multi-method anomaly detection for IoT sensor data
    """
    
    def __init__(self):
        self.threshold_sigma = config.ANOMALY_THRESHOLD_SIGMA
    
    def detect_statistical_anomalies(self, data_points):
        """
        Statistical anomaly detection using Z-score
        """
        if len(data_points) < config.MIN_DATA_POINTS_FOR_ANALYSIS:
            logger.warning(f'Insufficient data points: {len(data_points)}')
            return []
        
        df = pd.DataFrame(data_points)
        values = df['value'].values
        
        # Calculate Z-scores
        mean = np.mean(values)
        std = np.std(values)
        
        if std == 0:
            return []
        
        z_scores = np.abs((values - mean) / std)
        
        # Find anomalies (beyond threshold sigma)
        anomaly_indices = np.where(z_scores > self.threshold_sigma)[0]
        
        anomalies = []
        for idx in anomaly_indices:
            anomalies.append({
                'timestamp': df.iloc[idx]['timestamp'],
                'value': df.iloc[idx]['value'],
                'expected_range': {
                    'min': mean - self.threshold_sigma * std,
                    'max': mean + self.threshold_sigma * std
                },
                'z_score': float(z_scores[idx]),
                'method': 'statistical',
                'severity': self._calculate_severity(z_scores[idx])
            })
        
        logger.info(f'Statistical anomalies detected: {len(anomalies)}')
        return anomalies
    
    def detect_ml_anomalies(self, data_points):
        """
        ML-based anomaly detection using Isolation Forest
        """
        if len(data_points) < config.MIN_DATA_POINTS_FOR_ANALYSIS:
            return []
        
        df = pd.DataFrame(data_points)
        
        # Extract features
        X = df[['value']].values
        
        # Train Isolation Forest
        clf = IsolationForest(
            contamination=0.05,  # Expect 5% anomalies
            random_state=42
        )
        predictions = clf.fit_predict(X)
        
        # -1 indicates anomaly
        anomaly_indices = np.where(predictions == -1)[0]
        
        anomalies = []
        for idx in anomaly_indices:
            anomalies.append({
                'timestamp': df.iloc[idx]['timestamp'],
                'value': df.iloc[idx]['value'],
                'method': 'isolation_forest',
                'severity': 'medium'
            })
        
        logger.info(f'ML anomalies detected: {len(anomalies)}')
        return anomalies
    
    def detect_trend_anomalies(self, data_points):
        """
        Detect anomalies based on sudden trend changes
        """
        if len(data_points) < 10:
            return []
        
        df = pd.DataFrame(data_points)
        values = df['value'].values
        
        # Calculate moving average and std
        window = min(20, len(values) // 4)
        rolling_mean = pd.Series(values).rolling(window=window).mean()
        rolling_std = pd.Series(values).rolling(window=window).std()
        
        anomalies = []
        
        for i in range(window, len(values)):
            if rolling_std.iloc[i] > 0:
                deviation = abs(values[i] - rolling_mean.iloc[i]) / rolling_std.iloc[i]
                
                if deviation > 3:
                    anomalies.append({
                        'timestamp': df.iloc[i]['timestamp'],
                        'value': df.iloc[i]['value'],
                        'expected': float(rolling_mean.iloc[i]),
                        'deviation': float(deviation),
                        'method': 'trend',
                        'severity': 'medium'
                    })
        
        logger.info(f'Trend anomalies detected: {len(anomalies)}')
        return anomalies
    
    def detect_all(self, device_id, sensor_type, data_points):
        """
        Run all anomaly detection methods and combine results
        """
        data_points_analyzed.inc(len(data_points), labelnames=[sensor_type])
        
        all_anomalies = []
        
        # Statistical detection
        stat_anomalies = self.detect_statistical_anomalies(data_points)
        all_anomalies.extend(stat_anomalies)
        
        # ML detection
        ml_anomalies = self.detect_ml_anomalies(data_points)
        all_anomalies.extend(ml_anomalies)
        
        # Trend detection
        trend_anomalies = self.detect_trend_anomalies(data_points)
        all_anomalies.extend(trend_anomalies)
        
        # Update metrics
        if all_anomalies:
            anomalies_detected.inc(len(all_anomalies), labelnames=[device_id, sensor_type])
        
        return {
            'device_id': device_id,
            'sensor_type': sensor_type,
            'total_anomalies': len(all_anomalies),
            'anomalies': all_anomalies,
            'data_points_analyzed': len(data_points)
        }
    
    def _calculate_severity(self, z_score):
        """Calculate anomaly severity based on Z-score"""
        if z_score > 5:
            return 'critical'
        elif z_score > 4:
            return 'high'
        elif z_score > 3:
            return 'medium'
        else:
            return 'low'

anomaly_detector = AnomalyDetector()
