from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    APP_NAME: str = "TaskFlow PM"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True

    #DATABASE_URL: str = "postgresql+psycopg://pm_user:pm_password@localhost:5432/pm_db"

    DATABASE_URL: str = "sqlite:///./taskflow_dev.db"
    JWT_SECRET_KEY: str = "change-this-to-a-long-random-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()