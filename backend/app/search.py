from __future__ import annotations

import re
import unicodedata
from collections.abc import Iterable


def normalize_text(value: str | None) -> str:
    if not value:
        return ""
    decomposed = unicodedata.normalize("NFKD", value)
    without_accents = "".join(char for char in decomposed if not unicodedata.combining(char))
    return re.sub(r"\s+", " ", without_accents.lower()).strip()


def search_terms(query: str | None, limit: int = 20) -> list[str]:
    normalized = normalize_text(query)
    if not normalized:
        return []
    return [term for term in normalized.split(" ") if term][:limit]


# Variantes habituales en español. Cada término se combina con OR, de modo que
# «thai» encuentra «tailandesa» sin dejar de encontrar un «pad thai» literal.
SEARCH_VARIANTS: dict[str, tuple[str, ...]] = {
    "thai": ("thai", "tailandes"),
    "tailandes": ("tailandes", "thai"),
    "rapido": ("rapido", "rapida"),
    "rapida": ("rapida", "rapido"),
    "ligero": ("ligero", "ligera"),
    "ligera": ("ligera", "ligero"),
    "vegano": ("vegano", "vegana"),
    "vegana": ("vegana", "vegano"),
    "vegetariano": ("vegetariano", "vegetariana"),
    "vegetariana": ("vegetariana", "vegetariano"),
    "italiano": ("italiano", "italiana"),
    "italiana": ("italiana", "italiano"),
}


def search_variants(term: str) -> tuple[str, ...]:
    return SEARCH_VARIANTS.get(term, (term,))


def like_pattern(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


def split_values(values: Iterable[str] | None) -> list[str]:
    """Acepta parámetros repetidos o separados por comas."""
    result: list[str] = []
    seen: set[str] = set()
    for value in values or []:
        for part in value.split(","):
            part = part.strip()
            if not part:
                continue
            key = part.casefold()
            if key in seen:
                continue
            seen.add(key)
            result.append(part)
    return result


def build_recipe_blobs(recipe) -> tuple[str, str]:  # type: ignore[no-untyped-def]
    ingredients = [item for item in (recipe.ingredients or []) if isinstance(item, dict)]
    steps = [item for item in (recipe.steps or []) if isinstance(item, dict)]

    ingredient_names = [
        normalize_text(str(item.get("name") or "")) for item in ingredients
    ]
    ingredient_names = [name for name in ingredient_names if name]

    parts: list[str] = [
        recipe.title or "",
        recipe.description or "",
        recipe.raw_text or "",
        recipe.cuisine or "",
        recipe.source or "",
        " ".join(recipe.tools or []),
        " ".join(recipe.tags or []),
        " ".join(str(step.get("text") or "") for step in steps),
        " ".join(recipe.important_notes or []),
        " ".join(ingredient_names),
    ]
    search_blob = normalize_text(" ".join(parts))
    ingredients_blob = " | ".join(ingredient_names)
    return search_blob, ingredients_blob
