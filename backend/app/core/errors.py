"""The API's error shape: every handled failure is {"code", "message"}."""

from fastapi import HTTPException


def api_error(status_code: int, code: str, message: str) -> HTTPException:
    """An HTTPException whose detail the storefront reads as code + message."""
    return HTTPException(status_code=status_code, detail={"code": code, "message": message})
