import os

from pydantic import BaseModel


class Settings(BaseModel):
    app_name: str = "OceanCast AI"
    version: str = "1.0.0"
    api_prefix: str = "/api"
    frontend_origins: list[str] = [
        origin.strip().rstrip("/")
        for origin in os.getenv(
            "FRONTEND_ORIGINS",
            "http://localhost:3000,http://127.0.0.1:3000",
        ).split(",")
        if origin.strip()
    ]
    cache_seconds: int = 600


settings = Settings()
