from functools import lru_cache
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Central configuration. All values overridable via environment / .env."""
    app_name: str = "OILTRACE AI"
    app_env: str = "demo"  # demo | live
    secret_key: str = "dev-secret-change-me"
    access_token_expire_minutes: int = 480
    database_url: str = "sqlite:///./oiltrace.db"
    frontend_origins: str = "http://localhost:5174,http://localhost:5173,http://localhost:4173,http://localhost:3000"

    # Live-mode external sources (empty => demo mode)
    satellite_api_url: str = ""
    satellite_api_key: str = ""
    ais_api_url: str = ""
    ais_api_key: str = ""
    weather_api_url: str = ""
    weather_api_key: str = ""

    max_upload_mb: int = 50

    class Config:
        env_file = ".env"

    @property
    def cors_origins(self) -> list[str]:
        return [o.strip() for o in self.frontend_origins.split(",") if o.strip()]

    @property
    def is_demo(self) -> bool:
        return not (self.satellite_api_url and self.ais_api_url)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
