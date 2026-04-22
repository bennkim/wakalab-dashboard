"""
에러 처리 미들웨어
모든 API 에러를 통일된 포맷으로 응답
"""
import logging
import traceback
from typing import Any, Dict

from fastapi import HTTPException, Request, status
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


logger = logging.getLogger(__name__)


class ErrorHandlerMiddleware(BaseHTTPMiddleware):
    """통일된 에러 응답 포맷을 제공하는 미들웨어"""
    
    async def dispatch(self, request: Request, call_next):
        try:
            response = await call_next(request)
            return response
        except HTTPException as e:
            return self._create_error_response(
                code=f"HTTP_{e.status_code}",
                message=e.detail,
                status_code=e.status_code,
                details=getattr(e, 'details', {})
            )
        except ValueError as e:
            logger.error(f"ValueError in {request.url.path}: {str(e)}")
            return self._create_error_response(
                code="VALIDATION_ERROR",
                message=str(e),
                status_code=status.HTTP_400_BAD_REQUEST
            )
        except PermissionError as e:
            logger.error(f"PermissionError in {request.url.path}: {str(e)}")
            return self._create_error_response(
                code="PERMISSION_DENIED",
                message="Permission denied",
                status_code=status.HTTP_403_FORBIDDEN
            )
        except ConnectionError as e:
            logger.error(f"ConnectionError in {request.url.path}: {str(e)}")
            return self._create_error_response(
                code="CONNECTION_ERROR",
                message="External service unavailable",
                status_code=status.HTTP_502_BAD_GATEWAY
            )
        except TimeoutError as e:
            logger.error(f"TimeoutError in {request.url.path}: {str(e)}")
            return self._create_error_response(
                code="TIMEOUT_ERROR",
                message="Request timeout",
                status_code=status.HTTP_504_GATEWAY_TIMEOUT
            )
        except Exception as e:
            # 예상하지 못한 에러는 상세 로깅 후 500으로 처리
            logger.error(f"Unexpected error in {request.url.path}: {str(e)}")
            logger.error(f"Traceback: {traceback.format_exc()}")
            return self._create_error_response(
                code="INTERNAL_ERROR",
                message="Internal server error",
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    def _create_error_response(
        self, 
        code: str, 
        message: str, 
        status_code: int, 
        details: Dict[str, Any] = None
    ) -> JSONResponse:
        """통일된 에러 응답 포맷 생성"""
        if details is None:
            details = {}
            
        error_response = {
            "error": {
                "code": code,
                "message": message,
                "details": details
            }
        }
        
        return JSONResponse(
            status_code=status_code,
            content=error_response
        )


def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    """HTTPException을 통일된 포맷으로 변환"""
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": f"HTTP_{exc.status_code}",
                "message": exc.detail,
                "details": getattr(exc, 'details', {})
            }
        }
    )


def validation_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    """Validation 에러를 통일된 포맷으로 변환"""
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": str(exc),
                "details": {}
            }
        }
    )