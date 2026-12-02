from __future__ import annotations

import uuid
from typing import Annotated, Literal

from fastapi import APIRouter, File, HTTPException, Query, UploadFile
from fastapi import status as http_status
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from .. import config
from ..deps import CurrentUser, DbSession, EditorUser
from ..models import Favorite, Recipe, User, utcnow_iso
from ..schemas import RecipeIn, RecipeList, RecipeOut, SortOrder
from ..search import like_pattern, normalize_text, search_terms, search_variants, split_values
from ..serializers import to_detail, to_summary
from ..services import (
    apply_recipe_data,
    delete_local_photo,
    ensure_total_minutes,
    refresh_blobs,
    validate_recipe,
)

router = APIRouter(prefix="/recipes", tags=["Recetas"])

ALLOWED_IMAGE_TYPES = {
    "image/jpeg": ".jpg",
    "image/jpg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
}


def _favorite_ids(db: Session, user: User) -> set[int]:
    return set(
        db.scalars(select(Favorite.recipe_id).where(Favorite.user_id == user.id)).all()
    )


def _detail(db: Session, recipe: Recipe, user: User) -> RecipeOut:
    return to_detail(recipe, _favorite_ids(db, user))


def _visible_recipe(db: Session, recipe_id: int, user: User) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None or (recipe.status != "publicada" and user.role != "editor"):
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="La receta no existe o no está publicada.",
        )
    return recipe


def _editable_recipe(db: Session, recipe_id: int) -> Recipe:
    recipe = db.get(Recipe, recipe_id)
    if recipe is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="La receta no existe.",
        )
    return recipe


def _build_conditions(
    user: User,
    *,
    q: str | None,
    status_filter: str | None,
    ingredients: list[str] | None,
    tags: list[str] | None,
    cuisine: str | None,
    max_minutes: int | None,
    max_calories: int | None,
    favorites: bool,
) -> list:
    conditions: list = []

    if user.role != "editor":
        if status_filter in {"borrador", "all"}:
            raise HTTPException(
                status_code=http_status.HTTP_403_FORBIDDEN,
                detail="Tu perfil de visualización no puede consultar borradores.",
            )
        conditions.append(Recipe.status == "publicada")
    elif status_filter == "borrador":
        conditions.append(Recipe.status == "borrador")
    elif status_filter == "publicada":
        conditions.append(Recipe.status == "publicada")
    elif status_filter == "all":
        pass
    else:
        conditions.append(Recipe.status == "publicada")

    for term in search_terms(q):
        variants = search_variants(term)
        conditions.append(
            or_(
                *(
                    Recipe.search_blob.like(like_pattern(variant), escape="\\")
                    for variant in variants
                )
            )
        )

    for ingredient in split_values(ingredients):
        normalized = normalize_text(ingredient)
        if normalized:
            conditions.append(
                Recipe.ingredients_blob.like(like_pattern(normalized), escape="\\")
            )

    for tag in split_values(tags):
        normalized = normalize_text(tag)
        if normalized:
            conditions.append(Recipe.search_blob.like(like_pattern(normalized), escape="\\"))

    if cuisine and cuisine.strip():
        conditions.append(func.lower(Recipe.cuisine) == cuisine.strip().lower())

    if max_minutes is not None:
        conditions.append(Recipe.total_minutes.is_not(None))
        conditions.append(Recipe.total_minutes <= max_minutes)

    if max_calories is not None:
        conditions.append(Recipe.calories.is_not(None))
        conditions.append(Recipe.calories <= max_calories)

    if favorites:
        conditions.append(
            Recipe.id.in_(select(Favorite.recipe_id).where(Favorite.user_id == user.id))
        )

    return conditions


def _apply_order(statement, sort: SortOrder):
    if sort == "rapidas":
        return statement.order_by(
            case((Recipe.total_minutes.is_(None), 1), else_=0),
            Recipe.total_minutes.asc(),
            Recipe.title.asc(),
        )
    if sort == "ligeras":
        return statement.order_by(
            case((Recipe.calories.is_(None), 1), else_=0),
            Recipe.calories.asc(),
            Recipe.title.asc(),
        )
    if sort == "titulo":
        return statement.order_by(func.lower(Recipe.title).asc())
    if sort == "aleatoria":
        return statement.order_by(func.random())
    return statement.order_by(Recipe.updated_at.desc(), Recipe.id.desc())


