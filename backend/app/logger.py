"""
구조화 로깅 시스템
JSON 형태 로그 출력, 민감정보 마스킹, LOG_LEVEL 환경변수 제어
"""

import json
import logging
import os
import re
import sys
from datetime import datetime
from typing import Any, Dict, Optional


class SensitiveDataMasker:
    """민감정보 마스킹 클래스"""
    
    # 마스킹할 키워드 패턴들
    SENSITIVE_PATTERNS = [
        # API 키, 토큰
        (r'api[_-]?key', '***API_KEY***'),
        (r'access[_-]?token', '***ACCESS_TOKEN***'),
        (r'refresh[_-]?token', '***REFRESH_TOKEN***'),
        (r'bearer[_-]?token', '***BEARER_TOKEN***'),
        (r'authorization', '***AUTHORIZATION***'),
        (r'secret[_-]?key', '***SECRET_KEY***'),
        (r'private[_-]?key', '***PRIVATE_KEY***'),
        # 비밀번호
        (r'password', '***PASSWORD***'),
        (r'passwd', '***PASSWD***'),
        (r'pwd', '***PWD***'),
        # 기타 민감 정보
        (r'credit[_-]?card', '***CREDIT_CARD***'),
        (r'ssn', '***SSN***'),
        (r'social[_-]?security', '***SOCIAL_SECURITY***'),
    ]
    
    @classmethod
    def mask_sensitive_data(cls, data: Any) -> Any:
        """민감정보 마스킹 처리"""
        if isinstance(data, dict):
            return {key: cls.mask_sensitive_data(value) for key, value in data.items()}
        elif isinstance(data, list):
            return [cls.mask_sensitive_data(item) for item in data]
        elif isinstance(data, str):
            return cls._mask_string(data)
        else:
            return data
    
    @classmethod
    def _mask_string(cls, text: str) -> str:
        """문자열에서 민감정보 패턴 마스킹"""
        for pattern, replacement in cls.SENSITIVE_PATTERNS:
            # 키-값 패턴 매칭 (예: "api_key": "sk-1234...")
            key_value_pattern = rf'("{pattern}":\s*"[^"]*")'
            text = re.sub(key_value_pattern, f'"{pattern}": "{replacement}"', text, flags=re.IGNORECASE)
            
            # 단순 값 패턴 매칭 (예: Bearer sk-1234...)
            if 'token' in pattern.lower() or 'key' in pattern.lower():
                # API 키/토큰 패턴 (sk-, pk-, etc.)
                token_pattern = r'(sk-|pk-|tok-)[a-zA-Z0-9\-_]{20,}'
                text = re.sub(token_pattern, replacement, text)
        
        return text


class StructuredFormatter(logging.Formatter):
    """JSON 형태 구조화 로그 포매터"""
    
    def format(self, record: logging.LogRecord) -> str:
        # 기본 로그 데이터 구조
        log_data = {
            'timestamp': datetime.utcnow().isoformat() + 'Z',
            'level': record.levelname,
            'logger': record.name,
            'message': record.getMessage(),
            'module': record.module,
            'function': record.funcName,
            'line': record.lineno,
        }
        
        # 추가 컨텍스트 정보가 있으면 포함
        if hasattr(record, 'extra_data'):
            log_data.update(record.extra_data)
        
        # 예외 정보가 있으면 포함
        if record.exc_info:
            log_data['exception'] = self.formatException(record.exc_info)
        
        # 민감정보 마스킹
        log_data = SensitiveDataMasker.mask_sensitive_data(log_data)
        
        return json.dumps(log_data, ensure_ascii=False, separators=(',', ':'))


class StructuredLogger:
    """구조화 로거 클래스"""
    
    _loggers: Dict[str, logging.Logger] = {}
    
    @classmethod
    def get_logger(cls, name: str = __name__) -> logging.Logger:
        """구조화 로거 인스턴스 반환"""
        if name not in cls._loggers:
            cls._loggers[name] = cls._create_logger(name)
        return cls._loggers[name]
    
    @classmethod
    def _create_logger(cls, name: str) -> logging.Logger:
        """로거 생성 및 설정"""
        logger = logging.getLogger(name)
        
        # 중복 핸들러 방지
        if logger.handlers:
            return logger
        
        # 로그 레벨 설정 (환경변수에서 읽기, 기본값: INFO)
        log_level = os.getenv('LOG_LEVEL', 'INFO').upper()
        logger.setLevel(getattr(logging, log_level, logging.INFO))
        
        # 콘솔 핸들러 생성
        console_handler = logging.StreamHandler(sys.stdout)
        console_handler.setFormatter(StructuredFormatter())
        logger.addHandler(console_handler)
        
        # 상위 로거로 전파 방지 (중복 출력 방지)
        logger.propagate = False
        
        return logger
    
    @classmethod
    def log_with_context(cls, logger_name: str, level: str, message: str, 
                        context: Optional[Dict[str, Any]] = None) -> None:
        """컨텍스트 정보와 함께 로그 출력"""
        logger = cls.get_logger(logger_name)
        log_method = getattr(logger, level.lower())
        
        if context:
            # LogRecord에 추가 데이터 전달
            extra = {'extra_data': context}
            log_method(message, extra=extra)
        else:
            log_method(message)


# 편의 함수들
def get_logger(name: str = __name__) -> logging.Logger:
    """구조화 로거 반환 (편의 함수)"""
    return StructuredLogger.get_logger(name)


def log_api_call(api_name: str, request_data: Dict[str, Any], 
                response_data: Optional[Dict[str, Any]] = None,
                duration_ms: Optional[float] = None) -> None:
    """API 호출 로그 (특화 함수)"""
    logger = get_logger('api')
    
    context = {
        'api_name': api_name,
        'request_data': request_data,
    }
    
    if response_data is not None:
        context['response_data'] = response_data
    
    if duration_ms is not None:
        context['duration_ms'] = duration_ms
    
    StructuredLogger.log_with_context('api', 'info', f'API call: {api_name}', context)


def log_error_with_context(error: Exception, context: Optional[Dict[str, Any]] = None) -> None:
    """에러 로그 (특화 함수)"""
    logger = get_logger('error')
    
    error_context = {
        'error_type': type(error).__name__,
        'error_message': str(error),
    }
    
    if context:
        error_context.update(context)
    
    logger.error(f'Error occurred: {type(error).__name__}', 
                extra={'extra_data': error_context}, exc_info=True)


# 모듈 레벨 기본 로거
logger = get_logger(__name__)

# 사용 예시 (개발/테스트용)
if __name__ == '__main__':
    # 기본 로그
    logger.info('서버가 시작되었습니다')
    logger.warning('경고 메시지입니다')
    
    # 컨텍스트와 함께 로그
    StructuredLogger.log_with_context(
        'user_action', 'info', '사용자 로그인',
        {'user_id': 'user123', 'ip_address': '192.168.1.1'}
    )
    
    # API 호출 로그
    log_api_call(
        'gemini_api',
        {'prompt': 'Hello', 'api_key': 'sk-1234567890abcdef'},
        {'response': 'Hi there!'},
        150.5
    )
    
    # 에러 로그
    try:
        raise ValueError('테스트 에러입니다')
    except ValueError as e:
        log_error_with_context(e, {'user_id': 'user123', 'action': 'test'})