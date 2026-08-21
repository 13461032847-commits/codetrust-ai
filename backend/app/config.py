from functools import lru_cache
from pathlib import Path

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "CodeTrust AI API"
    api_prefix: str = "/api/v1"
    environment: str = "development"
    demo_mode: bool = True
    cors_origins: str = "http://localhost:3000,http://127.0.0.1:3000,null"

    dashscope_api_key: str = Field(default="", repr=False)
    dashscope_base_url: str = "https://dashscope.aliyuncs.com/compatible-mode/v1"
    qwen_chat_model: str = "qwen-plus"
    qwen_embedding_model: str = "text-embedding-v4"
    qwen_embedding_dimensions: int = 1024
    qwen_temperature: float = 0.1

    knowledge_dir: Path = BACKEND_DIR / "knowledge"
    vector_store_dir: Path = BACKEND_DIR / "data" / "faiss_index"
    database_path: Path = BACKEND_DIR / "data" / "codetrust.db"
    retrieval_k: int = 5
    max_diff_characters: int = 40_000
    max_upload_bytes: int = 10 * 1024 * 1024

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
