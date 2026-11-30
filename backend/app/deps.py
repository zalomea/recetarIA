from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from .database import get_db
from .models import AuthToken, User
from .security import hash_token, utcnow_iso

bearer_scheme = HTTPBearer(auto_error=False)


@dataclass
class AuthContext:
    user: User
    token: AuthToken


def get_auth(
    db: Annotated[Session, Depends(get_db)],
    credentials: Annotated[
        HTTPAuthorizationCredentials | None, Depends(bearer_scheme)
    ] = None,
    x_api_key: Annotated[str | None, Header(alias="X-API-Key")] = None,
) -> AuthContext:
    raw_token = credentials.credentials if credentials else x_api_key
    if not raw_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Necesitas iniciar sesión o enviar una clave API.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = db.scalar(
        select(AuthToken)
        .where(AuthToken.token_hash == hash_token(raw_token))
        .options(joinedload(AuthToken.user))
    )
    if token is None or token.user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión o clave API no es válida.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    now = utcnow_iso()
    if token.expires_at and token.expires_at <= now:
        db.delete(token)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="La sesión ha caducado. Vuelve a iniciar sesión.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    threshold = (
        datetime.now(timezone.utc) - timedelta(seconds=60)
    ).isoformat(timespec="seconds").replace("+00:00", "Z")
    if token.last_used_at is None or token.last_used_at < threshold:
        token.last_used_at = now
        db.commit()

    return AuthContext(user=token.user, token=token)


def get_current_user(auth: Annotated[AuthContext, Depends(get_auth)]) -> User:
    return auth.user


def require_editor(user: Annotated[User, Depends(get_current_user)]) -> User:
    if user.role != "editor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tu perfil es de solo visualización. Pide a una persona editora que haga este cambio.",
        )
    return user


DbSession = Annotated[Session, Depends(get_db)]
CurrentUser = Annotated[User, Depends(get_current_user)]
EditorUser = Annotated[User, Depends(require_editor)]
AuthCtx = Annotated[AuthContext, Depends(get_auth)]
