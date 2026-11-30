from __future__ import annotations

from pathlib import Path

from fastapi import HTTPException

from . import config
from .models import Recipe
from .search import build_recipe_blobs


def apply_recipe_data(recipe: Recipe, data: dict, *, partial: bool) -> None:
    """Copia los campos recibidos sobre la receta, sin inventar contenido."""
    if "title" in data:
        recipe.title = (data.get("title") or "").strip()

    for field in (
        "raw_text",
        "description",
        "cuisine",
        "servings",
        "prep_minutes",
        "cook_minutes",
        "difficulty",
        "photo_url",
        "source",
    ):
        if field in data:
            setattr(recipe, field, data[field])

    if "tools" in data:
        recipe.tools = list(data.get("tools") or [])
    if "tags" in data:
        recipe.tags = list(data.get("tags") or [])
    if "important_notes" in data:
        recipe.important_notes = list(data.get("important_notes") or [])
    if "ingredients" in data:
        recipe.ingredients = [
            dict(item) if not hasattr(item, "model_dump") else item.model_dump()
            for item in (data.get("ingredients") or [])
        ]
    if "steps" in data:
        recipe.steps = [
            dict(item) if not hasattr(item, "model_dump") else item.model_dump()
            for item in (data.get("steps") or [])
        ]

    if "nutrition" in data:
        nutrition = data.get("nutrition")
        if hasattr(nutrition, "model_dump"):
            nutrition = nutrition.model_dump()
        if isinstance(nutrition, dict):
            nutrition = {key: value for key, value in nutrition.items() if value is not None}
            recipe.nutrition = nutrition or None
            recipe.calories = nutrition.get("calories") if nutrition else None
        else:
            recipe.nutrition = None
            recipe.calories = None

    if "total_minutes" in data and data.get("total_minutes") is not None:
        recipe.total_minutes = data["total_minutes"]
    elif (not partial) or "prep_minutes" in data or "cook_minutes" in data:
        prep = data.get("prep_minutes", recipe.prep_minutes)
        cook = data.get("cook_minutes", recipe.cook_minutes)
        if prep is None and cook is None:
            recipe.total_minutes = None
        else:
            recipe.total_minutes = (prep or 0) + (cook or 0)


def refresh_blobs(recipe: Recipe) -> None:
    recipe.search_blob, recipe.ingredients_blob = build_recipe_blobs(recipe)


def validate_recipe(recipe: Recipe) -> None:
    if recipe.status == "publicada":
        missing: list[str] = []
        if not (recipe.title or "").strip():
            missing.append("el título")
        if not recipe.ingredients:
            missing.append("al menos un ingrediente")
        if not recipe.steps:
            missing.append("al menos un paso")
        if missing:
            raise HTTPException(
                status_code=422,
                detail=(
                    "No se puede publicar la receta: falta "
                    + ", ".join(missing)
                    + ". Completa esos campos o guárdala como borrador."
                ),
            )
    elif not (
        (recipe.title or "").strip()
        or (recipe.raw_text or "").strip()
        or recipe.ingredients
        or recipe.steps
    ):
        raise HTTPException(
            status_code=422,
            detail="Añade un título o el texto de la receta antes de guardar el borrador.",
        )


def local_photo_path(photo_url: str | None) -> Path | None:
    if not photo_url or not photo_url.startswith("/media/"):
        return None
    filename = photo_url.removeprefix("/media/").split("/")[-1]
    if not filename or filename in {".", ".."}:
        return None
    return config.MEDIA_DIR / filename


def delete_local_photo(photo_url: str | None) -> None:
    path = local_photo_path(photo_url)
    if path is None:
        return
    try:
        path.unlink(missing_ok=True)
    except OSError:
        pass
