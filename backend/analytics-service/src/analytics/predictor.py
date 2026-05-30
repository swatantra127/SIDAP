import numpy as np
import pandas as pd
from datetime import datetime, timedelta
from sklearn.linear_model import LinearRegression
from statsmodels.tsa.holtwinters import ExponentialSmoothing
from src.config import config
from src.utils.logger import logger
from src.utils.metrics import predictions_generated

class Predictor:
    """
    Time series prediction for IoT sensor data
    """
    
    def __init__(self):
        self.prediction_window_days = config.PREDICTION_WINDOW_DAYS
    
    def predict_linear_trend(self, data_points):
        """
        Simple linear regression prediction
        """
        if len(data_points) < config.MIN_DATA_POINTS_FOR_ANALYSIS:
            logger.warning('Insufficient data for prediction')
            return None
        
        df = pd.DataFrame(data_points)
        df['timestamp'] = pd.to_datetime(df['timestamp'])
        df = df.sort_values('timestamp')
        
        # Convert timestamps to numeric (hours since first reading)
        first_time = df['timestamp'].iloc[0]
        df['hours'] = (df['timestamp'] - first_time).dt.total_seconds() / 3600
        
        X = df[['hours']].values
        y = df['value'].values
        
        # Train linear model
        model = LinearRegression()
        model.fit(X, y)
        
        # Predict future values
        last_hour = df['hours'].iloc[-1]
        future_hours = np.arange(
            last_hour + 1,
            last_hour + (self.prediction_window_days * 24) + 1
        ).reshape(-1, 1)
        
        predictions = model.predict(future_hours)
        
        # Generate prediction points
        prediction_points = []
        for i, pred_value in enumerate(predictions):
            pred_time = first_time + timedelta(hours=float(future_hours[i][0]))
            prediction_points.append({
                'timestamp': pred_time.isoformat(),
                'predicted_value': float(pred_value)
            })
        
        return {
            'method': 'linear_regression',
            'predictions': prediction_points,
            'model_score': float(model.score(X, y)),
            'coefficients': {
                'slope': float(model.coef_[0]),
                'intercept': float(model.intercept_)
            }
        }
    
    def predict_exponential_smoothing(self, data_points):
        """
        Exponential Smoothing prediction (Holt-Winters)
        """
        if len(data_points) < 50:  # Need more data for Holt-Winters
            return None
        
        df = pd.DataFrame(data_points)
        df['timestamp'] = pd.to_datetime(df['timestamp'])
        df = df.sort_values('timestamp')
        df = df.set_index('timestamp')
        
        try:
            # Fit Holt-Winters model
            model = ExponentialSmoothing(
                df['value'],
                seasonal_periods=24,  # Daily seasonality (hourly data)
                trend='add',
                seasonal='add'
            ).fit()
            
            # Predict future values
            forecast_steps = self.prediction_window_days * 24
            forecast = model.forecast(steps=forecast_steps)
            
            prediction_points = []
            for timestamp, value in forecast.items():
                prediction_points.append({
                    'timestamp': timestamp.isoformat(),
                    'predicted_value': float(value)
                })
            
            return {
                'method': 'exponential_smoothing',
                'predictions': prediction_points
            }
        except Exception as e:
            logger.error(f'Exponential smoothing failed: {str(e)}')
            return None
    
    def generate_predictions(self, device_id, sensor_type, data_points):
        """
        Generate predictions using available methods
        """
        results = {
            'device_id': device_id,
            'sensor_type': sensor_type,
            'generated_at': datetime.utcnow().isoformat(),
            'predictions': {}
        }
        
        # Linear trend prediction
        linear_pred = self.predict_linear_trend(data_points)
        if linear_pred:
            results['predictions']['linear'] = linear_pred
        
        # Exponential smoothing prediction
        exp_pred = self.predict_exponential_smoothing(data_points)
        if exp_pred:
            results['predictions']['exponential_smoothing'] = exp_pred
        
        if results['predictions']:
            predictions_generated.inc(labelnames=[device_id, sensor_type])
        
        logger.info(f'Predictions generated for {device_id}/{sensor_type}')
        return results

predictor = Predictor()
