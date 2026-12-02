from __future__ import annotations

import base64
import os
import tempfile

os.environ.setdefault("RECETARIA_DATA_DIR", tempfile.mkdtemp(prefix="recetaria-tests-"))
os.environ["RECETARIA_SEED_DEMO"] = "false"
os.environ["RECETARIA_ALLOWED_HOSTS"] = "testserver,localhost,127.0.0.1"
os.environ["RECETARIA_LOGIN_MAX_ATTEMPTS"] = "10"
os.environ["RECETARIA_LOGIN_WINDOW_MINUTES"] = "15"

import pytest
from fastapi.testclient import TestClient

from app.database import Base, SessionLocal, engine
from app.main import app
from app.ratelimit import login_limiter
from app.seed import seed_initial_data

TINY_PNG = base64.b64decode(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
)


@pytest.fixture(autouse=True)
def reset_login_limiter():
    login_limiter.reset()
    yield
    login_limiter.reset()


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_initial_data(db)
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, username: str = "chef", password: str = "chef1234") -> str:
    response = client.post(
        "/api/auth/login", json={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return response.json()["token"]


def headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def create_draft(client: TestClient, token: str) -> dict:
    response = client.post(
        "/api/recipes",
        headers=headers(token),
        json={
            "title": "Sopa de prueba",
            "raw_text": (
                "Sopa de tomate para 2 personas. Ingredientes: 500 g de tomate, "
                "1 cebolla, aceite y sal. Sofríe la cebolla, añade el tomate y cuece "
                "15 minutos. Tritura y sirve."
            ),
        },
    )
    assert response.status_code == 201, response.text
    return response.json()


def test_health_login_and_me(client: TestClient):
    assert client.get("/api/health").json()["status"] == "ok"
    token = login(client)
    me = client.get("/api/auth/me", headers=headers(token))
    assert me.status_code == 200
    assert me.json()["username"] == "chef"
    assert me.json()["role"] == "editor"


def test_login_rejects_bad_password(client: TestClient):
    response = client.post(
        "/api/auth/login", json={"username": "chef", "password": "incorrecta"}
    )
    assert response.status_code == 401


def test_rejects_untrusted_host(client: TestClient):
    response = client.get("/api/health", headers={"Host": "evil.example"})
    assert response.status_code == 400


def test_login_rate_limit(client: TestClient):
    username = "intruso-rate-limit"
    for _ in range(10):
        response = client.post(
            "/api/auth/login",
            json={"username": username, "password": "incorrecta"},
        )
        assert response.status_code == 401, response.text

    blocked = client.post(
        "/api/auth/login",
        json={"username": username, "password": "incorrecta"},
    )
    assert blocked.status_code == 429
    assert int(blocked.headers["Retry-After"]) > 0


def test_draft_flow_and_publish(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    assert draft["status"] == "borrador"
    assert draft["raw_text"]

    pending = client.get("/api/recipes?status=borrador", headers=headers(token))
    assert pending.status_code == 200
    assert pending.json()["total"] == 1

    update = client.put(
        f"/api/recipes/{draft['id']}",
        headers=headers(token),
        json={
            "description": "Una sopa sencilla.",
            "cuisine": "Mediterránea",
            "servings": 2,
            "prep_minutes": 10,
            "cook_minutes": 15,
            "difficulty": "fácil",
            "tags": ["rápida", "vegetariana"],
            "tools": ["Olla", "Batidora"],
            "ingredients": [
                {"name": "Tomate", "quantity": "500", "unit": "g"},
                {"name": "Cebolla", "quantity": "1", "unit": "unidad"},
                {"name": "Aceite de oliva", "quantity": "1", "unit": "cucharada"},
                {"name": "Sal", "quantity": "", "unit": ""},
            ],
            "steps": [
                {"text": "Sofríe la cebolla.", "duration_minutes": 5, "important": False},
                {"text": "Añade el tomate y cuece 15 minutos.", "duration_minutes": 15, "important": True},
            ],
            "important_notes": ["Tritura bien para una textura fina."],
            "nutrition": {"calories": 90, "protein_g": 2.5, "carbs_g": 10, "fat_g": 4},
        },
    )
    assert update.status_code == 200, update.text
    body = update.json()
    assert body["status"] == "borrador"
    assert body["total_minutes"] == 25
    assert body["calories"] == 90
    assert len(body["ingredients"]) == 4

    publish = client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(token))
    assert publish.status_code == 200, publish.text
    assert publish.json()["status"] == "publicada"
    assert publish.json()["published_at"]

    search = client.get(
        "/api/recipes?q=tomate&ingredients=cebolla&max_minutes=30&max_calories=100",
        headers=headers(token),
    )
    assert search.status_code == 200
    assert search.json()["total"] == 1

    random_response = client.get("/api/recipes/random", headers=headers(token))
    assert random_response.status_code == 200
    assert random_response.json()["id"] == draft["id"]

    facets = client.get("/api/facets", headers=headers(token))
    assert facets.status_code == 200
    assert facets.json()["cuisines"][0]["name"] == "Mediterránea"

    ingredients = client.get("/api/ingredients?q=tomate", headers=headers(token))
    assert ingredients.status_code == 200
    assert ingredients.json()[0]["name"] == "Tomate"


def test_cannot_publish_without_structure(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    response = client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(token))
    assert response.status_code == 422
    assert "título" not in response.json()["detail"]  # el título sí existe
    assert "ingrediente" in response.json()["detail"]


def test_total_minutes_uses_steps_without_prep_or_cook(client: TestClient):
    token = login(client)
    created = client.post(
        "/api/recipes",
        headers=headers(token),
        json={
            "title": "Receta cronometrada",
            "ingredients": [{"name": "Tomate"}],
            "steps": [
                {"text": "Cortar.", "duration_minutes": 5},
                {"text": "Cocinar.", "duration_minutes": 15},
                {"text": "Servir."},
            ],
        },
    )
    assert created.status_code == 201, created.text
    body = created.json()
    assert body["prep_minutes"] is None
    assert body["cook_minutes"] is None
    assert body["total_minutes"] == 20

    manual = client.put(
        f"/api/recipes/{body['id']}",
        headers=headers(token),
        json={"total_minutes": 45},
    )
    assert manual.status_code == 200, manual.text
    assert manual.json()["total_minutes"] == 45

    # Un total nulo vuelve a pedir el cálculo automático.
    automatic = client.put(
        f"/api/recipes/{body['id']}",
        headers=headers(token),
        json={"total_minutes": None},
    )
    assert automatic.status_code == 200, automatic.text
    assert automatic.json()["total_minutes"] == 20

    # Al cambiar los pasos, el total automático se recalcula.
    updated_steps = client.put(
        f"/api/recipes/{body['id']}",
        headers=headers(token),
        json={"steps": [{"text": "Cocinar.", "duration_minutes": 30}]},
    )
    assert updated_steps.status_code == 200, updated_steps.text
    assert updated_steps.json()["total_minutes"] == 30

    # Preparación y cocción mandan sobre la suma de los pasos.
    with_prep = client.put(
        f"/api/recipes/{body['id']}",
        headers=headers(token),
        json={"prep_minutes": 10, "cook_minutes": 5},
    )
    assert with_prep.status_code == 200, with_prep.text
    assert with_prep.json()["total_minutes"] == 15


def test_unpublish_returns_recipe_to_draft(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    client.put(
        f"/api/recipes/{draft['id']}",
        headers=headers(token),
        json={
            "ingredients": [{"name": "Tomate"}],
            "steps": [{"text": "Cocinar."}],
        },
    )
    published = client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(token))
    assert published.status_code == 200, published.text
    assert published.json()["published_at"]

    unpublish = client.post(f"/api/recipes/{draft['id']}/unpublish", headers=headers(token))
    assert unpublish.status_code == 200, unpublish.text
    body = unpublish.json()
    assert body["status"] == "borrador"
    assert body["published_at"] is None

    viewer_token = login(client, "invitado", "invitado1234")
    assert (
        client.get(f"/api/recipes/{draft['id']}", headers=headers(viewer_token)).status_code
        == 404
    )
    assert (
        client.post(
            f"/api/recipes/{draft['id']}/unpublish", headers=headers(viewer_token)
        ).status_code
        == 403
    )

    republish = client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(token))
    assert republish.status_code == 200, republish.text
    assert republish.json()["status"] == "publicada"
    assert republish.json()["published_at"] is not None

    via_update = client.put(
        f"/api/recipes/{draft['id']}",
        headers=headers(token),
        json={"status": "borrador"},
    )
    assert via_update.status_code == 200, via_update.text
    assert via_update.json()["status"] == "borrador"
    assert via_update.json()["published_at"] is None


def test_viewer_permissions_and_favorites(client: TestClient):
    editor_token = login(client)
    viewer_token = login(client, "invitado", "invitado1234")

    draft = create_draft(client, editor_token)
    assert (
        client.get(f"/api/recipes/{draft['id']}", headers=headers(viewer_token)).status_code
        == 404
    )
    assert (
        client.get("/api/recipes?status=borrador", headers=headers(viewer_token)).status_code
        == 403
    )
    assert (
        client.post(
            "/api/recipes",
            headers=headers(viewer_token),
            json={"raw_text": "No debería poder."},
        ).status_code
        == 403
    )

    client.put(
        f"/api/recipes/{draft['id']}",
        headers=headers(editor_token),
        json={
            "ingredients": [{"name": "Tomate"}],
            "steps": [{"text": "Cocinar."}],
        },
    )
    client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(editor_token))

    favorite = client.post(
        f"/api/recipes/{draft['id']}/favorite", headers=headers(viewer_token)
    )
    assert favorite.status_code == 200
    assert favorite.json()["is_favorite"] is True

    favorites = client.get("/api/recipes?favorites=true", headers=headers(viewer_token))
    assert favorites.json()["total"] == 1

    remove = client.delete(
        f"/api/recipes/{draft['id']}/favorite", headers=headers(viewer_token)
    )
    assert remove.status_code == 200
    assert remove.json()["is_favorite"] is False


