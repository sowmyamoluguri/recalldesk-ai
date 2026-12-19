"""Application configuration loaded from environment variables."""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

# Look for .env in backend/ or recalldesk-ai/ root
_BACKEND_DIR = Path(__file__).resolve().parent.parent
_PROJECT_ROOT = _BACKEND_DIR.parent


class Settings(BaseSettings):
    """Typed environment configuration for RecallDesk AI."""

    model_config = SettingsConfigDict(
        env_file=[str(_PROJECT_ROOT / ".env"), str(_BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # App
    app_name: str = "RecallDesk AI"
    app_env: str = "development"
    log_level: str = "INFO"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"

    # Database
    database_url: str = f"sqlite+aiosqlite:///{(_BACKEND_DIR / 'recalldesk.db').as_posix()}"

    @property
    def effective_database_url(self) -> str:
        """Resolve relative SQLite paths from the project root, independent of the launch cwd."""
        url = make_url(self.database_url)
        database = url.database
        if (
            url.get_backend_name() != "sqlite"
            or not database
            or database == ":memory:"
            or database.startswith("file:")
        ):
            return self.database_url

        database_path = Path(database)
        if database_path.is_absolute():
            return self.database_url
        resolved_path = (_PROJECT_ROOT / database_path).resolve()
        return url.set(database=resolved_path.as_posix()).render_as_string(hide_password=False)

    # Groq LLM
    groq_api_key: str = ""
    # Health validates this ID against the active API key's authenticated model list.
    groq_model: str = "openai/gpt-oss-120b"
    groq_timeout_seconds: float = 12.0

    # Hindsight Memory (Vectorize)
    hindsight_api_url: str = "https://api.hindsight.ai"
    hindsight_api_key: str = ""
    hindsight_memory_bank_prefix: str = "recalldesk_cust_"
    hindsight_timeout_seconds: float = 10.0

    # Band AI REST escalation
    band_api_url: str = "https://app.band.ai"
    band_api_key: str = ""
    band_escalation_chat_id: str = ""
    band_timeout_seconds: float = 15.0

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def groq_configured(self) -> bool:
        key = self.groq_api_key.strip()
        return bool(key) and key != "your_groq_api_key_here"

    @property
    def hindsight_is_local(self) -> bool:
        url = self.hindsight_api_url.lower()
        return "localhost" in url or "127.0.0.1" in url or "host.docker.internal" in url

    @property
    def hindsight_configured(self) -> bool:
        if not self.hindsight_api_url.strip():
            return False
        if self.hindsight_is_local:
            return True
        key = self.hindsight_api_key.strip()
        return bool(key) and key != "your_hindsight_api_key_here"

    @property
    def band_configured(self) -> bool:
        key = self.band_api_key.strip()
        return bool(self.band_api_url.strip()) and bool(key) and key != "your_band_api_key_here"


@lru_cache
def get_settings() -> Settings:
    return Settings()
