from pymongo import MongoClient
from src.config import config
from src.utils.logger import logger

class MongoDBService:
    def __init__(self):
        self.client = None
        self.db = None
    
    def connect(self):
        """Connect to MongoDB"""
        try:
            self.client = MongoClient(config.MONGODB_URI)
            self.db = self.client[config.MONGODB_DB]
            # Test connection
            self.client.admin.command('ping')
            logger.info('✅ MongoDB connected')
        except Exception as e:
            logger.error(f'❌ MongoDB connection failed: {str(e)}')
            raise
    
    def disconnect(self):
        """Disconnect from MongoDB"""
        if self.client:
            self.client.close()
            logger.info('MongoDB disconnected')
    
    def get_sensor_data(self, device_id, sensor_type, start_time, end_time, limit=None):
        """Fetch sensor data for analysis"""
        query = {
            'deviceId': device_id,
            'sensorType': sensor_type,
            'timestamp': {
                '$gte': start_time,
                '$lte': end_time
            }
        }
        
        cursor = self.db.sensor_data.find(query).sort('timestamp', 1)
        
        if limit:
            cursor = cursor.limit(limit)
        
        return list(cursor)
    
    def get_aggregated_data(self, device_id, sensor_type, start_time, end_time):
        """Fetch aggregated data (1-minute intervals)"""
        query = {
            'deviceId': device_id,
            'sensorType': sensor_type,
            'window_start': {
                '$gte': start_time,
                '$lte': end_time
            }
        }
        
        return list(self.db.aggregated_data.find(query).sort('window_start', 1))
    
    def get_device_statistics(self, device_id):
        """Get statistical summary for a device"""
        pipeline = [
            {'$match': {'deviceId': device_id}},
            {'$group': {
                '_id': '$sensorType',
                'count': {'$sum': 1},
                'avg_value': {'$avg': '$value'},
                'min_value': {'$min': '$value'},
                'max_value': {'$max': '$value'},
                'last_reading': {'$last': '$timestamp'}
            }}
        ]
        
        return list(self.db.sensor_data.aggregate(pipeline))
    
    def is_ready(self):
        """Check if MongoDB is ready"""
        try:
            if self.client:
                self.client.admin.command('ping')
                return True
        except:
            pass
        return False

mongodb_service = MongoDBService()
