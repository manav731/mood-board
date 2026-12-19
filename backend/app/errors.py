"""One JSON shape for every error the API returns:

    {"error": {"code": "not_found", "message": "Board not found"}}

Validation errors also carry "details": [{"field": "email", "message": "..."}].
The frontend shows `message` to the user and can branch on `code`.
"""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

log = logging.getLogger("moodboard")

STATUS_CODES = {
    400: "bad_request",
    401: "unauthorized",
    403: "forbidden",
    404: "not_found",
    405: "method_not_allowed",
    409: "conflict",
    500: "internal_error",
}


class ApiError(Exception):
    """Raise this anywhere in a route to return a clean JSON error."""

    def __init__(self, status: int, code: str, message: str) -> None:
        self.status = status
        self.code = code
        self.message = message


def error_response(status: int, code: str, message: str, details: list | None = None) -> JSONResponse:
    body: dict = {"code": code, "message": message}
    if details:
        body["details"] = details
    return JSONResponse(status_code=status, content={"error": body})


def _field_name(loc: tuple) -> str:
    # ("body", "email") -> "email";  ("query", "q") -> "q"
    parts = [str(part) for part in loc if part not in ("body", "query", "path")]
    return ".".join(parts) or "request"


def _clean(message: str) -> str:
    return message.removeprefix("Value error, ")


def register_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(ApiError)
    async def handle_api_error(_: Request, exc: ApiError) -> JSONResponse:
        return error_response(exc.status, exc.code, exc.message)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        # FastAPI's default is 422; the brief asks for 400 on invalid input.
        details = [
            {"field": "body", "message": "Request body is not valid JSON"}
            if err["type"] == "json_invalid"
            else {"field": _field_name(err["loc"]), "message": _clean(err["msg"])}
            for err in exc.errors()
        ]
        first = details[0] if details else {"field": "request", "message": "Invalid request"}
        message = f"{first['field']}: {first['message']}"
        return error_response(400, "validation_error", message, details)

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        code = STATUS_CODES.get(exc.status_code, "error")
        message = exc.detail if isinstance(exc.detail, str) else "Request failed"
        return error_response(exc.status_code, code, message)


async def catch_unhandled(request: Request, call_next):
    """Turns crashes into a JSON 500. Registered *inside* the CORS middleware so
    even a 500 carries CORS headers; otherwise the browser reports a misleading
    CORS error instead of the real failure."""
    try:
        return await call_next(request)
    except Exception:
        log.exception("Unhandled error on %s %s", request.method, request.url.path)
        return error_response(500, "internal_error", "Something went wrong on our side")
