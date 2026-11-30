from __future__ import annotations

from .models import Recipe
from .schemas import Ingredient, Nutrition, RecipeOut, RecipeSummary, Step


def _safe_ingredients(recipe: Recipe) -> list[Ingredient]:
    items: list[Ingredient] = []
    for raw in recipe.ingredients or []:
        if not isinstance(raw, dict):
            continue
        try:
            items.append(Ingredient.model_validate(raw))
        except Exception:
            continue
    return items


def _safe_steps(recipe: Recipe) -> list[Step]:
    items: list[Step] = []
    for raw in recipe.steps or []:
        if not isinstance(raw, dict):
            continue
        try:
            items.append(Step.model_validate(raw))
        except Exception:
            continue
    return items


def to_summary(recipe: Recipe, favorite_ids: set[int] | None = None) -> RecipeSummary:
    ingredients = _safe_ingredients(recipe)
    steps = _safe_steps(recipe)
    favorite_ids = favorite_ids or set()
    return RecipeSummary(
        id=recipe.id,
        title=recipe.title or "",
        status=recipe.status,  # type: ignore[arg-type]
        description=recipe.description,
        cuisine=recipe.cuisine,
        photo_url=recipe.photo_url,
        total_minutes=recipe.total_minutes,
        prep_minutes=recipe.prep_minutes,
        cook_minutes=recipe.cook_minutes,
        servings=recipe.servings,
        difficulty=recipe.difficulty,  # type: ignore[arg-type]
        tags=list(recipe.tags or []),
        calories=recipe.calories,
        ingredient_names=[item.name for item in ingredients[:12]],
        ingredients_count=len(ingredients),
        steps_count=len(steps),
        is_favorite=recipe.id in favorite_ids,
        creator=recipe.creator.username if recipe.creator else None,
        created_at=recipe.created_at,
        updated_at=recipe.updated_at,
        published_at=recipe.published_at,
    )


def to_detail(recipe: Recipe, favorite_ids: set[int] | None = None) -> RecipeOut:
    summary = to_summary(recipe, favorite_ids)
    nutrition = None
    if isinstance(recipe.nutrition, dict):
        try:
            nutrition = Nutrition.model_validate(recipe.nutrition)
        except Exception:
            nutrition = None
    return RecipeOut(
        **summary.model_dump(),
        raw_text=recipe.raw_text,
        tools=list(recipe.tools or []),
        ingredients=_safe_ingredients(recipe),
        steps=_safe_steps(recipe),
        important_notes=list(recipe.important_notes or []),
        nutrition=nutrition,
        source=recipe.source,
    )