def test_user_management(client: TestClient):
    token = login(client)
    created = client.post(
        "/api/users",
        headers=headers(token),
        json={"username": "maria", "password": "secreto123", "role": "viewer"},
    )
    assert created.status_code == 201, created.text
    user_id = created.json()["id"]

    duplicate = client.post(
        "/api/users",
        headers=headers(token),
        json={"username": "maria", "password": "secreto123", "role": "viewer"},
    )
    assert duplicate.status_code == 409

    users = client.get("/api/users", headers=headers(token))
    assert len(users.json()) == 3

    login_as_maria = login(client, "maria", "secreto123")
    assert client.get("/api/auth/me", headers=headers(login_as_maria)).json()["role"] == "viewer"

    update = client.patch(
        f"/api/users/{user_id}", headers=headers(token), json={"role": "editor"}
    )
    assert update.status_code == 200
    assert update.json()["role"] == "editor"

    delete_self = client.delete("/api/users/1", headers=headers(token))
    assert delete_self.status_code == 400


def test_api_key_authentication(client: TestClient):
    token = login(client)
    created = client.post(
        "/api/auth/keys", headers=headers(token), json={"label": "Agente de prueba"}
    )
    assert created.status_code == 201, created.text
    api_key = created.json()["token"]

    me = client.get("/api/auth/me", headers={"X-API-Key": api_key})
    assert me.status_code == 200
    assert me.json()["username"] == "chef"

    keys = client.get("/api/auth/keys", headers=headers(token))
    assert keys.json()[0]["label"] == "Agente de prueba"
    assert "token" not in keys.json()[0]

    key_id = keys.json()[0]["id"]
    assert (
        client.delete(f"/api/auth/keys/{key_id}", headers=headers(token)).status_code == 204
    )
    assert client.get("/api/auth/me", headers={"X-API-Key": api_key}).status_code == 401


