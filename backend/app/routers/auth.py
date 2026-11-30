from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import func, select

from .. import config
from ..deps import AuthCtx, CurrentUser, DbSession
from ..models import AuthToken, User
from ..ratelimit import login_limiter
from ..schemas import (
    ApiKeyCreate,
    ApiKeyCreated,
    ApiKeyOut,
    LoginIn,
    LoginOut,
    UserOut,
)
from ..security import (
    expires_in_days,
    hash_password,
    hash_token,
    needs_rehash,
    new_token,
    utcnow_iso,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["Autenticación"])
logger = logging.getLogger(__name__)

# Hash ficticio para igualar el tiempo de respuesta cuando el usuario no existe.
_DUMMY_PASSWORD_HASH = hash_password("recetaria-dummy-password")


@router.post("/login", response_model=LoginOut, summary="Iniciar sesión")
def login(payload: LoginIn, db: DbSession, request: Request) -> LoginOut:
    client_ip = request.client.host if request.client else "desconocida"
    window = config.LOGIN_WINDOW_SECONDS
    user_key = f"login:user:{client_ip}:{payload.username}"
    ip_key = f"login:ip:{client_ip}"

    if config.LOGIN_MAX_ATTEMPTS > 0:
        retry_after = login_limiter.retry_after(
            user_key, config.LOGIN_MAX_ATTEMPTS, window
        )
        if retry_after is None:
            retry_after = login_limiter.retry_after(
                ip_key, max(50, config.LOGIN_MAX_ATTEMPTS * 5), window
            )
        if retry_after is not None:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=(
                    "Demasiados intentos de inicio de sesión. "
                    "Espera unos minutos y vuelve a probar."
                ),
                headers={"Retry-After": str(retry_after)},
            )

    user = db.scalar(select(User).where(User.username == payload.username))
    if user is None:
        # Verifica un hash ficticio para no revelar por tiempos si el usuario existe.
        verify_password(payload.password, _DUMMY_PASSWORD_HASH)
        password_ok = False
    else:
        password_ok = verify_password(payload.password, user.password_hash)

    if not password_ok:
        if config.LOGIN_MAX_ATTEMPTS > 0:
            login_limiter.register_failure(user_key, window)
            login_limiter.register_failure(ip_key, window)
        logger.warning(
            "Intento de inicio de sesión fallido para %r desde %s",
            payload.username,
            client_ip,
        )
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Usuario o contraseña incorrectos.",
        )

    assert user is not None
    login_limiter.clear(user_key)
    if needs_rehash(user.password_hash):
        user.password_hash = hash_password(payload.password)

    token = new_token()
    db.add(
        AuthToken(
            user_id=user.id,
            token_hash=hash_token(token),
            label="Sesión web",
            kind="session",
            expires_at=expires_in_days(config.SESSION_DAYS),
        )
    )
    db.commit()
    return LoginOut(token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut, summary="Consultar la sesión actual")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)


@router.post("/logout", summary="Cerrar la sesión actual")
def logout(db: DbSession, auth: AuthCtx) -> dict[str, bool]:
    db.delete(auth.token)
    db.commit()
    return {"ok": True}


@router.get("/keys", response_model=list[ApiKeyOut], summary="Listar claves API propias")
def list_keys(db: DbSession, user: CurrentUser) -> list[ApiKeyOut]:
    keys = db.scalars(
        select(AuthToken)
        .where(AuthToken.user_id == user.id, AuthToken.kind == "api")
        .order_by(AuthToken.created_at.desc())
    ).all()
    return [ApiKeyOut.model_validate(key) for key in keys]


@router.post(
    "/keys",
    response_model=ApiKeyCreated,
    status_code=status.HTTP_201_CREATED,
    summary="Crear una clave API para agentes",
)
def create_key(payload: ApiKeyCreate, db: DbSession, user: CurrentUser) -> ApiKeyCreated:
    key_count = (
        db.scalar(
            select(func.count(AuthToken.id)).where(
                AuthToken.user_id == user.id, AuthToken.kind == "api"
            )
        )
        or 0
    )
    if key_count >= 20:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Has alcanzado el máximo de 20 claves API. Revoca alguna antes de crear otra.",
        )

    raw_token = new_token()
    record = AuthToken(
        user_id=user.id,
        token_hash=hash_token(raw_token),
        label=payload.label,
        kind="api",
        created_at=utcnow_iso(),
        expires_at=None,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return ApiKeyCreated(
        **ApiKeyOut.model_validate(record).model_dump(), token=raw_token
    )


@router.delete(
    "/keys/{key_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Revocar una clave API propia",
)
def delete_key(key_id: int, db: DbSession, user: CurrentUser) -> None:
    key = db.scalar(
        select(AuthToken).where(
            AuthToken.id == key_id,
            AuthToken.user_id == user.id,
            AuthToken.kind == "api",
        )
    )
    if key is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="La clave API no existe.",
        )
    db.delete(key)
    db.commit()
