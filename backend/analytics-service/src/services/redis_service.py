import redis
import json
from src.config import config
from src.utils.logger import logger

class RedisService:
    def __init__(self):
        self.client = None
    
    def connect(self):
        """Connect to Redis"""
        try:
            self.client = redis.Redis(
                host=config.REDIS_HOST,
                port=config.REDIS_PORT,
                password=config.REDIS_PASSWORD,
                db=config.REDIS_DB,
                decode_responses=True
            )
            # Test connection
            self.client.ping()
            logger.info('✅ Redis connected')
        except Exception as e:
            logger.error(f'❌ Redis connection failed: {str(e)}')
            raise
    
    def disconnect(self):
        """Disconnect from Redis"""
        if self.client:
            self.client.close()
            logger.info('Redis disconnected')
    
    def get(self, key):
        """Get value from cache"""
        try:
            value = self.client.get(key)
            if value:
                return json.loads(value)
            return None
        except Exception as e:
            logger.error(f'Redis GET error: {str(e)}')
            return None
    
    def set(self, key, value, ttl=None):
        """Set value in cache"""
        try:
            serialized = json.dumps(value)
            if ttl:
                self.client.setex(key, ttl, serialized)
            else:
                self.client.set(key, serialized)
        except Exception as e:
            logger.error(f'Redis SET error: {str(e)}')
    
    def delete(self, key):
        """Delete key from cache"""
        try:
            self.client.delete(key)
        except Exception as e:
            logger.error(f'Redis DELETE error: {str(e)}')
    
    def is_ready(self):
        """Check if Redis is ready"""
        try:
            if self.client:
                return self.client.ping()
        except:
            pass
        return False

redis_service = RedisService()
