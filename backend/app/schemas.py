from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

Role = Literal["editor", "viewer"]
RecipeStatus = Literal["borrador", "publicada"]
Difficulty = Literal["fácil", "media", "difícil"]
SortOrder = Literal["recientes", "rapidas", "ligeras", "titulo", "aleatoria"]


# ---------------------------------------------------------------------------
# Autenticación y usuarios
# ---------------------------------------------------------------------------


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    role: Role
    created_at: str


class LoginIn(BaseModel):
    username: str = Field(min_length=1, max_length=50)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("username", mode="before")
    @classmethod
    def clean_username(cls, value: str) -> str:
        return value.strip().lower() if isinstance(value, str) else value


class LoginOut(BaseModel):
    token: str
    user: UserOut


class ApiKeyOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    kind: str
    created_at: str
    last_used_at: str | None = None
    expires_at: str | None = None


class ApiKeyCreated(ApiKeyOut):
    token: str


class ApiKeyCreate(BaseModel):
    label: str = Field(default="Agente IA", min_length=1, max_length=80)

    @field_validator("label", mode="before")
    @classmethod
    def clean_label(cls, value: str) -> str:
        return value.strip() if isinstance(value, str) else value


def _validate_username(value: str) -> str:
    value = value.strip().lower()
    if not re.fullmatch(r"[a-z0-9][a-z0-9._-]{2,49}", value):
        raise ValueError(
            "El usuario debe tener entre 3 y 50 caracteres: letras minúsculas, números, punto, guion o guion bajo."
        )
    return value


class UserCreate(BaseModel):
    username: str
    password: str = Field(min_length=8, max_length=128)
    role: Role = "viewer"

    @field_validator("username")
    @classmethod
    def clean_username(cls, value: str) -> str:
        return _validate_username(value)


class UserUpdate(BaseModel):
    username: str | None = None
    password: str | None = Field(default=None, min_length=8, max_length=128)
    role: Role | None = None

    @field_validator("username")
    @classmethod
    def clean_username(cls, value: str | None) -> str | None:
        return _validate_username(value) if value is not None else None


# ---------------------------------------------------------------------------
# Recetas
# ---------------------------------------------------------------------------


class Ingredient(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    quantity: str | None = Field(default=None, max_length=80)
    unit: str | None = Field(default=None, max_length=80)
    note: str | None = Field(default=None, max_length=240)

    @field_validator("name", "quantity", "unit", "note", mode="before")
    @classmethod
    def coerce_text(cls, value: object) -> object:
        if isinstance(value, (int, float)):
            return str(value)
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value


class Step(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    duration_minutes: int | None = Field(default=None, ge=0, le=100_000)
    important: bool = False

    @field_validator("text", mode="before")
    @classmethod
    def clean_text(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
        return value


class Nutrition(BaseModel):
    calories: int | None = Field(default=None, ge=0, le=100_000)
    protein_g: float | None = Field(default=None, ge=0, le=10_000)
    carbs_g: float | None = Field(default=None, ge=0, le=10_000)
    fat_g: float | None = Field(default=None, ge=0, le=10_000)
    fiber_g: float | None = Field(default=None, ge=0, le=10_000)

    @field_validator("calories", mode="before")
    @classmethod
    def clean_calories(cls, value: object) -> object:
        if value == "" or value is None:
            return None
        if isinstance(value, float):
            return int(round(value))
        return value


class RecipeIn(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    status: RecipeStatus | None = None
    raw_text: str | None = Field(default=None, max_length=60_000)
    description: str | None = Field(default=None, max_length=4_000)
    cuisine: str | None = Field(default=None, max_length=80)
    servings: int | None = Field(default=None, ge=1, le=100)
    prep_minutes: int | None = Field(default=None, ge=0, le=100_000)
    cook_minutes: int | None = Field(default=None, ge=0, le=100_000)
    total_minutes: int | None = Field(default=None, ge=0, le=100_000)
    difficulty: Difficulty | None = None
    photo_url: str | None = Field(default=None, max_length=500)
    source: str | None = Field(default=None, max_length=500)
    tools: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    ingredients: list[Ingredient] = Field(default_factory=list)
    steps: list[Step] = Field(default_factory=list)
    important_notes: list[str] = Field(default_factory=list)
    nutrition: Nutrition | None = None

    @field_validator(
        "title",
        "raw_text",
        "description",
        "cuisine",
        "source",
        mode="before",
    )
    @classmethod
    def clean_optional_text(cls, value: object) -> object:
        if isinstance(value, str):
            value = value.strip()
            return value or None
        return value

    @field_validator("photo_url")
    @classmethod
    def validate_photo_url(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            return None
        if value.startswith("/media/") or value.startswith(("http://", "https://")):
            return value
        raise ValueError("La foto debe ser una ruta /media/... o una URL http(s).")

    @field_validator("tags", "tools", "important_notes", mode="before")
    @classmethod
    def clean_string_list(cls, value: object) -> object:
        if value is None:
            return []
        if isinstance(value, str):
            value = [value]
        if not isinstance(value, (list, tuple)):
            return value
        cleaned: list[str] = []
        seen: set[str] = set()
        for item in value:
            if not isinstance(item, str):
                continue
            item = item.strip()
            if not item:
                continue
            key = item.casefold()
            if key in seen:
                continue
            seen.add(key)
            cleaned.append(item[:200])
        return cleaned

    @field_validator("ingredients", mode="before")
    @classmethod
    def drop_empty_ingredients(cls, value: object) -> object:
        if isinstance(value, (list, tuple)):
            return [
                item
                for item in value
                if not isinstance(item, dict)
                or str(item.get("name") or "").strip()
            ]
        return value

    @field_validator("steps", mode="before")
    @classmethod
    def drop_empty_steps(cls, value: object) -> object:
        if isinstance(value, (list, tuple)):
            return [
                item
                for item in value
                if not isinstance(item, dict)
                or str(item.get("text") or "").strip()
            ]
        return value


class RecipeSummary(BaseModel):
    id: int
    title: str
    status: RecipeStatus
    description: str | None = None
    cuisine: str | None = None
    photo_url: str | None = None
    total_minutes: int | None = None
    prep_minutes: int | None = None
    cook_minutes: int | None = None
    servings: int | None = None
    difficulty: Difficulty | None = None
    tags: list[str] = Field(default_factory=list)
    calories: int | None = None
    ingredient_names: list[str] = Field(default_factory=list)
    ingredients_count: int = 0
    steps_count: int = 0
    is_favorite: bool = False
    creator: str | None = None
    created_at: str
    updated_at: str
    published_at: str | None = None


class RecipeOut(RecipeSummary):
    raw_text: str | None = None
    tools: list[str] = Field(default_factory=list)
    ingredients: list[Ingredient] = Field(default_factory=list)
    steps: list[Step] = Field(default_factory=list)
    important_notes: list[str] = Field(default_factory=list)
    nutrition: Nutrition | None = None
    source: str | None = None


class RecipeList(BaseModel):
    items: list[RecipeSummary]
    total: int
    limit: int
    offset: int


class IngredientCount(BaseModel):
    name: str
    count: int


class Facet(BaseModel):
    name: str
    count: int


class FacetsOut(BaseModel):
    cuisines: list[Facet]
    tags: list[Facet]


class StatsOut(BaseModel):
    published: int
    drafts: int
    favorites: int
    ingredients: int
