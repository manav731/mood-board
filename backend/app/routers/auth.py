"""Register, log in, and read the current user.

Logging out is done by the frontend, which forgets the token. Tokens expire on
their own (24 hours by default); see the README for why there is no server-side
revocation list.
"""

from fastapi import APIRouter, Depends
from psycopg import Connection
from psycopg.errors import UniqueViolation

from app.db import get_conn
from app.errors import ApiError
from app.schemas import AuthOut, LoginIn, RegisterIn, UserOut
from app.security import DUMMY_HASH, create_token, current_user, hash_password, verify_password

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", status_code=201, response_model=AuthOut)
def register(body: RegisterIn, conn: Connection = Depends(get_conn)):
    email = body.email.lower()
    try:
        user = conn.execute(
            "INSERT INTO users (email, password_hash) VALUES (%s, %s) RETURNING id, email, created_at",
            (email, hash_password(body.password)),
        ).fetchone()
    except UniqueViolation:
        raise ApiError(409, "email_taken", "An account with this email already exists.")
    return {"token": create_token(user["id"]), "user": user}


@router.post("/login", response_model=AuthOut)
def login(body: LoginIn, conn: Connection = Depends(get_conn)):
    row = conn.execute(
        "SELECT id, email, created_at, password_hash FROM users WHERE email = %s",
        (body.email.lower(),),
    ).fetchone()
    # Same message, and the same bcrypt work, whether the email or the password is wrong.
    password_ok = verify_password(body.password, row["password_hash"] if row else DUMMY_HASH)
    if row is None or not password_ok:
        raise ApiError(401, "invalid_credentials", "Incorrect email or password.")
    return {"token": create_token(row["id"]), "user": row}


@router.get("/me", response_model=UserOut)
def me(user: dict = Depends(current_user)):
    return user
