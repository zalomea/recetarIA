from __future__ import annotations

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, select

from ..deps import DbSession, EditorUser
from ..models import User
from ..schemas import UserCreate, UserOut, UserUpdate
from ..security import hash_password

router = APIRouter(prefix="/users", tags=["Usuarios"])


@router.get("", response_model=list[UserOut], summary="Listar usuarios")
def list_users(db: DbSession, _editor: EditorUser) -> list[UserOut]:
    users = db.scalars(select(User).order_by(User.created_at.asc(), User.id.asc())).all()
    return [UserOut.model_validate(user) for user in users]


@router.post(
    "",
    response_model=UserOut,
    status_code=status.HTTP_201_CREATED,
    summary="Crear un usuario",
)
def create_user(payload: UserCreate, db: DbSession, _editor: EditorUser) -> UserOut:
    exists = db.scalar(select(User).where(User.username == payload.username))
    if exists is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Ya existe un usuario con ese nombre.",
        )
    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


def _editor_count(db: DbSession) -> int:
    return db.scalar(select(func.count(User.id)).where(User.role == "editor")) or 0


@router.patch(
    "/{user_id}",
    response_model=UserOut,
    summary="Actualizar un usuario",
)
def update_user(
    user_id: int,
    payload: UserUpdate,
    db: DbSession,
    editor: EditorUser,
) -> UserOut:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="El usuario no existe."
        )

    data = payload.model_dump(exclude_unset=True)

    if "username" in data and data["username"] and data["username"] != user.username:
        exists = db.scalar(
            select(User).where(User.username == data["username"], User.id != user.id)
        )
        if exists is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Ya existe un usuario con ese nombre.",
            )
        user.username = data["username"]

    if "role" in data and data["role"]:
        if user.role == "editor" and data["role"] != "editor" and _editor_count(db) <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Debe quedar al menos una persona con perfil de edición.",
            )
        user.role = data["role"]

    if "password" in data and data["password"]:
        user.password_hash = hash_password(data["password"])

    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.delete(
    "/{user_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    summary="Eliminar un usuario",
)
def delete_user(user_id: int, db: DbSession, editor: EditorUser) -> None:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="El usuario no existe."
        )
    if user.id == editor.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No puedes eliminar tu propio usuario.",
        )
    if user.role == "editor" and _editor_count(db) <= 1:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Debe quedar al menos una persona con perfil de edición.",
        )
    db.delete(user)
    db.commit()
