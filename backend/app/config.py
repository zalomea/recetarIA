"""Configuración del backend de RecetarIA.

Todo se controla con variables de entorno con el prefijo RECETARIA_.
Los valores por defecto están pensados para un despliegue local pequeño.
"""

from __future__ import annotations

import os
from pathlib import Path

APP_NAME = "RecetarIA"
APP_VERSION = "1.0.0"

DATA_DIR = Path(os.getenv("RECETARIA_DATA_DIR", "./data")).expanduser().resolve()
MEDIA_DIR = DATA_DIR / "media"
DATABASE_URL = os.getenv(
    "RECETARIA_DATABASE_URL",
    f"sqlite:///{(DATA_DIR / 'recetaria.db').as_posix()}",
)

# Credenciales iniciales. Solo se usan si la base de datos no tiene usuarios.
EDITOR_USER = os.getenv("RECETARIA_EDITOR_USER", "chef")
EDITOR_PASSWORD = os.getenv("RECETARIA_EDITOR_PASSWORD", "chef1234")
VIEWER_USER = os.getenv("RECETARIA_VIEWER_USER", "invitado")
VIEWER_PASSWORD = os.getenv("RECETARIA_VIEWER_PASSWORD", "invitado1234")

SEED_DEMO = os.getenv("RECETARIA_SEED_DEMO", "false").strip().lower() in {
    "1",
    "true",
    "yes",
    "si",
    "sí",
}

SESSION_DAYS = int(os.getenv("RECETARIA_SESSION_DAYS", "30"))
MAX_PHOTO_MB = int(os.getenv("RECETARIA_MAX_PHOTO_MB", "8"))
MAX_PHOTO_BYTES = MAX_PHOTO_MB * 1024 * 1024

CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "RECETARIA_CORS_ORIGINS",
        "http://localhost:5173,http://127.0.0.1:5173,http://localhost:8080,http://127.0.0.1:8080",
    ).split(",")
    if origin.strip()
]

# Hosts aceptados en la cabecera Host. "*" permite cualquiera (útil en local).
# En internet conviene fijar el dominio público; se añaden siempre localhost y
# 127.0.0.1 para que el healthcheck del contenedor siga funcionando.
_configured_hosts = [
    host.strip()
    for host in os.getenv("RECETARIA_ALLOWED_HOSTS", "*").split(",")
    if host.strip()
]
if not _configured_hosts or _configured_hosts == ["*"]:
    ALLOWED_HOSTS = ["*"]
else:
    ALLOWED_HOSTS = list(
        dict.fromkeys([*_configured_hosts, "localhost", "127.0.0.1"])
    )

# Límite de intentos de inicio de sesión. 0 desactiva el límite.
LOGIN_MAX_ATTEMPTS = max(0, int(os.getenv("RECETARIA_LOGIN_MAX_ATTEMPTS", "10")))
LOGIN_WINDOW_MINUTES = max(1, int(os.getenv("RECETARIA_LOGIN_WINDOW_MINUTES", "15")))
LOGIN_WINDOW_SECONDS = LOGIN_WINDOW_MINUTES * 60
