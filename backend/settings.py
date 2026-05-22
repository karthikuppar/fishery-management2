import os
from pathlib import Path
from typing import Optional

from dotenv import dotenv_values


BASE_DIR = Path(__file__).resolve().parent
ENV_PATH = Path(os.getenv("BACKEND_ENV_FILE", BASE_DIR / ".env")).resolve()

_ENV_VALUES: dict[str, Optional[str]] = {}


def load_backend_env() -> dict[str, Optional[str]]:
    """
    Load backend configuration from fish/backend/.env using an explicit path.

    Values from the .env file are also copied into os.environ because Google ADK
    reads credentials from process environment during agent setup.
    """
    global _ENV_VALUES

    if _ENV_VALUES:
        return _ENV_VALUES

    if ENV_PATH.exists():
        _ENV_VALUES = dict(dotenv_values(ENV_PATH))
        for key, value in _ENV_VALUES.items():
            if value not in (None, ""):
                os.environ[key] = value
    else:
        _ENV_VALUES = {}

    return _ENV_VALUES


def get_config(name: str, default: Optional[str] = None) -> Optional[str]:
    values = load_backend_env()
    if name in values:
        value = values.get(name)
        if value not in (None, ""):
            return value

    env_value = os.getenv(name)
    if env_value not in (None, ""):
        return env_value

    return default


def get_int_config(name: str, default: int) -> int:
    value = get_config(name)
    if value is None:
        return default
    return int(value)


def get_float_config(name: str, default: float) -> float:
    value = get_config(name)
    if value is None:
        return default
    return float(value)


load_backend_env()
