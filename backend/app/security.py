"""Password hashing (bcrypt) and login tokens (JWT, HS256)."""

from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from psycopg import Connection

from app.config import settings
from app.db import get_conn
from app.errors import ApiError


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt(rounds=settings.bcrypt_rounds)
    return bcrypt.hashpw(password.encode(), salt).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


# Login checks this when the email doesn't exist, so a wrong email takes as long
# as a wrong password and response time can't reveal which emails have accounts.
DUMMY_HASH = hash_password("not-a-real-password")


def create_token(user_id: int) -> str:
    now = datetime.now(timezone.utc)
    payload = {"sub": str(user_id), "iat": now, "exp": now + timedelta(minutes=settings.jwt_expires_minutes)}
    return jwt.encode(payload, settings.jwt_secret, algorithm="HS256")


def _user_id_from_token(token: str) -> int:
    try:
        # Pinning algorithms stops "alg: none" and algorithm-swap tricks.
        payload = jwt.decode(token, settings.jwt_secret, algorithms=["HS256"])
        return int(payload["sub"])
    except jwt.ExpiredSignatureError:
        raise ApiError(401, "token_expired", "Your session has expired. Please log in again.")
    except (jwt.InvalidTokenError, KeyError, ValueError):
        raise ApiError(401, "invalid_token", "Please log in to continue.")


_bearer = HTTPBearer(auto_error=False)


def current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    conn: Connection = Depends(get_conn),
) -> dict:
    """Dependency for protected routes: reads `Authorization: Bearer <token>`."""
    if credentials is None:
        raise ApiError(401, "unauthorized", "Please log in to continue.")
    user_id = _user_id_from_token(credentials.credentials)
    user = conn.execute("SELECT id, email, created_at FROM users WHERE id = %s", (user_id,)).fetchone()
    if user is None:  # token is valid but the account no longer exists
        raise ApiError(401, "unauthorized", "Please log in to continue.")
    return user
