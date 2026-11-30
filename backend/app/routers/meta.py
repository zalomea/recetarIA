from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func, select

from ..deps import CurrentUser, DbSession
from ..models import Favorite, Recipe
from ..schemas import Facet, FacetsOut, IngredientCount, StatsOut
from ..search import normalize_text

router = APIRouter(tags=["Descubrimiento"])


def _ingredient_counts(db: DbSession) -> dict[str, dict]:
    rows = db.execute(
        select(Recipe.ingredients).where(Recipe.status == "publicada")
    ).all()
    counts: dict[str, dict] = {}
    for (ingredients,) in rows:
        seen: set[str] = set()
        for item in ingredients or []:
            if not isinstance(item, dict):
                continue
            name = str(item.get("name") or "").strip()
            key = normalize_text(name)
            if not key or key in seen:
                continue
            seen.add(key)
            entry = counts.setdefault(key, {"name": name, "count": 0})
            entry["count"] += 1
    return counts


@router.get("/ingredients", response_model=list[IngredientCount], summary="Ingredientes populares")
def list_ingredients(
    db: DbSession,
    _user: CurrentUser,
    q: Annotated[str | None, Query(max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=200)] = 60,
) -> list[IngredientCount]:
    counts = _ingredient_counts(db)
    normalized_query = normalize_text(q)
    items = [
        IngredientCount(name=entry["name"], count=entry["count"])
        for key, entry in counts.items()
        if not normalized_query or normalized_query in key
    ]
    items.sort(key=lambda item: (-item.count, item.name.casefold()))
    return items[:limit]


@router.get("/facets", response_model=FacetsOut, summary="Cocinas y etiquetas disponibles")
def list_facets(db: DbSession, _user: CurrentUser) -> FacetsOut:
    rows = db.execute(
        select(Recipe.cuisine, Recipe.tags).where(Recipe.status == "publicada")
    ).all()

    cuisines: dict[str, dict] = {}
    tags: dict[str, dict] = {}

    for cuisine, recipe_tags in rows:
        if cuisine and cuisine.strip():
            key = normalize_text(cuisine)
            entry = cuisines.setdefault(key, {"name": cuisine.strip(), "count": 0})
            entry["count"] += 1

        seen: set[str] = set()
        for tag in recipe_tags or []:
            if not isinstance(tag, str):
                continue
            key = normalize_text(tag)
            if not key or key in seen:
                continue
            seen.add(key)
            entry = tags.setdefault(key, {"name": tag.strip(), "count": 0})
            entry["count"] += 1

    def _sorted(values: dict[str, dict]) -> list[Facet]:
        facets = [Facet(name=value["name"], count=value["count"]) for value in values.values()]
        facets.sort(key=lambda facet: (-facet.count, facet.name.casefold()))
        return facets

    return FacetsOut(cuisines=_sorted(cuisines), tags=_sorted(tags))


@router.get("/stats", response_model=StatsOut, summary="Resumen de la recetario")
def get_stats(db: DbSession, user: CurrentUser) -> StatsOut:
    published = (
        db.scalar(select(func.count(Recipe.id)).where(Recipe.status == "publicada")) or 0
    )
    drafts = 0
    if user.role == "editor":
        drafts = (
            db.scalar(select(func.count(Recipe.id)).where(Recipe.status == "borrador"))
            or 0
        )
    favorites = (
        db.scalar(select(func.count(Favorite.recipe_id)).where(Favorite.user_id == user.id))
        or 0
    )
    return StatsOut(
        published=published,
        drafts=drafts,
        favorites=favorites,
        ingredients=len(_ingredient_counts(db)),
    )