@router.get("", response_model=RecipeList, summary="Buscar y listar recetas")
def list_recipes(
    db: DbSession,
    user: CurrentUser,
    q: Annotated[str | None, Query(max_length=300)] = None,
    status_filter: Annotated[
        Literal["borrador", "publicada", "all"] | None, Query(alias="status")
    ] = None,
    ingredients: Annotated[list[str] | None, Query()] = None,
    tags: Annotated[list[str] | None, Query()] = None,
    cuisine: Annotated[str | None, Query(max_length=80)] = None,
    max_minutes: Annotated[int | None, Query(ge=0)] = None,
    max_calories: Annotated[int | None, Query(ge=0)] = None,
    favorites: bool = False,
    sort: SortOrder = "recientes",
    limit: Annotated[int, Query(ge=1, le=100)] = 24,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> RecipeList:
    conditions = _build_conditions(
        user,
        q=q,
        status_filter=status_filter,
        ingredients=ingredients,
        tags=tags,
        cuisine=cuisine,
        max_minutes=max_minutes,
        max_calories=max_calories,
        favorites=favorites,
    )

    total = db.scalar(select(func.count(Recipe.id)).where(*conditions)) or 0
    statement = _apply_order(select(Recipe).where(*conditions), sort)
    recipes = list(
        db.scalars(statement.offset(offset).limit(limit)).unique().all()
    )
    favorite_ids = _favorite_ids(db, user)
    return RecipeList(
        items=[to_summary(recipe, favorite_ids) for recipe in recipes],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get(
    "/random",
    response_model=RecipeOut,
    summary="Obtener una receta aleatoria",
)
def random_recipe(
    db: DbSession,
    user: CurrentUser,
    q: Annotated[str | None, Query(max_length=300)] = None,
    ingredients: Annotated[list[str] | None, Query()] = None,
    tags: Annotated[list[str] | None, Query()] = None,
    cuisine: Annotated[str | None, Query(max_length=80)] = None,
    max_minutes: Annotated[int | None, Query(ge=0)] = None,
    max_calories: Annotated[int | None, Query(ge=0)] = None,
    favorites: bool = False,
) -> RecipeOut:
    conditions = _build_conditions(
        user,
        q=q,
        status_filter=None,
        ingredients=ingredients,
        tags=tags,
        cuisine=cuisine,
        max_minutes=max_minutes,
        max_calories=max_calories,
        favorites=favorites,
    )
    recipe = db.scalar(select(Recipe).where(*conditions).order_by(func.random()).limit(1))
    if recipe is None:
        raise HTTPException(
            status_code=http_status.HTTP_404_NOT_FOUND,
            detail="No hay ninguna receta que coincida con esos filtros.",
        )
    return _detail(db, recipe, user)


@router.get("/{recipe_id}", response_model=RecipeOut, summary="Ver una receta")
def get_recipe(recipe_id: int, db: DbSession, user: CurrentUser) -> RecipeOut:
    return _detail(db, _visible_recipe(db, recipe_id, user), user)


@router.post(
    "",
    response_model=RecipeOut,
    status_code=http_status.HTTP_201_CREATED,
    summary="Crear una receta o un borrador",
)
def create_recipe(payload: RecipeIn, db: DbSession, user: EditorUser) -> RecipeOut:
    data = payload.model_dump()
    requested_status = data.pop("status", None) or "borrador"
    now = utcnow_iso()
    recipe = Recipe(
        created_by=user.id,
        status=requested_status,
        created_at=now,
        updated_at=now,
    )
    apply_recipe_data(recipe, data, partial=False)
    if recipe.status == "publicada":
        recipe.published_at = now
    validate_recipe(recipe)
    refresh_blobs(recipe)
    db.add(recipe)
    db.commit()
    db.refresh(recipe)
    return _detail(db, recipe, user)


@router.put("/{recipe_id}", response_model=RecipeOut, summary="Editar una receta")
def update_recipe(
    recipe_id: int,
    payload: RecipeIn,
    db: DbSession,
    user: EditorUser,
) -> RecipeOut:
    recipe = _editable_recipe(db, recipe_id)
    data = payload.model_dump(exclude_unset=True)
    requested_status = data.pop("status", None)

    apply_recipe_data(recipe, data, partial=True)
    if requested_status in {"borrador", "publicada"}:
        recipe.status = requested_status
    if requested_status == "borrador":
        recipe.published_at = None

    if recipe.status == "publicada" and not recipe.published_at:
        recipe.published_at = utcnow_iso()
    recipe.updated_at = utcnow_iso()
    validate_recipe(recipe)
    refresh_blobs(recipe)
    db.commit()
    db.refresh(recipe)
    return _detail(db, recipe, user)


@router.post(
    "/{recipe_id}/publish",
    response_model=RecipeOut,
    summary="Publicar una receta revisada",
)
def publish_recipe(recipe_id: int, db: DbSession, user: EditorUser) -> RecipeOut:
    recipe = _editable_recipe(db, recipe_id)
    recipe.status = "publicada"
    ensure_total_minutes(recipe)
    validate_recipe(recipe)
    if not recipe.published_at:
        recipe.published_at = utcnow_iso()
    recipe.updated_at = utcnow_iso()
    db.commit()
    db.refresh(recipe)
    return _detail(db, recipe, user)


@router.post(
    "/{recipe_id}/unpublish",
    response_model=RecipeOut,
    summary="Volver a borrador una receta publicada",
)
def unpublish_recipe(recipe_id: int, db: DbSession, user: EditorUser) -> RecipeOut:
    recipe = _editable_recipe(db, recipe_id)
    recipe.status = "borrador"
    recipe.published_at = None
    recipe.updated_at = utcnow_iso()
    db.commit()
    db.refresh(recipe)
    return _detail(db, recipe, user)


@router.delete(
    "/{recipe_id}",
    status_code=http_status.HTTP_204_NO_CONTENT,
    summary="Eliminar una receta",
)
def delete_recipe(recipe_id: int, db: DbSession, _user: EditorUser) -> None:
    recipe = _editable_recipe(db, recipe_id)
    photo_url = recipe.photo_url
    db.delete(recipe)
    db.commit()
    delete_local_photo(photo_url)


@router.post(
    "/{recipe_id}/favorite",
    response_model=RecipeOut,
    summary="Añadir a favoritos",
)
def add_favorite(recipe_id: int, db: DbSession, user: CurrentUser) -> RecipeOut:
    recipe = _visible_recipe(db, recipe_id, user)
    existing = db.get(Favorite, (user.id, recipe.id))
    if existing is None:
        db.add(Favorite(user_id=user.id, recipe_id=recipe.id))
        db.commit()
    return _detail(db, recipe, user)


@router.delete(
    "/{recipe_id}/favorite",
    response_model=RecipeOut,
    summary="Quitar de favoritos",
)
def remove_favorite(recipe_id: int, db: DbSession, user: CurrentUser) -> RecipeOut:
    recipe = _visible_recipe(db, recipe_id, user)
    existing = db.get(Favorite, (user.id, recipe.id))
    if existing is not None:
        db.delete(existing)
        db.commit()
    return _detail(db, recipe, user)


def _looks_like_image(content: bytes, extension: str) -> bool:
    if extension == ".jpg":
        return content.startswith(b"\xff\xd8\xff")
    if extension == ".png":
        return content.startswith(b"\x89PNG\r\n\x1a\n")
    if extension == ".gif":
        return content.startswith((b"GIF87a", b"GIF89a"))
    if extension == ".webp":
        return len(content) > 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    return False


@router.post(
    "/{recipe_id}/photo",
    response_model=RecipeOut,
    summary="Subir o reemplazar la foto de una receta",
)
async def upload_photo(
    recipe_id: int,
    db: DbSession,
    user: EditorUser,
    file: Annotated[UploadFile, File(description="Imagen JPG, PNG, WEBP o GIF")],
) -> RecipeOut:
    recipe = _editable_recipe(db, recipe_id)

    content_type = (file.content_type or "").split(";")[0].strip().lower()
    extension = ALLOWED_IMAGE_TYPES.get(content_type)
    if extension is None:
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="Formato no admitido. Usa una imagen JPG, PNG, WEBP o GIF.",
        )

    content = await file.read(config.MAX_PHOTO_BYTES + 1)
    if len(content) > config.MAX_PHOTO_BYTES:
        raise HTTPException(
            status_code=http_status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"La imagen supera el máximo de {config.MAX_PHOTO_MB} MB.",
        )
    if not content or not _looks_like_image(content, extension):
        raise HTTPException(
            status_code=http_status.HTTP_400_BAD_REQUEST,
            detail="El archivo no parece una imagen válida.",
        )

    config.MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    filename = f"{uuid.uuid4().hex}{extension}"
    target = config.MEDIA_DIR / filename
    target.write_bytes(content)

    old_photo = recipe.photo_url
    recipe.photo_url = f"/media/{filename}"
    recipe.updated_at = utcnow_iso()
    try:
        db.commit()
    except Exception:
        target.unlink(missing_ok=True)
        raise
    db.refresh(recipe)
    delete_local_photo(old_photo)
    return _detail(db, recipe, user)


@router.delete(
    "/{recipe_id}/photo",
    response_model=RecipeOut,
    summary="Quitar la foto de una receta",
)
def delete_photo(recipe_id: int, db: DbSession, user: EditorUser) -> RecipeOut:
    recipe = _editable_recipe(db, recipe_id)
    old_photo = recipe.photo_url
    if old_photo:
        recipe.photo_url = None
        recipe.updated_at = utcnow_iso()
        db.commit()
        db.refresh(recipe)
        delete_local_photo(old_photo)
    return _detail(db, recipe, user)
