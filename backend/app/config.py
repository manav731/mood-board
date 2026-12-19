"""All settings come from environment variables, so no secret lives in the code.

Locally they are read from backend/.env (see .env.example). On Render they are
set in the service's Environment tab.
"""

import os

from dotenv import load_dotenv

load_dotenv()


def _list(value: str) -> list[str]:
    return [item.strip().rstrip("/") for item in value.split(",") if item.strip()]


class Settings:
    def __init__(self) -> None:
        self.database_url = os.environ.get("DATABASE_URL", "")
        self.jwt_secret = os.environ.get("JWT_SECRET", "")
        self.jwt_expires_minutes = int(os.environ.get("JWT_EXPIRES_MINUTES", "1440"))  # 24 hours
        self.bcrypt_rounds = int(os.environ.get("BCRYPT_ROUNDS", "12"))
        # Browser origins allowed to call the API, comma separated.
        self.cors_origins = _list(os.environ.get("CORS_ORIGINS", "http://localhost:5173"))
        self.groq_api_key = os.environ.get("GROQ_API_KEY", "")
        self.groq_model = os.environ.get("GROQ_MODEL", "llama-3.3-70b-versatile")
        # Base URL of the Art Institute API. Only changed to point tests at a fake server.
        self.aic_api_url = os.environ.get("AIC_API_URL", "https://api.artic.edu/api/v1").rstrip("/")
        # The Art Institute asks API users to identify themselves with this header.
        self.aic_user_agent = os.environ.get("AIC_USER_AGENT", "mood-board-assessment (github.com/manav731/mood-board)")

    def check(self) -> None:
        """Fail fast at startup instead of failing on the first request."""
        if not self.database_url:
            raise RuntimeError("DATABASE_URL is not set")
        if len(self.jwt_secret) < 32:
            raise RuntimeError("JWT_SECRET must be set and at least 32 characters long")


settings = Settings()
