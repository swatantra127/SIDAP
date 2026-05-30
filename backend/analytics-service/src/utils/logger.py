import logging
import json
from datetime import datetime
from src.config import config

class JSONFormatter(logging.Formatter):
    def format(self, record):
        log_data = {
            'timestamp': datetime.utcnow().isoformat(),
            'level': record.levelname,
            'message': record.getMessage(),
            'service': config.SERVICE_NAME,
            'module': record.module,
            'function': record.funcName,
            'line': record.lineno,
        }
        
        if record.exc_info:
            log_data['exception'] = self.formatException(record.exc_info)
        
        return json.dumps(log_data)

def setup_logger():
    logger = logging.getLogger('analytics-service')
    logger.setLevel(getattr(logging, config.LOG_LEVEL))
    
    handler = logging.StreamHandler()
    
    if config.LOG_FORMAT == 'json':
        handler.setFormatter(JSONFormatter())
    else:
        handler.setFormatter(logging.Formatter(
            '%(asctime)s [%(levelname)s] %(message)s'
        ))
    
    logger.addHandler(handler)
    return logger

logger = setup_logger()
