import numpy as np
import pandas as pd
from datetime import datetime
from src.utils.logger import logger

class StatisticalAnalyzer:
    """
    Statistical analysis for IoT sensor data
    """
    
    def calculate_statistics(self, data_points):
        """
        Calculate comprehensive statistics
        """
        if len(data_points) == 0:
            return None
        
        df = pd.DataFrame(data_points)
        values = df['value'].values
        
        stats = {
            'count': len(values),
            'mean': float(np.mean(values)),
            'median': float(np.median(values)),
            'std': float(np.std(values)),
            'min': float(np.min(values)),
            'max': float(np.max(values)),
            'range': float(np.max(values) - np.min(values)),
            'variance': float(np.var(values)),
            'percentiles': {
                'p25': float(np.percentile(values, 25)),
                'p50': float(np.percentile(values, 50)),
                'p75': float(np.percentile(values, 75)),
                'p95': float(np.percentile(values, 95)),
                'p99': float(np.percentile(values, 99))
            },
            'skewness': float(pd.Series(values).skew()),
            'kurtosis': float(pd.Series(values).kurtosis())
        }
        
        return stats
    
    def calculate_correlation(self, sensor_data_dict):
        """
        Calculate correlation between multiple sensors
        """
        if len(sensor_data_dict) < 2:
            return None
        
        # Create DataFrame with all sensors
        dfs = []
        for sensor_type, data_points in sensor_data_dict.items():
            df = pd.DataFrame(data_points)
            df['timestamp'] = pd.to_datetime(df['timestamp'])
            df = df.set_index('timestamp')
            df = df.rename(columns={'value': sensor_type})
            dfs.append(df)
        
        # Merge all sensors
        combined = pd.concat(dfs, axis=1)
        
        # Calculate correlation matrix
        corr_matrix = combined.corr()
        
        # Convert to dict
        correlations = {}
        for sensor1 in corr_matrix.columns:
            correlations[sensor1] = {}
            for sensor2 in corr_matrix.columns:
                if sensor1 != sensor2:
                    correlations[sensor1][sensor2] = float(corr_matrix.loc[sensor1, sensor2])
        
        return correlations
    
    def detect_patterns(self, data_points):
        """
        Detect patterns in time series data
        """
        if len(data_points) < 24:
            return None
        
        df = pd.DataFrame(data_points)
        df['timestamp'] = pd.to_datetime(df['timestamp'])
        df = df.sort_values('timestamp')
        
        # Extract temporal features
        df['hour'] = df['timestamp'].dt.hour
        df['day_of_week'] = df['timestamp'].dt.dayofweek
        
        patterns = {
            'hourly_avg': df.groupby('hour')['value'].mean().to_dict(),
            'daily_avg': df.groupby('day_of_week')['value'].mean().to_dict(),
            'peak_hours': [],
            'low_hours': []
        }
        
        # Find peak and low activity hours
        hourly_avg = df.groupby('hour')['value'].mean()
        patterns['peak_hours'] = hourly_avg.nlargest(3).index.tolist()
        patterns['low_hours'] = hourly_avg.nsmallest(3).index.tolist()
        
        return patterns
    
    def generate_report(self, device_id, sensor_data_dict):
        """
        Generate comprehensive analytics report
        """
        report = {
            'device_id': device_id,
            'generated_at': datetime.utcnow().isoformat(),
            'sensors': {}
        }
        
        # Statistics for each sensor
        for sensor_type, data_points in sensor_data_dict.items():
            report['sensors'][sensor_type] = {
                'statistics': self.calculate_statistics(data_points),
                'patterns': self.detect_patterns(data_points)
            }
        
        # Correlations between sensors
        report['correlations'] = self.calculate_correlation(sensor_data_dict)
        
        logger.info(f'Analytics report generated for {device_id}')
        return report

statistical_analyzer = StatisticalAnalyzer()