def test_photo_upload_and_removal(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    response = client.post(
        f"/api/recipes/{draft['id']}/photo",
        headers=headers(token),
        files={"file": ("foto.png", TINY_PNG, "image/png")},
    )
    assert response.status_code == 200, response.text
    photo_url = response.json()["photo_url"]
    assert photo_url.startswith("/media/")
    assert client.get(photo_url).status_code == 200

    removed = client.delete(
        f"/api/recipes/{draft['id']}/photo", headers=headers(token)
    )
    assert removed.status_code == 200
    assert removed.json()["photo_url"] is None


def test_delete_recipe(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    response = client.delete(f"/api/recipes/{draft['id']}", headers=headers(token))
    assert response.status_code == 204
    assert (
        client.get(f"/api/recipes/{draft['id']}", headers=headers(token)).status_code == 404
    )


def test_search_understands_common_aliases(client: TestClient):
    token = login(client)
    draft = create_draft(client, token)
    client.put(
        f"/api/recipes/{draft['id']}",
        headers=headers(token),
        json={
            "title": "Salteado de fideos",
            "cuisine": "Tailandesa",
            "tags": ["rápida", "vegetariana"],
            "ingredients": [{"name": "Fideos de arroz"}],
            "steps": [{"text": "Saltear y servir."}],
        },
    )
    client.post(f"/api/recipes/{draft['id']}/publish", headers=headers(token))

    for query in ("thai", "tailandesa", "rapida", "rápido", "vegetariano"):
        response = client.get(
            "/api/recipes", headers=headers(token), params={"q": query}
        )
        assert response.status_code == 200, response.text
        assert response.json()["total"] == 1, (query, response.json())

